import type {
  HideAndSeekAbilityCooldowns,
  HideAndSeekOverviewSlide,
  HideAndSeekPlayerState,
  HideAndSeekPropKind,
  HideAndSeekRoomState,
  HideAndSeekSettings,
  HideAndSeekVector3,
} from '@/types/hideAndSeek';
import { resolveTrailColorHex } from './cosmeticStyles';
import type { PublicCosmeticShowcase } from './publicCosmetics';
import { sanitizePublicCosmetics } from './publicCosmetics';
import type { RankTier } from '@/types';

export const HIDE_AND_SEEK_CONSTANTS = {
  minPlayersToStart: 3,
  maxPlayers: 8,
  roleIntroDurationMs: 4_200,
  hidingDurationSeconds: 18,
  searchingDurationSeconds: 179,
  transformCooldownMs: 3_000,
  xrayCooldownMs: 10_000,
  xrayActiveDurationMs: 4_000,
  xrayScanRange: 22,
  counterCooldownMs: 12_000,
  counterStunDurationMs: 3_000,
  counterRange: 3.8,
  attackCooldownMs: 2_200,
  attackRange: 3.0,
  seekerMaxAttempts: 5,
  underAttackDurationMs: 2_600,
  midGameLeavePenaltyCoins: 10,
  propRotationStepDeg: 45,
  walkSpeed: 4.2,
  propWalkSpeed: 3.3,
  lobbyHalfX: 8.6,
  lobbyHalfZ: 7.4,
  hospitalHalfX: 11.4,
  hospitalHalfZ: 12.6,
  emoteDurationMs: 3_200,
} as const;

export const DEFAULT_HIDE_AND_SEEK_SETTINGS: HideAndSeekSettings = {
  cameraSensitivity: 55,
  bgmVolume: 50,
  sfxVolume: 75,
};

export const DEFAULT_HIDE_AND_SEEK_COOLDOWNS: HideAndSeekAbilityCooldowns = {
  transformReadyAtMs: 0,
  xrayReadyAtMs: 0,
  counterReadyAtMs: 0,
  attackReadyAtMs: 0,
};

export const HIDE_AND_SEEK_HAIR_COLORS = [
  '#5C3A21',
  '#E2E8F0',
  '#D9B24C',
  '#2E1A14',
  '#8B4513',
  '#475569',
] as const;

export const HIDE_AND_SEEK_TRANSFORM_PROPS: readonly HideAndSeekPropKind[] = [
  'trash_bin',
  'office_chair',
  'medical_cart',
  'box_crate',
  'potted_plant',
] as const;

export const HIDE_AND_SEEK_PROP_LABELS: Record<HideAndSeekPropKind, string> = {
  trash_bin: 'Trash Bin',
  office_chair: 'Swivel Chair',
  medical_cart: 'Medical Cart',
  box_crate: 'Supply Crate',
  potted_plant: 'Potted Plant',
};

export const HIDE_AND_SEEK_EMOTES = ['👋', '😂', '😱', '🤫', '🔥', '❤️'] as const;

export const HIDE_AND_SEEK_OVERVIEW_SLIDES: readonly HideAndSeekOverviewSlide[] = [
  {
    id: 'teams',
    title: 'Two Teams',
    caption:
      'There are two teams: Hiders and Seekers. Hiders must stay hidden until the game ends to avoid being eliminated.',
    accentKind: 'teams',
  },
  {
    id: 'transform',
    title: 'Transform & Hide',
    caption: 'Seekers aim to eliminate as many Hiders as possible',
    secondaryCaption: "Hiders can transform, try to hide in a place that's hard to be found",
    accentKind: 'transform',
  },
  {
    id: 'counter',
    title: 'Counter & Stun',
    caption: 'Hiders can counterattack and stun the seekers for a period of time.',
    accentKind: 'counter',
  },
  {
    id: 'radar',
    title: 'Radar Tracking',
    caption: "Seekers have Radar to track Hiders' locations",
    accentKind: 'radar',
  },
  {
    id: 'attack',
    title: 'Careful Strikes',
    caption: 'The seeker usually has limited attack frequency. Watch out before you attack !',
    accentKind: 'attack',
  },
] as const;

