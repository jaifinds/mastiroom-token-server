import type { MicPermissionState, VoiceRoomState } from '@/types';

export type VoiceStateListener = (state: VoiceRoomState) => void;

/**
 * Real-time voice contract (Mock now -> LiveKit RN SDK + server token endpoint later).
 */
export interface VoiceRoomService {
  getState(): VoiceRoomState;
  subscribe(listener: VoiceStateListener): () => void;
  requestMicrophonePermission(): Promise<MicPermissionState>;
  connect(roomId: string, localPlayerId: string, participantIds: string[]): Promise<VoiceRoomState>;
  disconnect(): Promise<void>;
  setMicEnabled(enabled: boolean): Promise<VoiceRoomState>;
  setSpeakerEnabled(enabled: boolean): Promise<VoiceRoomState>;
  setSimulatedPermission(state: MicPermissionState): void;
  setActiveRoundPhase(isDiscussionActive: boolean): void;
}
