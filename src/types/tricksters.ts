import type { PublicCosmeticShowcase } from '@/domain/publicCosmetics';
import type { RankTier } from './auth';

export type TrickstersCardKind = 'sun' | 'moon' | 'star' | 'magician';
export type TrickstersThemeKind = 'sun' | 'moon' | 'star';
export type TrickstersMode = 'standard' | 'gold';

export type TrickstersPhase =
  | 'MATCHMAKING'
  | 'ROUND_DEAL'
  | 'TURN_ACTIVE'
  | 'REVEAL'
  | 'PENALTY_FUSE'
  | 'ROUND_END'
  | 'GAME_OVER';

export type TrickstersHatId = 'fedora' | 'tophat' | 'visor' | 'crown';
export type TrickstersQuestionEffectId = 'stamp' | 'shockwave' | 'shatter';
export type TrickstersLeadingEffectId = 'spotlight' | 'royal_glow' | 'emerald_pulse';

export interface TrickstersPreferences {
  musicVolume: number; // 0..100
  sfxVolume: number; // 0..100
  vibrationEnabled: boolean;
  blockBulletComments: boolean;
  hatId: TrickstersHatId;
  questionEffectId: TrickstersQuestionEffectId;
  leadingEffectId: TrickstersLeadingEffectId;
}

export interface TrickstersCard {
  id: string;
  kind: TrickstersCardKind;
}

export interface TrickstersPlayerSeat {
  id: string;
  displayName: string;
  avatarId: string;
  dpUri?: string | null;
  rank: RankTier;
  level: number;
  gender?: string | null;
  hatId: TrickstersHatId;
  equippedCosmetics?: PublicCosmeticShowcase;
  seatIndex: number; // 0..3
  isOwner: boolean;
  isConnected: boolean;
  isEliminated: boolean;
  isSpectating: boolean;
  fusesCut: number; // 0..3 (3/3 remaining => 0 cut; 1 real fuse explodes)
  handCount: number;
  lastSeenAt?: number;
}

export interface TrickstersPlayedBatch {
  playerId: string;
  playerName: string;
  cardIds: string[];
  claimedTheme: TrickstersThemeKind;
  count: number;
  playedAt: number;
}

export interface TrickstersRevealedCard {
  id: string;
  kind: TrickstersCardKind;
  matchesTheme: boolean; // green if true, red if false
}

export interface TrickstersRevealResult {
  questionerId: string;
  questionerName: string;
  questionedId: string;
  questionedName: string;
  questionSucceeded: boolean;
  penalizedPlayerId: string;
  penalizedPlayerName: string;
  wasAutoQuestion: boolean;
  revealedCards: TrickstersRevealedCard[];
}

export interface TrickstersFuseState {
  targetPlayerId: string;
  targetPlayerName: string;
  cutWireIndices: number[]; // indices in [0, 1, 2]
  exploded: boolean;
  lastCutIndex: number | null;
}

export interface TrickstersGiftEvent {
  id: string;
  senderId: string;
  senderName: string;
  targetId: string;
  targetName: string;
  giftId: 'egg' | 'flower' | 'bomb_toast';
  costCoins: number;
  timestamp: number;
}

export interface TrickstersBulletComment {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

/**
 * Public 4-player Tricksters Cafe room state synced across seats.
 * SECURITY INVARIANT: Never embeds another player's private hand cards
 * or the hidden `realFuseIndex` on the public projection.
 */
export interface TrickstersRoomState {
  roomId: string;
  roomCode: string;
  mode: TrickstersMode;
  isPrivate: boolean;
  ownerPlayerId: string;
  entryFee: number;
  basePoints: number;
  phase: TrickstersPhase;
  roundNumber: number;
  themeCard: TrickstersThemeKind | null;
  players: TrickstersPlayerSeat[];
  maxPlayers: 4;
  activeTurnPlayerId: string | null;
  turnDeadlineMs: number | null;
  lastPlay: TrickstersPlayedBatch | null;
  revealResult: TrickstersRevealResult | null;
  fuseState: TrickstersFuseState | null;
  /** Persisted per-player cut wire indices across rounds so cut fuses never reset mid-match */
  cutWiresByPlayerId?: Record<string, number[]>;
  winnerPlayerId: string | null;
  lastGift?: TrickstersGiftEvent | null;
  bulletComments: TrickstersBulletComment[];
  updatedAt: number;
}

export interface TrickstersPrivateHand {
  roomId: string;
  roundNumber: number;
  playerId: string;
  cards: TrickstersCard[];
}

export interface TrickstersRoomSummary {
  roomId: string;
  roomCode: string;
  hostName: string;
  mode: TrickstersMode;
  entryFee: number;
  playerCount: number;
  maxPlayers: 4;
  phase: TrickstersPhase;
}

export interface TrickstersEngineSnapshot {
  room: TrickstersRoomState;
  handsByPlayerId: Record<string, TrickstersCard[]>;
  playedCardsById: Record<string, TrickstersCard>;
  realFuseByPlayerId: Record<string, number>;
}
