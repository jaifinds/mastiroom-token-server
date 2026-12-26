export type MicPermissionState = 'undetermined' | 'granted' | 'denied' | 'blocked';

export type VoiceConnectionState =
  | 'idle'
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface VoiceRoomState {
  connectionState: VoiceConnectionState;
  micPermission: MicPermissionState;
  isMicEnabled: boolean;
  isSpeakerEnabled: boolean;
  speakingPlayerIds: string[];
  audioLevel?: number; // 0..1 normalized real-time speaking level
  errorMessage: string | null;
}
