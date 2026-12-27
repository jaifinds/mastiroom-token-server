import * as THREE from 'three';
import {
  dampFactor,
  disposeObject3DResources,
  generateRadialShadowRgba,
  generateTileGroutRgba,
  generateWoodGrainRgba,
} from './proceduralTextureMath';

export { dampFactor, disposeObject3DResources };

/** Soft radial black alpha shadow disc to ground characters, chairs, beds, and tables. */
export function createRadialShadowTexture(size = 64): THREE.DataTexture {
  const tex = new THREE.DataTexture(
    generateRadialShadowRgba(size),
    size,
    size,
    THREE.RGBAFormat,
  );
  tex.needsUpdate = true;
  return tex;
}

/** Crisp tile-grid slab texture with recessed grout lines and subtle surface wear noise. */
export function createTileGroutTexture(
  baseHex: number,
  altHex: number,
  groutHex: number,
  size = 128,
  cells = 4,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(
    generateTileGroutRgba(baseHex, altHex, groutHex, size, cells),
    size,
    size,
    THREE.RGBAFormat,
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Warm organic wood-grain texture for round oak tables, bar fascia, and lounge walls. */
export function createWoodGrainTexture(
  baseHex: number,
  grainHex: number,
  size = 128,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(
    generateWoodGrainRgba(baseHex, grainHex, size),
    size,
    size,
    THREE.RGBAFormat,
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
