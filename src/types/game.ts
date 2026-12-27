import type { PublicCosmeticShowcase } from '@/domain/publicCosmetics';
import type { RankTier } from './auth';

/**
 * Strict finite-state machine phases for a SpyVoice match.
 * Invalid transitions are rejected by src/domain/stateMachine.ts.
 */
export type GamePhase =
  | 'LOBBY'
  | 'CATEGORY_VOTE'
  | 'WORD_REVEAL'
  | 'DISCUSSION'
  | 'PLAYER_VOTE'
  | 'RESULTS'
  | 'NEXT_ROUND';

export type RoomMode = 'quick' | 'ranked' | 'custom';

export type CategoryId = 'food' | 'life' | 'nature' | 'entertainment' | 'desi_culture';

export interface CategoryDefinition {
  id: CategoryId;
  label: string;
  emoji: string;
  tagline: string;
}

export interface WordPair {
  id: string;
  categoryId: CategoryId;
  civilianWord: string;
  spyWord: string;
}

export type StakeTier = 'classic' | 'ranked';

/**
 * Public player projection broadcast to every member of the room.
 * SECURITY INVARIANT: Never contains exact DOB, email, phone, auth tokens,
 * secret words, role flags, or isSpy.
 */
export interface RoomPlayer {
  id: string;
  playerTag?: string;
  displayName: string;
  avatarId: string;
  dpUri?: string | null;
  badgeId: string;
  rank: RankTier;
  level: number;
  age?: number | null;
  gender?: string | null;
  equippedCosmetics?: PublicCosmeticShowcase;
  seatIndex: number; // 0..5 (0..2 left column, 3..5 right column)
  isHost: boolean;
  isReady: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isConnected: boolean;
  hasVotedCategory: boolean;
  hasVotedPlayer: boolean;
  isBot: boolean;
  lastSeenAt?: number;
}

/**
 * Turn-by-turn speaking state during DISCUSSION.
 */
export interface RoomTurnState {
  turnOrderPlayerIds: string[];
  firstSpeakerPlayerId?: string | null;
  currentTurnIndex: number;
  activeSpeakerPlayerId: string | null;
  completedTurnPlayerIds: string[];
  turnDurationSeconds: number;
  turnDeadlineMs: number;
}

/**
 * Private per-player state returned ONLY by GameEngineService.getPrivateState(roomId, playerId).
 * SECURITY INVARIANT: Intentionally does NOT expose isSpy to the player during active play
 * so the Spy receives a blind closely-related word just like civilians.
 */
export interface PrivatePlayerState {
  roomId: string;
  roundNumber: number;
  playerId: string;
  categoryId: CategoryId;
  /** null ONLY in Wordless Spy mode when this player receives a blank card */
  assignedWord: string | null;
}

export interface EventLogEntry {
  id: string;
  timestamp: number;
  kind: 'system' | 'join' | 'phase' | 'vote' | 'honor' | 'turn' | 'chat' | 'error';
  message: string;
  senderId?: string;
}

export interface RoundVoteSummary {
  voterId: string;
  voterName: string;
  targetId: string;
  targetName: string;
}

export interface RevealedPlayerWord {
  playerId: string;
  displayName: string;
  avatarId: string;
  word: string;
  isSpy: boolean;
  votesReceived: number;
  coinReward: number;
}

/**
 * Released ONLY when GamePhase transitions to RESULTS.
 */
export interface RoundResults {
  roundNumber: number;
  categoryId: CategoryId;
  spyPlayerId: string;
  spyPlayerName: string;
  spyCaught: boolean;
  eliminatedPlayerId: string | null;
  eliminatedPlayerName: string | null;
  civilianWord: string;
  spyWord: string;
  isWordlessSpy?: boolean;
  isTie: boolean;
  votes: RoundVoteSummary[];
  playerReveals: RevealedPlayerWord[];
  localPlayerReward: number;
  localPlayerWon: boolean;
  localPlayerXpEarned: number;
}

/**
 * Public room state shared with all clients.
 * SECURITY INVARIANT: Zero secret words, zero spy identifiers during active phases.
 */
export interface RoomPublicState {
  roomId: string;
  roomCode: string;
  mode: RoomMode;
  isWordlessSpy?: boolean;
  isPrivate: boolean;
  ownerPlayerId: string;
  entryFee: number;
  prizePool: number;
  phase: GamePhase;
  roundNumber: number;
  players: RoomPlayer[];
  minPlayers: 3;
  maxPlayers: 6;
  activeCategory: CategoryId | null;
  categoryVoteCounts: Record<CategoryId, number>;
  phaseDeadlineMs: number | null;
  turnState: RoomTurnState | null;
  eventLog: EventLogEntry[];
  results: RoundResults | null;
}

export interface ActiveRoomSummary {
  roomId: string;
  roomCode: string;
  hostName: string;
  mode: RoomMode;
  isWordlessSpy?: boolean;
  entryFee?: number;
  playerCount: number;
  maxPlayers: 6;
  phase: GamePhase;
}

export interface HonorAnnouncement {
  id: string;
  playerName: string;
  rank: RankTier;
  entryEffectId?: string;
  timestamp: number;
}

export interface CreateRoomInput {
  mode: RoomMode;
  stake?: StakeTier;
  isWordlessSpy?: boolean;
  isPrivate: boolean;
  customCode?: string;
  entryFee: number;
  targetPlayerCount?: number; // 3..6 (defaults to 6)
  host: {
    id: string;
    playerTag?: string;
    displayName: string;
    avatarId: string;
    dpUri?: string | null;
    badgeId: string;
    rank: RankTier;
    level?: number;
    age?: number | null;
    gender?: string | null;
    equippedCosmetics?: PublicCosmeticShowcase;
  };
}
