import { ENV_CONFIG } from '@/config';
import type { VoiceRoomService, VoiceStateListener } from '@/services/interfaces';
import type { MicPermissionState, VoiceRoomState } from '@/types';
import type { LiveKitClientDriver, LiveKitFetchFn, LiveKitTokenResponse } from './livekitTypes';

/**
 * Preserves unique LiveKit room names (4–32 chars, A-Z/0-9/_/-) matching api/livekit-token.js,
 * preventing distinct hangout/game room IDs (e.g. `room-1798249-a1`) from colliding to 6 chars.
 */
function sanitizeLiveKitRoomName(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  if (cleaned.length < 4) {
    throw new Error('Room name must be at least 4 alphanumeric characters.');
  }
  return cleaned;
}

/**
 * Production-ready LiveKit audio-only VoiceRoomService adapter.
 *
 * SECURITY INVARIANT:
 * - Never embeds or reads LIVEKIT_API_SECRET on the client.
 * - Fetches short-lived HS256 audio-only room tokens from `EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT`.
 * - Connects to `wss://spyvoice-fstrv9j1.livekit.cloud` (EU Frankfurt, Opus + Audio RED).
 * - Falls back gracefully to `fallback` (MockVoiceRoomService) when unlinked in Expo Go / Jest
 *   or when the token endpoint is unreachable/unconfigured.
 */
export class LiveKitVoiceRoomService implements VoiceRoomService {
  private readonly driver: LiveKitClientDriver | null;
  private readonly fallback: VoiceRoomService;
  private readonly tokenEndpoint: string;
  private readonly serverUrl: string;
  private readonly fetchFn: LiveKitFetchFn | null;
  private readonly getAuthToken: (() => Promise<string | null>) | null;
  private readonly strictProduction: boolean;

  private state: VoiceRoomState = {
    connectionState: 'idle',
    micPermission: 'undetermined',
    isMicEnabled: false,
    isSpeakerEnabled: true,
    speakingPlayerIds: [],
    audioLevel: 0,
    errorMessage: null,
  };
  private listeners = new Set<VoiceStateListener>();
  private usingFallback = false;

  constructor(options: {
    driver: LiveKitClientDriver | null;
    fallback: VoiceRoomService;
    tokenEndpoint?: string;
    serverUrl?: string;
    fetchFn?: LiveKitFetchFn;
    getAuthToken?: () => Promise<string | null>;
    strictProduction?: boolean;
  }) {
    this.driver = options.driver;
    this.fallback = options.fallback;
    this.tokenEndpoint = (options.tokenEndpoint ?? ENV_CONFIG.livekit.tokenEndpoint).trim();
    this.serverUrl = (options.serverUrl ?? ENV_CONFIG.livekit.url).trim();
    this.fetchFn = options.fetchFn ?? (typeof fetch === 'function' ? (fetch as LiveKitFetchFn) : null);
    this.getAuthToken = options.getAuthToken ?? null;
    this.strictProduction = Boolean(options.strictProduction);
  }

