/**
 * Pure zero-dependency procedural 3D math, RGBA texture generators, and structural
 * GPU resource disposer (100% testable in Node/Jest without importing ESM `three`).
 */

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Frame-rate-independent exponential smoothing factor: `1 - exp(-lambda * dt)`.
 * Identical feel across 30Hz, 60Hz, and 120Hz Android displays.
 */
export function dampFactor(lambda: number, dtSeconds: number): number {
  const safeDt = Math.max(0, Math.min(0.05, dtSeconds));
  const safeLambda = Math.max(0, lambda);
  return 1 - Math.exp(-safeLambda * safeDt);
}

export function generateRadialShadowRgba(size = 64): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      const alpha = Math.pow(1 - r, 2.2) * 0.52;
      const idx = (y * size + x) * 4;
      data[idx] = 8;
      data[idx + 1] = 10;
      data[idx + 2] = 14;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  return data;
}

export function generateTileGroutRgba(
  baseHex: number,
  altHex: number,
  groutHex: number,
  size = 128,
  cells = 4,
): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const [br, bg, bb] = hexToRgb(baseHex);
  const [ar, ag, ab] = hexToRgb(altHex);
  const [gr, gg, gb] = hexToRgb(groutHex);
  const cellPx = Math.max(2, Math.floor(size / cells));

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const lx = x % cellPx;
      const ly = y % cellPx;
      const isGrout = lx <= 1 || ly <= 1;
      const cx = Math.floor(x / cellPx);
      const cy = Math.floor(y / cellPx);
      const wear = (hash2D(x, y) - 0.5) * 14;
      const idx = (y * size + x) * 4;
      if (isGrout) {
        data[idx] = Math.max(0, Math.min(255, gr + wear * 0.4));
        data[idx + 1] = Math.max(0, Math.min(255, gg + wear * 0.4));
        data[idx + 2] = Math.max(0, Math.min(255, gb + wear * 0.4));
        data[idx + 3] = 255;
      } else {
        const useAlt = (cx + cy) % 2 === 1;
        const r = useAlt ? ar : br;
        const g = useAlt ? ag : bg;
        const b = useAlt ? ab : bb;
        data[idx] = Math.max(0, Math.min(255, r + wear));
        data[idx + 1] = Math.max(0, Math.min(255, g + wear));
        data[idx + 2] = Math.max(0, Math.min(255, b + wear));
        data[idx + 3] = 255;
      }
    }
  }
  return data;
}

export function generateWoodGrainRgba(
  baseHex: number,
  grainHex: number,
  size = 128,
): Uint8Array {
  const data = new Uint8Array(size * size * 4);
  const [br, bg, bb] = hexToRgb(baseHex);
  const [gr, gg, gb] = hexToRgb(grainHex);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const wave = Math.sin(y * 0.24 + Math.sin(x * 0.09) * 2.1) * 0.5 + 0.5;
      const fine = (hash2D(x * 0.5, y * 3.1) - 0.5) * 0.14;
      const plankSeam = y % 32 === 0 ? 0.28 : 0;
      const t = Math.max(0, Math.min(1, wave * 0.52 + fine + plankSeam));
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(br + (gr - br) * t);
      data[idx + 1] = Math.round(bg + (gg - bg) * t);
      data[idx + 2] = Math.round(bb + (gb - bb) * t);
      data[idx + 3] = 255;
    }
  }
  return data;
}

export interface DisposableLike {
  dispose?: () => void;
}

export interface TraversableObjectLike {
  traverse: (cb: (obj: object) => void) => void;
}

export function disposeObject3DResources(root: TraversableObjectLike): {
  geometriesDisposed: number;
  materialsDisposed: number;
  texturesDisposed: number;
} {
  const seenGeo = new Set<DisposableLike>();
  const seenMat = new Set<DisposableLike>();
  const seenTex = new Set<DisposableLike>();

  root.traverse((rawObj) => {
    const obj = rawObj as {
      geometry?: DisposableLike;
      material?: DisposableLike | DisposableLike[];
    };
    if (obj.geometry && !seenGeo.has(obj.geometry)) {
      seenGeo.add(obj.geometry);
    }
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of list) {
        if (!seenMat.has(mat)) {
          seenMat.add(mat);
          const maybeMap = (mat as { map?: DisposableLike | null }).map;
          if (maybeMap && !seenTex.has(maybeMap)) {
            seenTex.add(maybeMap);
          }
        }
      }
    }
  });

  seenGeo.forEach((g) => g.dispose?.());
  seenTex.forEach((t) => t.dispose?.());
  seenMat.forEach((m) => m.dispose?.());

  return {
    geometriesDisposed: seenGeo.size,
    materialsDisposed: seenMat.size,
    texturesDisposed: seenTex.size,
  };
}