export const HIDE_AND_SEEK_JOIN_SPAWNS: readonly HideAndSeekVector3[] = [
  { x: 0, y: 0, z: 2.2 },
  { x: -2.4, y: 0, z: 1.0 },
  { x: 2.2, y: 0, z: 1.4 },
  { x: -1.6, y: 0, z: -1.6 },
  { x: 1.8, y: 0, z: -1.2 },
  { x: -4.2, y: 0, z: 0.4 },
  { x: 3.8, y: 0, z: 2.8 },
  { x: 0.2, y: 0, z: -3.2 },
];

export const HIDE_AND_SEEK_HOSPITAL_SPAWNS: Readonly<Record<'hider' | 'seeker', readonly HideAndSeekVector3[]>> = {
  hider: [
    { x: -5.2, y: 0, z: 3.4 },
    { x: 4.8, y: 0, z: -1.8 },
    { x: -6.4, y: 0, z: -4.2 },
    { x: 6.2, y: 0, z: 4.8 },
    { x: -1.8, y: 0, z: 6.4 },
    { x: 2.2, y: 0, z: -6.4 },
  ],
  seeker: [
    { x: 0.0, y: 0, z: -9.0 },
    { x: 1.8, y: 0, z: -8.6 },
    { x: -1.8, y: 0, z: -8.6 },
  ],
};

export interface HideAndSeekJoinProfile {
  id: string;
  displayName: string;
  avatarId: string;
  dpUri?: string | null;
  rank: RankTier;
  level: number;
  equippedCosmetics?: PublicCosmeticShowcase;
}