  private emit(): void {
    const snap = this.getState();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private async fetchRoomToken(roomKey: string, localPlayerId: string): Promise<LiveKitTokenResponse> {
    if (!this.tokenEndpoint || !this.fetchFn) {
      throw new Error('LiveKit token endpoint is not configured.');
    }

    const sanitizedRoom = sanitizeLiveKitRoomName(roomKey);
    const identity = localPlayerId
      .trim()
      .replace(/[^a-zA-Z0-9_.:-]/g, '')
      .slice(0, 64);
    if (identity.length < 2) {
      throw new Error('Player identity is invalid for live voice.');
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    let sentAuthHeader = false;
    if (this.getAuthToken) {
      const idToken = await this.getAuthToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
        sentAuthHeader = true;
      }
    }

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 10_000) : null;
    let res: Awaited<ReturnType<LiveKitFetchFn>>;
    try {
      res = await this.fetchFn(this.tokenEndpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          roomName: sanitizedRoom,
          identity,
          participantIdentity: identity,
          participantName: identity,
          canPublish: true,
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch (err) {
      const host = this.tokenEndpoint.replace(/^https?:\/\//i, '').split('/')[0] || this.tokenEndpoint;
      if (err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError') {
        throw new Error(`Voice token server timed out after 10s (${host}). Check your internet connection.`);
      }
      const raw = err instanceof Error ? err.message : 'Network error';
      throw new Error(`Voice token server unreachable (${host}): ${raw}`);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }

    if (!res.ok) {
      let detail = '';
      try {
        const errPayload = (await res.json()) as { error?: unknown; code?: unknown };
        const errMsg = typeof errPayload?.error === 'string' ? errPayload.error.trim() : '';
        const errCode = typeof errPayload?.code === 'string' ? errPayload.code.trim() : '';
        if (errMsg && errCode) {
          detail = ` [${errCode}]: ${errMsg}`;
        } else if (errMsg) {
          detail = `: ${errMsg}`;
        } else if (errCode) {
          detail = ` [${errCode}]`;
        }
      } catch {
        // Empty or non-JSON error body (e.g., Vercel FUNCTION_INVOCATION_FAILED)
        if (res.status >= 500) {
          detail = ': Token server crashed before returning JSON. Check Vercel deployment logs.';
        }
      }
      if (res.status === 401 && !sentAuthHeader) {
        detail += ' (No Firebase session token available — please sign out and sign in again.)';
      }
      throw new Error(`Voice token error (HTTP ${res.status})${detail}`);
    }

    const payload = (await res.json()) as Partial<LiveKitTokenResponse>;
    const token = typeof payload.token === 'string' ? payload.token.trim() : '';
    if (!token || token.split('.').length !== 3) {
      throw new Error('Token server returned an invalid JWT token payload.');
    }

    const resolvedUrl =
      typeof payload.url === 'string' && payload.url.trim()
        ? payload.url.trim()
        : typeof payload.serverUrl === 'string' && payload.serverUrl.trim()
          ? payload.serverUrl.trim()
          : this.serverUrl;

    if (!/^wss?:\/\/.+/i.test(resolvedUrl)) {
      throw new Error('Token server returned an invalid LiveKit WebSocket URL (must start with wss://).');
    }

    return {
      token,
      url: resolvedUrl,
      serverUrl: resolvedUrl,
      roomName: payload.roomName,
      identity: payload.identity,
    };
  }

  getState(): VoiceRoomState {
    if (this.usingFallback) {
      return this.fallback.getState();
    }
    return {
      ...this.state,
      speakingPlayerIds: [...this.state.speakingPlayerIds],
    };
  }

  subscribe(listener: VoiceStateListener): () => void {
    this.listeners.add(listener);
    const unsubFallback = this.fallback.subscribe((fbState) => {
      if (this.usingFallback) {
        listener(fbState);
      }
    });
    if (!this.usingFallback) {
      listener(this.getState());
    }
    return () => {
      this.listeners.delete(listener);
      unsubFallback();
    };
  }

  async requestMicrophonePermission(): Promise<MicPermissionState> {
    if (!this.driver) {
      if (this.strictProduction) {
        this.state = {
          ...this.state,
          micPermission: 'denied',
          errorMessage: 'LiveKit native driver is unavailable in this build.',
        };
        this.emit();
        return 'denied';
      }
      return this.fallback.requestMicrophonePermission();
    }
    const permission = await this.driver.requestMicrophonePermission();
    this.state = { ...this.state, micPermission: permission };
    this.emit();
    return permission;
  }

  async connect(
    roomId: string,
    localPlayerId: string,
    participantIds: string[],
  ): Promise<VoiceRoomState> {
    if (!this.driver || !this.tokenEndpoint) {
      if (this.strictProduction) {
        this.usingFallback = false;
        this.state = {
          ...this.state,
          connectionState: 'error',
          isMicEnabled: false,
          audioLevel: 0,
          errorMessage: !this.tokenEndpoint
            ? 'Live voice requires EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT to be configured.'
            : 'LiveKit native driver is unavailable in this build.',
        };
        this.emit();
        return this.getState();
      }
      this.usingFallback = true;
      return this.fallback.connect(roomId, localPlayerId, participantIds);
    }

    this.usingFallback = false;
    this.state = { ...this.state, connectionState: 'connecting', errorMessage: null };
    this.emit();

    try {
      const permission = await this.requestMicrophonePermission();
      const { token, serverUrl } = await this.fetchRoomToken(roomId, localPlayerId);

      await this.driver.connectAudioRoom({
        serverUrl,
        token,
        audioOnly: true,
        enableOpusRed: true,
        onActiveSpeakersChanged: (speakerIds) => {
          this.state = { ...this.state, speakingPlayerIds: speakerIds };
          this.emit();
        },
        onAudioLevelChanged: (level) => {
          this.state = { ...this.state, audioLevel: Math.max(0, Math.min(1, level)) };
          this.emit();
        },
        onReconnecting: () => {
          this.state = {
            ...this.state,
            connectionState: 'reconnecting',
            errorMessage: 'Reconnecting voice...',
          };
          this.emit();
        },
        onReconnected: () => {
          this.state = {
            ...this.state,
            connectionState: 'connected',
            errorMessage: null,
          };
          this.emit();
        },
        onDisconnected: () => {
          this.state = {
            ...this.state,
            connectionState: 'disconnected',
            isMicEnabled: false,
            speakingPlayerIds: [],
            audioLevel: 0,
          };
          this.emit();
        },
      });

      const micReady = permission === 'granted';
      await this.driver.setMicrophoneEnabled(micReady);
      await this.driver.setSpeakerOutputEnabled(true);

      this.state = {
        ...this.state,
        connectionState: 'connected',
        micPermission: permission,
        isMicEnabled: micReady,
        isSpeakerEnabled: true,
        audioLevel: 0,
        errorMessage: micReady ? null : 'Microphone denied — listening only.',
      };
      this.emit();
      return this.getState();
    } catch (err) {
      if (this.strictProduction) {
        const rawMsg =
          err instanceof Error ? err.message : 'Unable to connect to live voice server.';
        const friendlyMsg = /invalid token/i.test(rawMsg)
          ? 'Voice connection rejected: invalid LiveKit token. Verify LIVEKIT_API_KEY, LIVEKIT_API_SECRET, and LIVEKIT_URL match your LiveKit Cloud project in Vercel.'
          : rawMsg;
        this.usingFallback = false;
        this.state = {
          ...this.state,
          connectionState: 'error',
          isMicEnabled: false,
          audioLevel: 0,
          errorMessage: friendlyMsg,
        };
        this.emit();
        return this.getState();
      }
      // Safe fallback to offline simulation so gameplay never hard-crashes in Expo Go / bad Wi-Fi
      this.usingFallback = true;
      const fbState = await this.fallback.connect(roomId, localPlayerId, participantIds);
      return fbState;
    }
  }

  async disconnect(): Promise<void> {
    if (this.usingFallback) {
      await this.fallback.disconnect();
      return;
    }
    if (this.driver) {
      await this.driver.disconnect().catch(() => undefined);
    }
    this.state = {
      ...this.state,
      connectionState: 'idle',
      isMicEnabled: false,
      speakingPlayerIds: [],
      audioLevel: 0,
      errorMessage: null,
    };
    this.emit();
  }

  async setMicEnabled(enabled: boolean): Promise<VoiceRoomState> {
    if (!this.driver) {
      if (this.strictProduction) {
        this.state = {
          ...this.state,
          isMicEnabled: false,
          errorMessage: 'LiveKit native driver is unavailable in this build.',
        };
        this.emit();
        return this.getState();
      }
      return this.fallback.setMicEnabled(enabled);
    }
    if (this.usingFallback) {
      return this.fallback.setMicEnabled(enabled);
    }
    await this.driver.setMicrophoneEnabled(enabled);
    this.state = { ...this.state, isMicEnabled: enabled };
    this.emit();
    return this.getState();
  }

  async setSpeakerEnabled(enabled: boolean): Promise<VoiceRoomState> {
    if (!this.driver) {
      if (this.strictProduction) {
        this.state = {
          ...this.state,
          errorMessage: 'LiveKit native driver is unavailable in this build.',
        };
        this.emit();
        return this.getState();
      }
      return this.fallback.setSpeakerEnabled(enabled);
    }
    if (this.usingFallback) {
      return this.fallback.setSpeakerEnabled(enabled);
    }
    await this.driver.setSpeakerOutputEnabled(enabled);
    this.state = {
      ...this.state,
      isSpeakerEnabled: enabled,
      speakingPlayerIds: enabled ? this.state.speakingPlayerIds : [],
    };
    this.emit();
    return this.getState();
  }

  setSimulatedPermission(state: MicPermissionState): void {
    this.fallback.setSimulatedPermission(state);
  }

  setActiveRoundPhase(isDiscussionActive: boolean): void {
    this.fallback.setActiveRoundPhase(isDiscussionActive);
  }
}
