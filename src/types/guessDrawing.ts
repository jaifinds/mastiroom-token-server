import type { PublicCosmeticShowcase } from '@/domain/publicCosmetics';
import type { RankTier } from './auth';

export type GuessDrawingPhase =
  | 'lobby'
  | 'choosing_word'
  | 'drawing'
  | 'round_end'
  | 'game_over';

export type DrawingToolKind = 'pen' | 'marker' | 'brush' | 'highlighter' | 'eraser';

export type DrawingThicknessKind = 'thin' | 'medium' | 'thick' | 'bold';

export interface StrokePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface DrawingStroke {
  id: string;
  tool: DrawingToolKind;
  color: string;
  width: number;
  opacity: number;
  points: StrokePoint[];
}

export interface GuessDrawingWordEntry {
  word: string;
  category: string;
  hint1: string;
  hint2: string;
}

export interface GuessDrawingPlayerState {
  id: string;
  displayName: string;
  avatarId: string;
  dpUri?: string | null;
  rank: RankTier;
  level: number;
  equippedCosmetics?: PublicCosmeticShowcase;
  seatNumber: number;
  isOwner: boolean;
  isReady: boolean;
  isSpectating: boolean;
  score: number;
  roundPoints: number;
  guessedCorrectly: boolean;
  lastWrongGuess?: string | null;
  lastSeenAt?: number;
}

export interface GuessDrawingChatMessage {
  id: string;
  kind: 'system' | 'guess' | 'correct' | 'hint';
  senderId?: string;
  senderName?: string;
  text: string;
  timestamp: number;
}

export type GuessDrawingFeedbackReason =
  | 'Wrong Classification'
  | 'Wrong Hints'
  | 'Do not Understand This Word'
  | 'Too Complicated to Draw'
  | 'Multiple Meanings for a Word';

export interface GuessDrawingGiftEvent {
  id: string;
  senderId: string;
  senderName: string;
  coins: number;
  timestamp: number;
}

export interface GuessDrawingRoundSummary {
  word: string;
  category: string;
  drawerId: string;
  drawerName: string;
  guessedCount: number;
  totalGuessers: number;
  likesCount: number;
  likedByPlayerIds: string[];
  strokes: DrawingStroke[];
  gifts: GuessDrawingGiftEvent[];
}

export interface GuessDrawingRoomState {
  roomId: string;
  roomCode: string;
  ownerPlayerId: string;
  phase: GuessDrawingPhase;
  phaseDeadlineMs: number | null;
  roundNumber: number;
  turnOrderIds: string[];
  currentDrawerIndex: number;
  currentDrawerId: string | null;
  wordLengthHint: string | null;
  categoryHint: string | null;
  revealedHintsCount: number;
  wordChoices: GuessDrawingWordEntry[];
  revealedWord: string | null;
  strokes: DrawingStroke[];
  players: GuessDrawingPlayerState[];
  messages: GuessDrawingChatMessage[];
  roundSummary: GuessDrawingRoundSummary | null;
  minPlayers: number;
  maxPlayers: number;
  updatedAt: number;
}

export interface GuessDrawingRoomSummary {
  roomId: string;
  roomCode: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: GuessDrawingPhase;
}

export interface GuessDrawingRankingRow {
  place: number;
  playerId: string;
  displayName: string;
  avatarId: string;
  dpUri?: string | null;
  score: number;
  xpEarned: number;
}
