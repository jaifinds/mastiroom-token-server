import {
  HOSPITAL_CAMERA_BOUNDS,
  LOBBY_CAMERA_BOUNDS,
  clampCameraInsideBounds,
  computeMicroShakeOffset,
} from '@/components/three/cameraRigMath';
import {
  HIGH_IMPACT_SFX,
  computeDuckedBgmGain,
  shouldAllowSfxRetrigger,
} from '@/services/audio/audioMixPolicy';
import { normalizeHideAndSeekRoom } from '@/services/firebase/roomSnapshotGuard';

describe('AAA Mobile Systems — Camera Pull-In, Shake, Audio Mix & Snapshot Guard', () => {
  it('pulls camera cleanly inside hospital & lobby walls along sightline without clipping', () => {
    const out = { x: 0, y: 0, z: 0 };
    clampCameraInsideBounds(
      { x: 10.5, y: 1.2, z: 11.8 },
      { x: 15.0, y: 6.2, z: 17.0 },
      HOSPITAL_CAMERA_BOUNDS,
      out,
    );
    expect(out.x).toBeLessThanOrEqual(HOSPITAL_CAMERA_BOUNDS.maxX);
    expect(out.z).toBeLessThanOrEqual(HOSPITAL_CAMERA_BOUNDS.maxZ);
    expect(out.y).toBeLessThanOrEqual(HOSPITAL_CAMERA_BOUNDS.maxY);

    // Negative corner pull-in in retro lobby
    clampCameraInsideBounds(
      { x: -8.2, y: 1.2, z: -6.5 },
      { x: -14.0, y: 0.4, z: -12.0 },
      LOBBY_CAMERA_BOUNDS,
      out,
    );
    expect(out.x).toBeGreaterThanOrEqual(LOBBY_CAMERA_BOUNDS.minX);
    expect(out.z).toBeGreaterThanOrEqual(LOBBY_CAMERA_BOUNDS.minZ);
    expect(out.y).toBeGreaterThanOrEqual(LOBBY_CAMERA_BOUNDS.minY);

    // Already inside bounds -> unchanged
    clampCameraInsideBounds(
      { x: 0, y: 1.2, z: 0 },
      { x: 2.0, y: 2.5, z: 4.0 },
      LOBBY_CAMERA_BOUNDS,
      out,
    );
    expect(out).toEqual({ x: 2.0, y: 2.5, z: 4.0 });
  });

  it('bounds micro screen-shake amplitude and decays smoothly to zero', () => {
    const zero = computeMicroShakeOffset(0, 1.5);
    expect(zero.x === 0 && zero.y === 0 && zero.z === 0).toBe(true);
    const huge = computeMicroShakeOffset(9.0, 2.3);
    expect(Math.abs(huge.x)).toBeLessThanOrEqual(0.35);
    expect(Math.abs(huge.y)).toBeLessThanOrEqual(0.35);
  });

  it('enforces SFX anti-stacking gates, BGM ducking, and background/mute silence', () => {
    expect(shouldAllowSfxRetrigger('footstep', undefined, 1000)).toBe(true);
    expect(shouldAllowSfxRetrigger('footstep', 1000, 1090)).toBe(false);
    expect(shouldAllowSfxRetrigger('footstep', 1000, 1250)).toBe(true);
    expect(shouldAllowSfxRetrigger('explosion', 2000, 2100)).toBe(false);
    expect(HIGH_IMPACT_SFX.has('explosion')).toBe(true);
    expect(HIGH_IMPACT_SFX.has('eliminate')).toBe(true);

    const normal = computeDuckedBgmGain(0.8, 0.5, {
      muted: false,
      pausedForBackground: false,
      duckActive: false,
    });
    const ducked = computeDuckedBgmGain(0.8, 0.5, {
      muted: false,
      pausedForBackground: false,
      duckActive: true,
    });
    expect(ducked).toBeCloseTo(normal * 0.36, 4);
    expect(
      computeDuckedBgmGain(0.8, 0.5, {
        muted: true,
        pausedForBackground: false,
        duckActive: false,
      }),
    ).toBe(0);
    expect(
      computeDuckedBgmGain(0.8, 0.5, {
        muted: false,
        pausedForBackground: true,
        duckActive: false,
      }),
    ).toBe(0);
  });

  it('normalizes malformed/partial Firestore Hide and Seek snapshots safely without crashing', () => {
    expect(normalizeHideAndSeekRoom(null)).toBeNull();
    expect(normalizeHideAndSeekRoom({})).toBeNull();

    const safe = normalizeHideAndSeekRoom({
      roomId: 'hs-safe-1',
      phase: 'invalid_phase',
      players: 'bad',
      killFeed: null,
      emotes: 42,
      underAttackByPlayerId: null,
    });
    expect(safe?.roomId).toBe('hs-safe-1');
    expect(safe?.phase).toBe('lobby');
    expect(safe?.players).toEqual([]);
    expect(safe?.killFeed).toEqual([]);
    expect(safe?.emotes).toEqual([]);
    expect(safe?.underAttackByPlayerId).toEqual({});
    expect(safe?.xrayPulseByPlayerId).toEqual({});
  });
});
