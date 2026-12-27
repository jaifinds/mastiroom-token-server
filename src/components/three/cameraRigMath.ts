/**
 * Pure 3D camera-rig math (zero DOM / `three` import — unit-testable in Node/Jest).
 * Prevents camera wall-clipping in tight corridors, restroom stalls, and lounge corners.
 */

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface RoomCameraBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
}

export const LOBBY_CAMERA_BOUNDS: RoomCameraBounds = {
  minX: -9.4,
  maxX: 9.4,
  minZ: -7.5,
  maxZ: 8.2,
  minY: 1.2,
  maxY: 5.4,
};

export const HOSPITAL_CAMERA_BOUNDS: RoomCameraBounds = {
  minX: -11.3,
  maxX: 11.3,
  minZ: -12.6,
  maxZ: 12.6,
  minY: 1.2,
  maxY: 4.85,
};

/**
 * Pulls `desired` camera coordinates cleanly along the ray from `target -> desired`
 * so the camera stays inside `bounds` (zero outside-wall clipping!) while preserving
 * line-of-sight to the player avatar. Writes into `out` when provided (zero GC alloc!).
 */
export function clampCameraInsideBounds(
  target: Vec3Like,
  desired: Vec3Like,
  bounds: RoomCameraBounds,
  out: Vec3Like = { x: 0, y: 0, z: 0 },
): Vec3Like {
  const dx = desired.x - target.x;
  const dz = desired.z - target.z;
  let t = 1.0;

  if (dx > 0 && desired.x > bounds.maxX) {
    t = Math.min(t, Math.max(0.12, (bounds.maxX - target.x) / dx));
  } else if (dx < 0 && desired.x < bounds.minX) {
    t = Math.min(t, Math.max(0.12, (bounds.minX - target.x) / dx));
  }

  if (dz > 0 && desired.z > bounds.maxZ) {
    t = Math.min(t, Math.max(0.12, (bounds.maxZ - target.z) / dz));
  } else if (dz < 0 && desired.z < bounds.minZ) {
    t = Math.min(t, Math.max(0.12, (bounds.minZ - target.z) / dz));
  }

  out.x = Math.max(bounds.minX, Math.min(bounds.maxX, target.x + dx * t));
  out.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, target.z + dz * t));
  out.y = Math.max(bounds.minY, Math.min(bounds.maxY, desired.y));
  return out;
}

/**
 * Decaying micro screen-shake offset (zero allocation when writing into `out`).
 * Applied strictly to the 3D camera so 2D tap hitboxes NEVER shift!
 */
export function computeMicroShakeOffset(
  intensity: number,
  timeSec: number,
  out: Vec3Like = { x: 0, y: 0, z: 0 },
): Vec3Like {
  const amp = Math.max(0, Math.min(0.35, intensity));
  out.x = Math.sin(timeSec * 67.3) * amp;
  out.y = Math.cos(timeSec * 53.7) * amp * 0.72;
  out.z = Math.sin(timeSec * 41.9) * amp * 0.4;
  return out;
}
