import type {
  CreateHangoutRoomInput,
  HangoutChatMessage,
  HangoutVoiceRoom,
} from '@/types';

export type HangoutRoomListListener = (rooms: HangoutVoiceRoom[]) => void;
export type HangoutRoomListener = (room: HangoutVoiceRoom | null) => void;

/**
 * Contract for non-game live voice hangout rooms (LiveKit audio seats + chat).
 * Zero spy/word/voting game state.
 */
export interface HangoutVoiceRoomService {
  listRooms(): Promise<HangoutVoiceRoom[]>;
  subscribeRooms(listener: HangoutRoomListListener): () => void;
  subscribeRoom(roomId: string, listener: HangoutRoomListener): () => void;
  createRoom(input: CreateHangoutRoomInput): Promise<{ ok: true; room: HangoutVoiceRoom } | { ok: false; error: string }>;
  joinRoom(
    roomId: string,
    participant: CreateHangoutRoomInput['host'],
  ): Promise<{ ok: true; room: HangoutVoiceRoom } | { ok: false; error: string }>;
  quickJoin(
    participant: CreateHangoutRoomInput['host'],
  ): Promise<{ ok: true; room: HangoutVoiceRoom } | { ok: false; error: string }>;
  leaveRoom(roomId: string, participantId: string): Promise<void>;
  setParticipantMuted(roomId: string, participantId: string, muted: boolean): Promise<void>;
  setSpeakingParticipants(roomId: string, speakingIds: string[]): void;
  sendMessage(
    roomId: string,
    senderId: string,
    senderName: string,
    rawText: string,
  ): Promise<{ ok: true; message: HangoutChatMessage } | { ok: false; error: string }>;
}
