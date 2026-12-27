import type { PublicCosmeticShowcase } from '@/domain/publicCosmetics';
import type { RankTier } from './auth';

export type HangoutTopic =
  | 'chill'
  | 'music'
  | 'gaming'
  | 'cricket'
  | 'late_night'
  | 'study';

export const HANGOUT_TOPICS: ReadonlyArray<{
  id: HangoutTopic;
  label: string;
  emoji: string;
}> = [
  { id: 'chill', label: 'Chill Talk', emoji: '☕' },
  { id: 'music', label: 'Music', emoji: '🎵' },
  { id: 'gaming', label: 'Gaming', emoji: '🎮' },
  { id: 'cricket', label: 'Cricket', emoji: '🏏' },
  { id: 'late_night', label: 'Late Night', emoji: '🌙' },
  { id: 'study', label: 'Study Club', emoji: '📚' },
] as const;

/**
 * Strictly public participant projection for non-game hangout voice rooms.
 * Zero exact DOB, email, phone, auth tokens, or game/spy fields.
 */
export interface HangoutParticipant {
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
  seatIndex: number; // 0..7
  isHost: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
}

export interface HangoutChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
}

export interface HangoutVoiceRoom {
  roomId: string;
  title: string;
  topic: HangoutTopic;
  hostId: string;
  hostName: string;
  maxSeats: number;
  participants: HangoutParticipant[];
  messages: HangoutChatMessage[];
  createdAt: number;
  isActive: boolean;
}

export interface CreateHangoutRoomInput {
  title: string;
  topic: HangoutTopic;
  maxSeats?: number;
  host: {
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
  };
}