export function formatPlayerNumber(seatIndex: number): string {
  const n = Math.max(1, Math.min(99, seatIndex + 1));
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Resolve a player's safe 3D footstep trail puff hex color from their mirrored
 * public showcase metadata (local player may supply a wallet fallback).
 * Always returns a valid numeric hex color, defaulting to classic white dust.
 */
export function resolvePlayerTrailColorHex(
  player: Pick<HideAndSeekPlayerState, 'equippedCosmetics'> | null | undefined,
  localFallbackHex?: number,
): number {
  const safe = sanitizePublicCosmetics(player?.equippedCosmetics);
  if (safe.equippedTrailId) {
    return resolveTrailColorHex(safe.equippedTrailId);
  }
  return typeof localFallbackHex === 'number' && Number.isFinite(localFallbackHex)
    ? localFallbackHex
    : 0xffffff;
}

export function createHideAndSeekPlayer(
  profile: HideAndSeekJoinProfile,
  seatIndex: number,
  isOwner: boolean,
  nowMs: number = Date.now(),
): HideAndSeekPlayerState {
  const spawn = HIDE_AND_SEEK_JOIN_SPAWNS[seatIndex % HIDE_AND_SEEK_JOIN_SPAWNS.length];
  return {
    id: profile.id,
    displayName: profile.displayName,
    avatarId: profile.avatarId,
    dpUri: profile.dpUri ?? null,
    rank: profile.rank,
    level: profile.level,
    ...(profile.equippedCosmetics ? { equippedCosmetics: profile.equippedCosmetics } : {}),
    numberLabel: formatPlayerNumber(seatIndex),
    hairColor: HIDE_AND_SEEK_HAIR_COLORS[seatIndex % HIDE_AND_SEEK_HAIR_COLORS.length],
    hasHat: seatIndex % 4 === 2,
    isOwner,
    role: 'hider',
    isEliminated: false,
    isStunned: false,
    stunnedUntilMs: 0,
    position: { ...spawn },
    yaw: seatIndex % 2 === 0 ? 0 : Math.PI * 0.25,
    isMoving: false,
    propKind: null,
    propRotationDeg: 0,
    hp: 2,
    attackAttemptsLeft: HIDE_AND_SEEK_CONSTANTS.seekerMaxAttempts,
    lastSeenAt: nowMs,
  };
}

export function createHideAndSeekRoom(
  roomId: string,
  roomCode: string,
  roomNumber: string,
  host: HideAndSeekJoinProfile,
  isPublic = true,
  nowMs: number = Date.now(),
): HideAndSeekRoomState {
  return {
    roomId,
    roomCode,
    roomNumber,
    isPublic,
    ownerPlayerId: host.id,
    phase: 'lobby',
    phaseDeadlineMs: null,
    roundNumber: 0,
    players: [createHideAndSeekPlayer(host, 0, true, nowMs)],
    minPlayersToStart: HIDE_AND_SEEK_CONSTANTS.minPlayersToStart,
    maxPlayers: HIDE_AND_SEEK_CONSTANTS.maxPlayers,
    killFeed: [],
    winnerTeam: null,
    underAttackByPlayerId: {},
    xrayPulseByPlayerId: {},
    emotes: [],
    updatedAt: nowMs,
  };
}

export function toggleRoomPublicPrivate(
  room: HideAndSeekRoomState,
  nowMs: number = Date.now(),
): HideAndSeekRoomState {
  return { ...room, isPublic: !room.isPublic, updatedAt: nowMs };
}

export function assignHideAndSeekRoles(
  room: HideAndSeekRoomState,
  rng: () => number = Math.random,
  nowMs: number = Date.now(),
): HideAndSeekRoomState {
  if (room.players.length < room.minPlayersToStart) {
    throw new Error(
      `Need at least ${room.minPlayersToStart} players in the lobby to start Hide and Seek.`,
    );
  }
  const indices = room.players.map((_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  // 1 seeker for 3-5 players, 2 seekers for 6-8 players
  const seekerCount = room.players.length >= 6 ? 2 : 1;
  const seekerSet = new Set(indices.slice(0, seekerCount));

  let hiderSpawnIdx = 0;
  let seekerSpawnIdx = 0;
  const players: HideAndSeekPlayerState[] = room.players.map((p, idx) => {
    const role = seekerSet.has(idx) ? 'seeker' : 'hider';
    const spawn =
      role === 'seeker'
        ? HIDE_AND_SEEK_HOSPITAL_SPAWNS.seeker[
            seekerSpawnIdx++ % HIDE_AND_SEEK_HOSPITAL_SPAWNS.seeker.length
          ]
        : HIDE_AND_SEEK_HOSPITAL_SPAWNS.hider[
            hiderSpawnIdx++ % HIDE_AND_SEEK_HOSPITAL_SPAWNS.hider.length
          ];
    return {
      ...p,
      role,
      isEliminated: false,
      isStunned: false,
      stunnedUntilMs: 0,
      position: { ...spawn },
      yaw: role === 'seeker' ? 0 : Math.PI,
      isMoving: false,
      propKind: null,
      propRotationDeg: 0,
      hp: 2,
      attackAttemptsLeft: HIDE_AND_SEEK_CONSTANTS.seekerMaxAttempts,
    };
  });

  return {
    ...room,
    phase: 'role_intro',
    phaseDeadlineMs: nowMs + HIDE_AND_SEEK_CONSTANTS.roleIntroDurationMs,
    roundNumber: room.roundNumber + 1,
    players,
    killFeed: [],
    winnerTeam: null,
    underAttackByPlayerId: {},
    xrayPulseByPlayerId: {},
    updatedAt: nowMs,
  };
}

export function startHidingPhase(
  room: HideAndSeekRoomState,
  nowMs: number = Date.now(),
): HideAndSeekRoomState {
  return {
    ...room,
    phase: 'hiding',
    phaseDeadlineMs: nowMs + HIDE_AND_SEEK_CONSTANTS.hidingDurationSeconds * 1000,
    updatedAt: nowMs,
  };
}

export function startSearchingPhase(
  room: HideAndSeekRoomState,
  nowMs: number = Date.now(),
): HideAndSeekRoomState {
  return {
    ...room,
    phase: 'searching',
    phaseDeadlineMs: nowMs + HIDE_AND_SEEK_CONSTANTS.searchingDurationSeconds * 1000,
    updatedAt: nowMs,
  };
}

export function advanceHideAndSeekPhase(
  room: HideAndSeekRoomState,
  nowMs: number = Date.now(),
): HideAndSeekRoomState {
  if (room.phase === 'role_intro') {
    return startHidingPhase(room, nowMs);
  }
  if (room.phase === 'hiding') {
    return startSearchingPhase(room, nowMs);
  }
  if (room.phase === 'searching') {
    const { remaining } = countRemainingHiders(room);
    return {
      ...room,
      phase: 'game_over',
      phaseDeadlineMs: null,
      winnerTeam: remaining > 0 ? 'hiders' : 'seekers',
      updatedAt: nowMs,
    };
  }
  return room;
}

export function resetToHideAndSeekLobby(
  room: HideAndSeekRoomState,
  nowMs: number = Date.now(),
): HideAndSeekRoomState {
  return {
    ...room,
    phase: 'lobby',
    phaseDeadlineMs: null,
    killFeed: [],
    winnerTeam: null,
    underAttackByPlayerId: {},
    xrayPulseByPlayerId: {},
    players: room.players.map((p, idx) => ({
      ...p,
      role: 'hider',
      isEliminated: false,
      isStunned: false,
      stunnedUntilMs: 0,
      propKind: null,
      propRotationDeg: 0,
      isMoving: false,
      position: { ...HIDE_AND_SEEK_JOIN_SPAWNS[idx % HIDE_AND_SEEK_JOIN_SPAWNS.length] },
      attackAttemptsLeft: HIDE_AND_SEEK_CONSTANTS.seekerMaxAttempts,
      hp: 2,
    })),
    updatedAt: nowMs,
  };
}

export function countRemainingHiders(room: HideAndSeekRoomState): {
  remaining: number;
  total: number;
} {
  const hiders = room.players.filter((p) => p.role === 'hider');
  const remaining = hiders.filter((p) => !p.isEliminated).length;
  return { remaining, total: hiders.length };
}

export function toggleTransformProp(
  room: HideAndSeekRoomState,
  playerId: string,
  cooldowns: HideAndSeekAbilityCooldowns,
  nowMs: number = Date.now(),
  preferredProp?: HideAndSeekPropKind,
): {
  ok: boolean;
  room: HideAndSeekRoomState;
  cooldowns: HideAndSeekAbilityCooldowns;
  propKind: HideAndSeekPropKind | null;
  error?: string;
} {
  if (room.phase !== 'hiding' && room.phase !== 'searching') {
    return { ok: false, room, cooldowns, propKind: null, error: 'Transform works during the match.' };
  }
  const actor = room.players.find((p) => p.id === playerId);
  if (!actor || actor.isEliminated || actor.role !== 'hider') {
    return { ok: false, room, cooldowns, propKind: null, error: 'Only active Hiders can transform.' };
  }
  if (nowMs < cooldowns.transformReadyAtMs) {
    const left = Math.ceil((cooldowns.transformReadyAtMs - nowMs) / 1000);
    return { ok: false, room, cooldowns, propKind: actor.propKind, error: `Transform ready in ${left}s.` };
  }

  let nextProp: HideAndSeekPropKind | null;
  if (preferredProp) {
    nextProp = preferredProp;
  } else if (!actor.propKind) {
    nextProp = 'trash_bin';
  } else {
    const idx = HIDE_AND_SEEK_TRANSFORM_PROPS.indexOf(actor.propKind);
    nextProp =
      idx === 0
        ? 'office_chair'
        : idx < HIDE_AND_SEEK_TRANSFORM_PROPS.length - 1
          ? HIDE_AND_SEEK_TRANSFORM_PROPS[idx + 1]
          : null;
  }

  const nextRoom: HideAndSeekRoomState = {
    ...room,
    players: room.players.map((p) =>
      p.id === playerId
        ? { ...p, propKind: nextProp, propRotationDeg: nextProp ? p.propRotationDeg : 0 }
        : p,
    ),
    updatedAt: nowMs,
  };
  return {
    ok: true,
    room: nextRoom,
    cooldowns: {
      ...cooldowns,
      transformReadyAtMs: nowMs + HIDE_AND_SEEK_CONSTANTS.transformCooldownMs,
    },
    propKind: nextProp,
  };
}

export function rotatePlayerProp(
  room: HideAndSeekRoomState,
  playerId: string,
  deltaDeg: number,
  nowMs: number = Date.now(),
): HideAndSeekRoomState {
  return {
    ...room,
    players: room.players.map((p) => {
      if (p.id !== playerId || !p.propKind) return p;
      const nextDeg = ((p.propRotationDeg + deltaDeg) % 360 + 360) % 360;
      return { ...p, propRotationDeg: nextDeg };
    }),
    updatedAt: nowMs,
  };
}

export function triggerXrayVision(
  room: HideAndSeekRoomState,
  playerId: string,
  cooldowns: HideAndSeekAbilityCooldowns,
  nowMs: number = Date.now(),
): {
  ok: boolean;
  room: HideAndSeekRoomState;
  cooldowns: HideAndSeekAbilityCooldowns;
  detectedIds: string[];
  error?: string;
} {
  if (room.phase !== 'hiding' && room.phase !== 'searching') {
    return { ok: false, room, cooldowns, detectedIds: [], error: 'X-ray Vision works in-match.' };
  }
  const actor = room.players.find((p) => p.id === playerId);
  if (!actor || actor.isEliminated) {
    return { ok: false, room, cooldowns, detectedIds: [], error: 'Unavailable while eliminated.' };
  }
  if (nowMs < cooldowns.xrayReadyAtMs) {
    const left = Math.ceil((cooldowns.xrayReadyAtMs - nowMs) / 1000);
    return { ok: false, room, cooldowns, detectedIds: [], error: `X-ray Vision ready in ${left}s.` };
  }

  const hits = computeScanTargets(room, playerId, HIDE_AND_SEEK_CONSTANTS.xrayScanRange);
  return {
    ok: true,
    room: {
      ...room,
      xrayPulseByPlayerId: {
        ...room.xrayPulseByPlayerId,
        [playerId]: nowMs + HIDE_AND_SEEK_CONSTANTS.xrayActiveDurationMs,
      },
      updatedAt: nowMs,
    },
    cooldowns: {
      ...cooldowns,
      xrayReadyAtMs: nowMs + HIDE_AND_SEEK_CONSTANTS.xrayCooldownMs,
    },
    detectedIds: hits.map((h) => h.id),
  };
}

export function computeScanTargets(
  room: HideAndSeekRoomState,
  scannerId: string,
  maxDistance: number = HIDE_AND_SEEK_CONSTANTS.xrayScanRange,
): Array<{ id: string; role: 'hider' | 'seeker'; distance: number }> {
  const scanner = room.players.find((p) => p.id === scannerId);
  if (!scanner) return [];
  const results: Array<{ id: string; role: 'hider' | 'seeker'; distance: number }> = [];
  for (const p of room.players) {
    if (p.id === scannerId || p.isEliminated) continue;
    const dx = p.position.x - scanner.position.x;
    const dz = p.position.z - scanner.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= maxDistance) {
      results.push({ id: p.id, role: p.role, distance: dist });
    }
  }
  return results.sort((a, b) => a.distance - b.distance);
}

export function triggerCounterAbility(
  room: HideAndSeekRoomState,
  playerId: string,
  cooldowns: HideAndSeekAbilityCooldowns,
  nowMs: number = Date.now(),
): {
  ok: boolean;
  room: HideAndSeekRoomState;
  cooldowns: HideAndSeekAbilityCooldowns;
  stunnedSeekerId: string | null;
  error?: string;
} {
  if (room.phase !== 'searching') {
    return { ok: false, room, cooldowns, stunnedSeekerId: null, error: 'Counter is active during searching.' };
  }
  const actor = room.players.find((p) => p.id === playerId);
  if (!actor || actor.isEliminated || actor.role !== 'hider') {
    return { ok: false, room, cooldowns, stunnedSeekerId: null, error: 'Only active Hiders can Counter.' };
  }
  if (nowMs < cooldowns.counterReadyAtMs) {
    const left = Math.ceil((cooldowns.counterReadyAtMs - nowMs) / 1000);
    return { ok: false, room, cooldowns, stunnedSeekerId: null, error: `Counter ready in ${left}s.` };
  }

  let closestSeeker: HideAndSeekPlayerState | null = null;
  let closestDist: number = HIDE_AND_SEEK_CONSTANTS.counterRange;
  for (const p of room.players) {
    if (p.role !== 'seeker' || p.isEliminated) continue;
    const dist = Math.hypot(p.position.x - actor.position.x, p.position.z - actor.position.z);
    if (dist <= closestDist) {
      closestDist = dist;
      closestSeeker = p;
    }
  }

  const nextRoom: HideAndSeekRoomState = closestSeeker
    ? {
        ...room,
        players: room.players.map((p) =>
          p.id === closestSeeker!.id
            ? {
                ...p,
                isStunned: true,
                stunnedUntilMs: nowMs + HIDE_AND_SEEK_CONSTANTS.counterStunDurationMs,
              }
            : p,
        ),
        updatedAt: nowMs,
      }
    : { ...room, updatedAt: nowMs };

  return {
    ok: true,
    room: nextRoom,
    cooldowns: {
      ...cooldowns,
      counterReadyAtMs: nowMs + HIDE_AND_SEEK_CONSTANTS.counterCooldownMs,
    },
    stunnedSeekerId: closestSeeker?.id ?? null,
  };
}

export function performSeekerAttack(
  room: HideAndSeekRoomState,
  seekerId: string,
  targetId?: string,
  cooldowns?: HideAndSeekAbilityCooldowns,
  nowMs: number = Date.now(),
): {
  ok: boolean;
  room: HideAndSeekRoomState;
  cooldowns?: HideAndSeekAbilityCooldowns;
  eliminatedPlayerId: string | null;
  error?: string;
} {
  if (room.phase !== 'searching') {
    return { ok: false, room, cooldowns, eliminatedPlayerId: null, error: 'Wait for Hiding Time to end!' };
  }
  const seeker = room.players.find((p) => p.id === seekerId);
  if (!seeker || seeker.role !== 'seeker' || seeker.isEliminated) {
    return { ok: false, room, cooldowns, eliminatedPlayerId: null, error: 'Only active Seekers can attack.' };
  }
  if (seeker.isStunned && nowMs < seeker.stunnedUntilMs) {
    return { ok: false, room, cooldowns, eliminatedPlayerId: null, error: 'You are stunned!' };
  }
  if (seeker.attackAttemptsLeft <= 0) {
    return { ok: false, room, cooldowns, eliminatedPlayerId: null, error: 'No attack attempts remaining!' };
  }
  if (cooldowns && nowMs < cooldowns.attackReadyAtMs) {
    return { ok: false, room, cooldowns, eliminatedPlayerId: null, error: 'Attack recharging...' };
  }

  let victim: HideAndSeekPlayerState | null = null;
  if (targetId) {
    const candidate = room.players.find((p) => p.id === targetId && p.role === 'hider' && !p.isEliminated);
    if (candidate) {
      const d = Math.hypot(candidate.position.x - seeker.position.x, candidate.position.z - seeker.position.z);
      if (d <= HIDE_AND_SEEK_CONSTANTS.attackRange) victim = candidate;
    }
  } else {
    let best: number = HIDE_AND_SEEK_CONSTANTS.attackRange;
    for (const p of room.players) {
      if (p.role !== 'hider' || p.isEliminated) continue;
      const d = Math.hypot(p.position.x - seeker.position.x, p.position.z - seeker.position.z);
      if (d <= best) {
        best = d;
        victim = p;
      }
    }
  }

  const nextPlayers = room.players.map((p) => {
    if (p.id === seekerId) {
      return {
        ...p,
        isStunned: false,
        attackAttemptsLeft: victim ? p.attackAttemptsLeft : Math.max(0, p.attackAttemptsLeft - 1),
      };
    }
    if (victim && p.id === victim.id) {
      return { ...p, isEliminated: true, propKind: null, isMoving: false, hp: 0 };
    }
    return p;
  });

  const killFeed = victim
    ? [
        ...room.killFeed.slice(-7),
        {
          id: `kill-${nowMs}-${victim.id}`,
          attackerId: seeker.id,
          attackerName: seeker.displayName,
          victimId: victim.id,
          victimName: victim.displayName,
          timestamp: nowMs,
        },
      ]
    : room.killFeed;

  const hidersLeft = nextPlayers.filter((p) => p.role === 'hider' && !p.isEliminated).length;
  const gameEnded = hidersLeft === 0;
  const underAttackByPlayerId = { ...room.underAttackByPlayerId };
  if (victim) {
    underAttackByPlayerId[victim.id] = nowMs + HIDE_AND_SEEK_CONSTANTS.underAttackDurationMs;
  }

  const nextRoom: HideAndSeekRoomState = {
    ...room,
    players: nextPlayers,
    killFeed,
    underAttackByPlayerId,
    phase: gameEnded ? 'game_over' : room.phase,
    phaseDeadlineMs: gameEnded ? null : room.phaseDeadlineMs,
    winnerTeam: gameEnded ? 'seekers' : room.winnerTeam,
    updatedAt: nowMs,
  };

  return {
    ok: true,
    room: nextRoom,
    cooldowns: cooldowns
      ? { ...cooldowns, attackReadyAtMs: nowMs + HIDE_AND_SEEK_CONSTANTS.attackCooldownMs }
      : undefined,
    eliminatedPlayerId: victim?.id ?? null,
  };
}

export function cycleSpectatorTarget(
  alivePlayerIds: readonly string[],
  currentTargetId: string | null,
  direction: 'prev' | 'next',
): string | null {
  if (alivePlayerIds.length === 0) return null;
  if (!currentTargetId) return alivePlayerIds[0];
  const idx = alivePlayerIds.indexOf(currentTargetId);
  if (idx === -1) return alivePlayerIds[0];
  const delta = direction === 'next' ? 1 : -1;
  return alivePlayerIds[(idx + delta + alivePlayerIds.length) % alivePlayerIds.length];
}

export interface ObstacleAabb {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Single-source-of-truth padded AABB colliders matching `HideAndSeek3DScene.tsx`
 * furniture coordinates so players never clip through beds, bar, chairs, wheelchair,
 * water cooler, or restroom fixtures while keeping every spawn point and doorway open.
 */
export const LOBBY_OBSTACLES: readonly ObstacleAabb[] = [
  { id: 'bar_front', minX: 3.1, maxX: 9.0, minZ: -5.4, maxZ: -3.2 },
  { id: 'bar_return', minX: 2.75, maxX: 4.15, minZ: -7.6, maxZ: -4.4 },
  { id: 'fridge', minX: 7.75, maxX: 9.2, minZ: -7.25, maxZ: -5.75 },
  { id: 'armchairs_left', minX: -6.75, maxX: 0.45, minZ: -7.6, maxZ: -6.15 },
];

export const HOSPITAL_OBSTACLES: readonly ObstacleAabb[] = [
  { id: 'central_pillar', minX: -0.92, maxX: 0.92, minZ: -0.92, maxZ: 0.92 },
  { id: 'bed_north', minX: -10.45, maxX: -7.15, minZ: -6.95, maxZ: -5.05 },
  { id: 'bed_south', minX: -10.45, maxX: -7.15, minZ: 1.05, maxZ: 2.95 },
  { id: 'waiting_chairs', minX: -4.45, maxX: -0.35, minZ: -11.45, maxZ: -10.15 },
  { id: 'supply_cabinet', minX: -9.75, maxX: -7.45, minZ: -13.1, maxZ: -11.95 },
  { id: 'wheelchair', minX: 3.12, maxX: 4.48, minZ: 5.5, maxZ: 6.9 },
  { id: 'water_cooler', minX: 2.25, maxX: 3.35, minZ: -11.15, maxZ: -10.05 },
  { id: 'restroom_stalls', minX: 8.92, maxX: 11.8, minZ: -6.85, maxZ: -0.35 },
  { id: 'restroom_urinals', minX: 10.85, maxX: 11.8, minZ: -1.75, maxZ: 2.45 },
  { id: 'restroom_sinks', minX: 10.65, maxX: 11.8, minZ: 3.25, maxZ: 7.95 },
];

function pushOutOfAabb(x: number, z: number, box: ObstacleAabb): [number, number] {
  if (x <= box.minX || x >= box.maxX || z <= box.minZ || z >= box.maxZ) {
    return [x, z];
  }
  const left = x - box.minX;
  const right = box.maxX - x;
  const top = z - box.minZ;
  const bottom = box.maxZ - z;
  const minPen = Math.min(left, right, top, bottom);
  if (minPen === left) return [box.minX, z];
  if (minPen === right) return [box.maxX, z];
  if (minPen === top) return [x, box.minZ];
  return [x, box.maxZ];
}

export function clampHideAndSeekPosition(
  pos: HideAndSeekVector3,
  isHospital: boolean,
): HideAndSeekVector3 {
  const halfX = isHospital
    ? HIDE_AND_SEEK_CONSTANTS.hospitalHalfX
    : HIDE_AND_SEEK_CONSTANTS.lobbyHalfX;
  const halfZ = isHospital
    ? HIDE_AND_SEEK_CONSTANTS.hospitalHalfZ
    : HIDE_AND_SEEK_CONSTANTS.lobbyHalfZ;

  let x = Math.max(-halfX, Math.min(halfX, pos.x));
  let z = Math.max(-halfZ, Math.min(halfZ, pos.z));

  const obstacles = isHospital ? HOSPITAL_OBSTACLES : LOBBY_OBSTACLES;
  // Two-pass resolve keeps corner slides clean without trapping players between adjacent AABBs
  for (let pass = 0; pass < 2; pass += 1) {
    for (const box of obstacles) {
      [x, z] = pushOutOfAabb(x, z, box);
    }
    x = Math.max(-halfX, Math.min(halfX, x));
    z = Math.max(-halfZ, Math.min(halfZ, z));
  }

  return { x, y: 0, z };
}

export function computeRemainingSeconds(
  deadlineMs: number | null,
  nowMs: number = Date.now(),
): number {
  if (!deadlineMs) return 0;
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

export function computeCooldownSecondsLeft(
  readyAtMs: number,
  nowMs: number = Date.now(),
): number {
  return Math.max(0, Math.ceil((readyAtMs - nowMs) / 1000));
}

export function formatMatchClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mm = Math.floor(safe / 60);
  const ss = safe % 60;
  return `${mm < 10 ? '0' : ''}${mm}:${ss < 10 ? '0' : ''}${ss}`;
}

export function computeMidGameExitPenalty(
  phase: HideAndSeekRoomState['phase'],
  currentBalance: number,
): { penaltyCoins: number; nextBalance: number; isMidGame: boolean } {
  const isMidGame = phase === 'role_intro' || phase === 'hiding' || phase === 'searching';
  const penaltyCoins = isMidGame ? HIDE_AND_SEEK_CONSTANTS.midGameLeavePenaltyCoins : 0;
  return {
    penaltyCoins,
    nextBalance: Math.max(0, currentBalance - penaltyCoins),
    isMidGame,
  };
}
