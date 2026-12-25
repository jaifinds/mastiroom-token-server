import type { VoiceRoomService, VoiceStateListener } from '@/services/interfaces';
import type { MicPermissionState, VoiceRoomState } from '@/types';

/**
 * Offline Mock VoiceRoomService simulating Android RECORD_AUDIO permission states,
 * independent Mic / Speaker toggles, and realistic speaking-ring activity.
 * Replace with LiveKit React Native SDK (`@livekit/react-native`) in production.
 */
export class MockVoiceRoomService implements VoiceRoomService {
  private state: VoiceRoomState = {
    connectionState: 'disconnected',
    micPermission: 'undetermined',
    isMicEnabled: false,
    isSpeakerEnabled: true,
    speakingPlayerIds: [],
    errorMessage: null,
  };

  private listeners = new Set<VoiceStateListener>();
  private speakerTimer: ReturnType<typeof setInterval> | null = null;
  private participantIds: string[] = [];
  private localPlayerId: string | null = null;
  private isDiscussionActive = false;

  private emit(): void {
    const snapshot: VoiceRoomState = {
      ...this.state,
      speakingPlayerIds: [...this.state.speakingPlayerIds],
    };
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private clearTimer(): void {
    if (this.speakerTimer) {
      clearInterval(this.speakerTimer);
      this.speakerTimer = null;
    }
  }

  private startSpeakerSimulation(): void {
    this.clearTimer();
    this.speakerTimer = setInterval(() => {
      if (this.state.connectionState !== 'connected' || !this.state.isSpeakerEnabled) {
        if (this.state.speakingPlayerIds.length > 0) {
          this.state = { ...this.state, speakingPlayerIds: [] };
          this.emit();
        }
        return;
      }

      const nextSpeakers: string[] = [];
      const botIds = this.participantIds.filter((id) => id !== this.localPlayerId);
      if (botIds.length > 0) {
        // More active speaking during discussion; lighter chatter in lobby
        const activeChance = this.isDiscussionActive ? 0.85 : 0.35;
        if (Math.random() < activeChance) {
          const picked = botIds[Math.floor(Math.random() * botIds.length)];
          nextSpeakers.push(picked);
        }
      }

      // Gently pulse local mic indicator when mic is enabled during discussion
      if (this.localPlayerId && this.state.isMicEnabled && this.isDiscussionActive && Math.random() < 0.28) {
        nextSpeakers.push(this.localPlayerId);
      }

      this.state = { ...this.state, speakingPlayerIds: nextSpeakers };
      this.emit();
    }, 1500);
  }

  getState(): VoiceRoomState {
    return {
      ...this.state,
      speakingPlayerIds: [...this.state.speakingPlayerIds],
    };
  }

  subscribe(listener: VoiceStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  async requestMicrophonePermission(): Promise<MicPermissionState> {
    if (this.state.micPermission === 'blocked') {
      this.state = {
        ...this.state,
        isMicEnabled: false,
        errorMessage: 'Microphone permission is blocked. Enable it in Android App Settings.',
      };
      this.emit();
      return 'blocked';
    }
    if (this.state.micPermission === 'denied') {
      // Allow re-request simulation to grant unless explicitly blocked
      this.state = {
        ...this.state,
        micPermission: 'granted',
        errorMessage: null,
      };
      this.emit();
      return 'granted';
    }

    this.state = {
      ...this.state,
      micPermission: 'granted',
      errorMessage: null,
    };
    this.emit();
    return 'granted';
  }

  async connect(
    _roomId: string,
    localPlayerId: string,
    participantIds: string[],
  ): Promise<VoiceRoomState> {
    this.localPlayerId = localPlayerId;
    this.participantIds = [...participantIds];

    this.state = {
      ...this.state,
      connectionState: 'connecting',
      errorMessage: null,
    };
    this.emit();

    const permission = await this.requestMicrophonePermission();

    this.state = {
      ...this.state,
      connectionState: 'connected',
      micPermission: permission,
      // Default Mic ON after permission check succeeds; OFF if denied/blocked
      isMicEnabled: permission === 'granted',
      // Voice (others' audio) is ON by default, independent of Mic
      isSpeakerEnabled: true,
      errorMessage:
        permission === 'granted'
          ? null
          : 'Microphone unavailable. You can still listen and vote.',
    };
    this.emit();
    this.startSpeakerSimulation();
    return this.getState();
  }

  async disconnect(): Promise<void> {
    this.clearTimer();
    this.participantIds = [];
    this.localPlayerId = null;
    this.isDiscussionActive = false;
    this.state = {
      ...this.state,
      connectionState: 'disconnected',
      isMicEnabled: false,
      speakingPlayerIds: [],
      errorMessage: null,
    };
    this.emit();
  }

  async setMicEnabled(enabled: boolean): Promise<VoiceRoomState> {
    if (enabled && this.state.micPermission !== 'granted') {
      const permission = await this.requestMicrophonePermission();
      if (permission !== 'granted') {
        this.state = {
          ...this.state,
          isMicEnabled: false,
          errorMessage:
            permission === 'blocked'
              ? 'Microphone permission blocked in system settings.'
              : 'Microphone permission denied. Tap Retry to allow voice chat.',
        };
        this.emit();
        return this.getState();
      }
    }

    this.state = {
      ...this.state,
      isMicEnabled: enabled,
      errorMessage: null,
      speakingPlayerIds: enabled
        ? this.state.speakingPlayerIds
        : this.state.speakingPlayerIds.filter((id) => id !== this.localPlayerId),
    };
    this.emit();
    return this.getState();
  }

  async setSpeakerEnabled(enabled: boolean): Promise<VoiceRoomState> {
    this.state = {
      ...this.state,
      isSpeakerEnabled: enabled,
      speakingPlayerIds: enabled ? this.state.speakingPlayerIds : [],
    };
    this.emit();
    return this.getState();
  }

  setSimulatedPermission(state: MicPermissionState): void {
    this.state = {
      ...this.state,
      micPermission: state,
      isMicEnabled: state === 'granted' ? this.state.isMicEnabled : false,
      errorMessage:
        state === 'granted'
          ? null
          : state === 'blocked'
            ? 'Microphone permission is blocked. Enable it in Android App Settings.'
            : 'Microphone permission denied. Others can not hear you.',
    };
    this.emit();
  }

  setActiveRoundPhase(isDiscussionActive: boolean): void {
    this.isDiscussionActive = isDiscussionActive;
  }
}
