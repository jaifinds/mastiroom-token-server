import type {
  TrickstersCard,
  TrickstersGiftEvent,
  TrickstersHatId,
  TrickstersMode,
  TrickstersPreferences,
  TrickstersRoomState,
  TrickstersRoomSummary,
} from '@/types/tricksters';
import type { PublicCosmeticShowcase } from '@/domain/publicCosmetics';
import type { RankTier } from '@/types';

export interface TrickstersJoinPlayer {
  id: string;
  displayName: string;
  avatarId: string;
  dpUri?: string | null;
  rank: RankTier;
  level: number;
  gender?: string | null;
  hatId: TrickstersHatId;
  equippedCosmetics?: PublicCosmeticShowcase;
}

export interface TrickstersCafeService {
  listOpenRooms(mode?: TrickstersMode): Promise<TrickstersRoomSummary[]>;
  matchOrCreateRoom(
    mode: TrickstersMode,
    player: TrickstersJoinPlayer,
    isPrivate: boolean,
  ): Promise<TrickstersRoomState>;
  joinRoomByCode(
    roomCode: string,
    player: TrickstersJoinPlayer,
  ): Promise<{ ok: true; room: TrickstersRoomState } | { ok: false; error: string }>;
  leaveRoom(roomId: string, playerId: string): Promise<void>;
  sendHeartbeat?(roomId: string, playerId: string): Promise<void>;
  fetchRoomForRejoin?(roomId: string): Promise<TrickstersRoomState | null>;
  startRound(roomId: string, requesterId: string): Promise<TrickstersRoomState>;
  playCards(roomId: string, playerId: string, cardIds: string[]): Promise<TrickstersRoomState>;
  questionPrevious(roomId: string, playerId: string): Promise<TrickstersRoomState>;
  advanceToPenalty(roomId: string): Promise<TrickstersRoomState>;
  cutFuse(roomId: string, playerId: string, wireIndex: number): Promise<TrickstersRoomState>;
  startNextRound(roomId: string): Promise<TrickstersRoomState>;
  matchAgain(roomId: string): Promise<TrickstersRoomState>;
  sendBulletComment(
    roomId: string,
    senderId: string,
    senderName: string,
    text: string,
  ): Promise<void>;
  sendTableGift?(
    roomId: string,
    gift: Omit<TrickstersGiftEvent, 'id' | 'timestamp'>,
  ): Promise<void>;
  subscribeRoom(
    roomId: string,
    listener: (room: TrickstersRoomState | null) => void,
  ): () => void;
  getMyHand(roomId: string, playerId: string): Promise<TrickstersCard[]>;
  loadPreferences(): Promise<TrickstersPreferences>;
  savePreferences(prefs: TrickstersPreferences): Promise<void>;
}
