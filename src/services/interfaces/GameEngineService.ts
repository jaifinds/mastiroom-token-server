import type {
  CategoryId,
  PrivatePlayerState,
  RoomPublicState,
  RoundResults,
  WordPair,
} from '@/types';

/**
 * Authoritative game engine contract (Mock local authority now -> Firebase Cloud Functions later).
 * SECURITY INVARIANT: Secret word pairs & Spy assignments remain encapsulated inside this service.
 * Callers only ever retrieve their own PrivatePlayerState via getPrivateState(roomId, playerId).
 */
export interface GameEngineService {
  startCategoryVote(roomId: string, requesterId?: string): Promise<RoomPublicState>;
  castCategoryVote(roomId: string, playerId: string, categoryId: CategoryId): Promise<RoomPublicState>;
  finalizeCategoryVote(roomId: string): Promise<{
    room: RoomPublicState;
    winningCategory: CategoryId;
  }>;
  getPrivateState(roomId: string, playerId: string): PrivatePlayerState | null;
  beginDiscussion(roomId: string): Promise<RoomPublicState>;
  advanceSpeakerTurn(
    roomId: string,
    requesterId?: string,
    options?: { fromTimer?: boolean },
  ): Promise<RoomPublicState>;
  beginPlayerVote(roomId: string): Promise<RoomPublicState>;
  castPlayerVote(roomId: string, voterId: string, targetId: string): Promise<RoomPublicState>;
  finalizePlayerVote(roomId: string, localPlayerId: string): Promise<{
    room: RoomPublicState;
    results: RoundResults;
  }>;
  prepareNextRound(roomId: string): Promise<RoomPublicState>;
  returnToLobby(roomId: string): Promise<RoomPublicState>;
  setExtraWordPairs?(pairs: WordPair[]): void;
  clearRoomSecrets(roomId: string): void;
}
