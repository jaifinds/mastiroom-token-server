import {
  dampFactor,
  disposeObject3DResources,
  generateRadialShadowRgba,
  generateTileGroutRgba,
  generateWoodGrainRgba,
} from '@/components/three/proceduralTextureMath';

describe('Procedural 3D Textures, Frame-Rate-Independent Damping & GPU Disposal', () => {
  it('dampFactor converges identically across 30Hz, 60Hz, and 120Hz frame rates', () => {
    const step = (hz: number, lambda: number, duration: number) => {
      let val = 0;
      const dt = 1 / hz;
      const frames = Math.round(duration * hz);
      for (let i = 0; i < frames; i += 1) {
        val += (1 - val) * dampFactor(lambda, dt);
      }
      return val;
    };

    const at30 = step(30, 6.0, 0.5);
    const at60 = step(60, 6.0, 0.5);
    const at120 = step(120, 6.0, 0.5);
    expect(Math.abs(at30 - at60)).toBeLessThan(0.01);
    expect(Math.abs(at60 - at120)).toBeLessThan(0.01);
    expect(dampFactor(10, 0)).toBe(0);
    expect(dampFactor(10, 5)).toBeLessThan(1);
  });

  it('generates soft radial contact shadow RGBA buffer (dark center, transparent corner)', () => {
    const data = generateRadialShadowRgba(32);
    expect(data).toHaveLength(32 * 32 * 4);
    const centerAlpha = data[(16 * 32 + 16) * 4 + 3];
    const cornerAlpha = data[3];
    expect(centerAlpha).toBeGreaterThan(100);
    expect(cornerAlpha).toBe(0);
  });

  it('generates tile-grout and wood-grain RGBA buffers with realistic surface contrast', () => {
    const tData = generateTileGroutRgba(0x525b63, 0x626c75, 0x2a3035, 64, 4);
    expect(tData).toHaveLength(64 * 64 * 4);
    expect(tData[0]).toBeLessThan(tData[(8 * 64 + 8) * 4]);

    const wData = generateWoodGrainRgba(0xb47451, 0x7c482c, 64);
    expect(wData).toHaveLength(64 * 64 * 4);
    let minR = 255;
    let maxR = 0;
    for (let i = 0; i < wData.length; i += 4) {
      if (wData[i] < minR) minR = wData[i];
      if (wData[i] > maxR) maxR = wData[i];
    }
    expect(maxR - minR).toBeGreaterThan(20);
  });

  it('disposes shared geometries, materials, and maps once each with zero double-dispose', () => {
    const sharedGeo = { dispose: jest.fn() };
    const sharedTex = { dispose: jest.fn() };
    const sharedMat = { dispose: jest.fn(), map: sharedTex };

    const group = {
      traverse: (cb: (obj: object) => void) => {
        cb({ geometry: sharedGeo, material: sharedMat });
        cb({ geometry: sharedGeo, material: sharedMat });
      },
    };

    const stats = disposeObject3DResources(group);
    expect(stats).toEqual({
      geometriesDisposed: 1,
      materialsDisposed: 1,
      texturesDisposed: 1,
    });
    expect(sharedGeo.dispose).toHaveBeenCalledTimes(1);
    expect(sharedMat.dispose).toHaveBeenCalledTimes(1);
    expect(sharedTex.dispose).toHaveBeenCalledTimes(1);
  });
});
