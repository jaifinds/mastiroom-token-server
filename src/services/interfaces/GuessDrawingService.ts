import type { GuessDrawingJoinProfile } from '@/domain/guessDrawing';
import type {
  DrawingStroke,
  GuessDrawingFeedbackReason,
  GuessDrawingRoomState,
  GuessDrawingRoomSummary,
  GuessDrawingWordEntry,
} from '@/types/guessDrawing';

export interface GuessDrawingService {
  listOpenRooms(): Promise<GuessDrawingRoomSummary[]>;
  matchOrCreateRoom(player: GuessDrawingJoinProfile): Promise<GuessDrawingRoomState>;
  joinRoomByCode(
    roomCode: string,
    player: GuessDrawingJoinProfile,
  ): Promise<{ ok: true; room: GuessDrawingRoomState } | { ok: false; error: string }>;
  leaveRoom(roomId: string, playerId: string): Promise<void>;
  sendHeartbeat(roomId: string, playerId: string): Promise<void>;
  fetchRoomForRejoin(roomId: string): Promise<GuessDrawingRoomState | null>;
  toggleReady(roomId: string, playerId: string): Promise<GuessDrawingRoomState>;
  toggleSpectate(roomId: string, playerId: string): Promise<GuessDrawingRoomState>;
  startMatch(roomId: string): Promise<GuessDrawingRoomState>;
  refreshWordChoices(roomId: string): Promise<GuessDrawingRoomState>;
  selectWord(
    roomId: string,
    drawerId: string,
    entry: GuessDrawingWordEntry,
  ): Promise<GuessDrawingRoomState>;
  pushStrokes(roomId: string, strokes: DrawingStroke[]): Promise<void>;
  fetchSecretWordForDrawer?(roomId: string, playerId: string): Promise<string | null>;
  submitGuess(
    roomId: string,
    playerId: string,
    text: string,
  ): Promise<{ outcome: string; room: GuessDrawingRoomState; pointsEarned: number }>;
  checkHints(roomId: string, secondsLeft: number): Promise<void>;
  finishRound(roomId: string): Promise<GuessDrawingRoomState>;
  advanceRound(roomId: string): Promise<GuessDrawingRoomState>;
  returnToLobby(roomId: string): Promise<GuessDrawingRoomState>;
  likeRoundDrawing(roomId: string, playerId: string): Promise<void>;
  sendRoundGift(
    roomId: string,
    senderId: string,
    senderName: string,
    coins: number,
  ): Promise<void>;
  submitWordFeedback(
    roomId: string,
    playerId: string,
    word: string,
    reasons: GuessDrawingFeedbackReason[],
  ): Promise<void>;
  sendReaction?(roomId: string, playerId: string, emoji: string): Promise<void>;
  subscribeRoom(
    roomId: string,
    listener: (room: GuessDrawingRoomState | null) => void,
  ): () => void;
}
