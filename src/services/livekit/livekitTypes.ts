import type { MicPermissionState } from '@/types';

/**
 * Minimal typed driver contract for `@livekit/react-native` audio-only voice rooms.
 * Configured for Opus + Audio RED in production EAS builds.
 */
export interface LiveKitTokenResponse {
  token: string;
  url?: string;
  serverUrl: string;
  roomName?: string;
  identity?: string;
}

export interface LiveKitClientDriver {
  requestMicrophonePermission(): Promise<MicPermissionState>;
  connectAudioRoom(options: {
    serverUrl: string;
    token: string;
    audioOnly: true;
    enableOpusRed: true;
    onActiveSpeakersChanged: (speakerIds: string[]) => void;
    onAudioLevelChanged?: (level: number) => void;
    onReconnecting?: () => void;
    onReconnected?: () => void;
    onDisconnected: () => void;
  }): Promise<void>;
  setMicrophoneEnabled(enabled: boolean): Promise<void>;
  setSpeakerOutputEnabled(enabled: boolean): Promise<void>;
  disconnect(): Promise<void>;
}

export type LiveKitFetchFn = (
  url: string,
  init: {
    method: 'POST';
    headers: Record<string, string>;
    body: string;
  },
) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;
