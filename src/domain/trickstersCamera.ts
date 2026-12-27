import type { TrickstersPlayerSeat } from '@/types/tricksters';

export type TrickstersCameraPreset =
  | 'loading'
  | 'lounge'
  | 'matchmaking'
  | 'pov'
  | 'penalty'
  | 'spectator';

export interface CameraLookAngles {
  yawRad: number;
  pitchRad: number;
}

export interface CameraPose {
  position: [number, number, number];
  lookAt: [number, number, number];
}

export type RelativeSeatSlot = 'south' | 'west' | 'north' | 'east';

export const SEAT_WORLD_COORDS: Record<RelativeSeatSlot, [number, number, number]> = {
  south: [0, 0, 2.25],
  west: [-2.25, 0, 0],
  north: [0, 0, -2.25],
  east: [2.25, 0, 0],
};

export const LOOK_LIMITS: Record<
  TrickstersCameraPreset,
  { maxYawRad: number; maxPitchRad: number }
> = {
  loading: { maxYawRad: 0.25, maxPitchRad: 0.1 },
  lounge: { maxYawRad: 1.35, maxPitchRad: 0.28 },
  matchmaking: { maxYawRad: 0.65, maxPitchRad: 0.22 },
  pov: { maxYawRad: 0.92, maxPitchRad: 0.3 },
  penalty: { maxYawRad: 0.42, maxPitchRad: 0.2 },
  spectator: { maxYawRad: 2.35, maxPitchRad: 0.35 },
};

const BASE_CAMERAS: Record<TrickstersCameraPreset, CameraPose> = {
  loading: { position: [0, 1.85, 4.35], lookAt: [0, 1.25, -1.6] },
  lounge: { position: [0, 2.0, 4.1], lookAt: [0, 1.32, -1.8] },
  matchmaking: { position: [0, 7.35, 0.4], lookAt: [0, 0.25, 0] },
  pov: { position: [0, 2.35, 4.35], lookAt: [0, 1.08, -0.95] },
  penalty: { position: [0, 1.65, 2.35], lookAt: [0, 0.96, -0.1] },
  spectator: { position: [0, 4.55, 5.45], lookAt: [0, 0.88, -0.15] },
};

export const ZERO_LOOK_ANGLES: CameraLookAngles = { yawRad: 0, pitchRad: 0 };

export function clampCameraAngles(
  angles: CameraLookAngles,
  preset: TrickstersCameraPreset,
): CameraLookAngles {
  const limits = LOOK_LIMITS[preset];
  return {
    yawRad: Math.max(-limits.maxYawRad, Math.min(limits.maxYawRad, angles.yawRad)),
    pitchRad: Math.max(-limits.maxPitchRad, Math.min(limits.maxPitchRad, angles.pitchRad)),
  };
}

export function applyCameraDragDelta(
  current: CameraLookAngles,
  dx: number,
  dy: number,
  preset: TrickstersCameraPreset,
  sensitivity = 0.0055,
): CameraLookAngles {
  return clampCameraAngles(
    {
      yawRad: current.yawRad - dx * sensitivity,
      pitchRad: current.pitchRad + dy * sensitivity,
    },
    preset,
  );
}

/**
 * Computes the final 3D camera position & look-at target combining the preset
 * transition rig with interactive user look-around/orbit drag offsets.
 */
export function computeCameraPose(
  preset: TrickstersCameraPreset,
  look: CameraLookAngles,
  timeSec = 0,
  exploded = false,
): CameraPose {
  const base = BASE_CAMERAS[preset];
  const clamped = clampCameraAngles(look, preset);

  // Subtle living drift on loading screen matching u_load.jpg
  const autoYaw = preset === 'loading' ? Math.sin(timeSec * 0.45) * 0.16 : 0;
  const totalYaw = clamped.yawRad + autoYaw;

  const dx = base.position[0] - base.lookAt[0];
  const dz = base.position[2] - base.lookAt[2];
  const radius = Math.hypot(dx, dz) || 0.4;
  const baseYaw = Math.atan2(dx, dz);

  const nextYaw = baseYaw + totalYaw;
  let camX = base.lookAt[0] + Math.sin(nextYaw) * radius;
  let camZ = base.lookAt[2] + Math.cos(nextYaw) * radius;
  let camY = base.position[1] + clamped.pitchRad * 2.2;

  if (exploded) {
    camX += Math.sin(timeSec * 72) * 0.16;
    camY += Math.cos(timeSec * 61) * 0.11;
    camZ += Math.sin(timeSec * 53) * 0.08;
  }

  return {
    position: [camX, Math.max(1.2, camY), camZ],
    lookAt: [
      base.lookAt[0] + Math.sin(totalYaw) * 0.45,
      base.lookAt[1] - clamped.pitchRad * 0.65,
      base.lookAt[2],
    ],
  };
}

/**
 * Assigns every seated player a guaranteed non-overlapping relative slot so the
 * local player ALWAYS sits at South looking across the round oak table at opponents:
 * - 4 players: local=south, others=west, north, east
 * - 3 players: local=south, others=west, east (symmetric framing across the oak table!)
 * - 2 players (mid-match after eliminations): local=south, other=north
 */
export function getRelativeSeatLayout(
  players: readonly TrickstersPlayerSeat[],
  localPlayerId: string,
): Array<{ seat: TrickstersPlayerSeat; slot: RelativeSeatSlot; coords: [number, number, number] }> {
  if (players.length === 0) return [];
  const ordered = [...players].sort((a, b) => a.seatIndex - b.seatIndex);
  const localIdx = ordered.findIndex((p) => p.id === localPlayerId);

  if (localIdx < 0) {
    const fallbackSlots: RelativeSeatSlot[] = ['north', 'east', 'south', 'west'];
    return ordered.slice(0, 4).map((seat, i) => ({
      seat,
      slot: fallbackSlots[i],
      coords: SEAT_WORLD_COORDS[fallbackSlots[i]],
    }));
  }

  const rotated: TrickstersPlayerSeat[] = [];
  for (let i = 0; i < ordered.length; i += 1) {
    rotated.push(ordered[(localIdx + i) % ordered.length]);
  }

  const opponentSlots: RelativeSeatSlot[] =
    rotated.length === 4
      ? ['west', 'north', 'east']
      : rotated.length === 3
        ? ['west', 'east']
        : ['north'];

  const layout: Array<{
    seat: TrickstersPlayerSeat;
    slot: RelativeSeatSlot;
    coords: [number, number, number];
  }> = [
    { seat: rotated[0], slot: 'south', coords: SEAT_WORLD_COORDS.south },
  ];

  rotated.slice(1, 4).forEach((seat, idx) => {
    const slot = opponentSlots[idx] ?? 'north';
    layout.push({ seat, slot, coords: SEAT_WORLD_COORDS[slot] });
  });

  return layout;
}
