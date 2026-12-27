import type { PublicCosmeticShowcase } from '@/domain/publicCosmetics';
import type { RankTier } from './auth';

export type HideAndSeekRole = 'hider' | 'seeker';

export type HideAndSeekPhase =
  | 'lobby'
  | 'role_intro'
  | 'hiding'
  | 'searching'
  | 'spectating'
  | 'game_over';

export type HideAndSeekPropKind =
  | 'trash_bin'
  | 'office_chair'
  | 'medical_cart'
  | 'box_crate'
  | 'potted_plant';

export interface HideAndSeekVector3 {
  x: number;
  y: number;
  z: number;
}

export interface HideAndSeekPlayerPosEntry {
  x: number;
  y: number;
  z: number;
  yaw: number;
  isMoving: boolean;
  updatedAt: number;
}

export interface HideAndSeekEmoteBubble {
  id: string;
  senderId: string;
  emoji: string;
  expiresAtMs: number;
}

export interface HideAndSeekPlayerState {
  id: string;
  displayName: string;
  avatarId: string;
  dpUri?: string | null;
  rank: RankTier;
  level: number;
  numberLabel: string;
  hairColor: string;
  hasHat: boolean;
  isOwner: boolean;
  role: HideAndSeekRole;
  isEliminated: boolean;
  isStunned: boolean;
  stunnedUntilMs: number;
  position: HideAndSeekVector3;
  yaw: number;
  isMoving: boolean;
  propKind: HideAndSeekPropKind | null;
  propRotationDeg: number;
  equippedCosmetics?: PublicCosmeticShowcase;
  hp: number;
  attackAttemptsLeft: number;
  lastSeenAt?: number;
}

export interface HideAndSeekKillFeedEntry {
  id: string;
  attackerId: string;
  attackerName: string;
  victimId: string;
  victimName: string;
  timestamp: number;
}

export interface HideAndSeekRoomState {
  roomId: string;
  roomCode: string;
  roomNumber: string;
  isPublic: boolean;
  ownerPlayerId: string;
  phase: HideAndSeekPhase;
  phaseDeadlineMs: number | null;
  roundNumber: number;
  players: HideAndSeekPlayerState[];
  minPlayersToStart: number;
  maxPlayers: number;
  killFeed: HideAndSeekKillFeedEntry[];
  winnerTeam: 'hiders' | 'seekers' | null;
  underAttackByPlayerId: Record<string, number>;
  xrayPulseByPlayerId: Record<string, number>;
  playerPosMap?: Record<string, HideAndSeekPlayerPosEntry>;
  emotes: HideAndSeekEmoteBubble[];
  updatedAt: number;
}

export interface HideAndSeekRoomSummary {
  roomId: string;
  roomCode: string;
  roomNumber: string;
  hostName: string;
  isPublic: boolean;
  playerCount: number;
  maxPlayers: number;
  phase: HideAndSeekPhase;
}

export interface HideAndSeekSettings {
  cameraSensitivity: number;
  bgmVolume: number;
  sfxVolume: number;
}

export interface HideAndSeekAbilityCooldowns {
  transformReadyAtMs: number;
  xrayReadyAtMs: number;
  counterReadyAtMs: number;
  attackReadyAtMs: number;
}

export interface HideAndSeekOverviewSlide {
  id: string;
  title: string;
  caption: string;
  secondaryCaption?: string;
  accentKind: 'teams' | 'transform' | 'counter' | 'radar' | 'attack';
}
