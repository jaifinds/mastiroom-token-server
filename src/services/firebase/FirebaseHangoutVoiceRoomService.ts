import {
  RATE_LIMIT_POLICIES,
  rateLimiter,
  sanitizeChatMessage,
  sanitizePlainText,
  stripDangerousKeys,
} from '@/security';
import type {
  HangoutRoomListListener,
  HangoutRoomListener,
  HangoutVoiceRoomService,
} from '@/services/interfaces';
import { reportAppError } from '@/services/telemetry/errorReporter';
import type {
  CreateHangoutRoomInput,
  HangoutChatMessage,
  HangoutParticipant,
  HangoutTopic,
  HangoutVoiceRoom,
} from '@/types';
import type { FirestoreDriver } from './firebaseTypes';

const DEFAULT_MAX_SEATS = 8;

function toHangoutRoom(docId: string, data: Record<string, unknown>): HangoutVoiceRoom {
  return {
    roomId: typeof data.roomId === 'string' ? data.roomId : docId,
    title: typeof data.title === 'string' ? data.title : 'Voice Hangout',
    topic: (typeof data.topic === 'string' ? data.topic : 'chill') as HangoutTopic,
    hostId: typeof data.hostId === 'string' ? data.hostId : '',
    hostName: typeof data.hostName === 'string' ? data.hostName : 'Host',
    maxSeats: typeof data.maxSeats === 'number' ? data.maxSeats : DEFAULT_MAX_SEATS,
    participants: Array.isArray(data.participants)
      ? (data.participants as HangoutParticipant[])
      : [],
    messages: Array.isArray(data.messages) ? (data.messages as HangoutChatMessage[]) : [],
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
    isActive: data.isActive !== false,
  };
}

/**
 * Real Cloud Firestore HangoutVoiceRoomService (zero seeded dummy rooms!).
 * Syncs live non-game hangout rooms to `hangout_rooms/{roomId}` and chat messages
 * to `hangout_rooms/{roomId}/messages/{msgId}`.
 */
export class FirebaseHangoutVoiceRoomService implements HangoutVoiceRoomService {
  private readonly firestore: FirestoreDriver;
  private localCache = new Map<string, HangoutVoiceRoom>();
  private listListeners = new Set<HangoutRoomListListener>();

  constructor(firestore: FirestoreDriver) {
    this.firestore = firestore;
  }

  private async fetchActiveRooms(): Promise<HangoutVoiceRoom[]> {
    const docs = await this.firestore.queryCollection<Record<string, unknown>>('hangout_rooms', [
      { field: 'isActive', op: '==', value: true },
    ]);
    const rooms = docs
      .map((d) => toHangoutRoom(d.id, d.data))
      .filter((r) => r.isActive)
      .sort((a, b) => b.participants.length - a.participants.length || b.createdAt - a.createdAt);
    this.localCache.clear();
    for (const room of rooms) {
      this.localCache.set(room.roomId, room);
    }
    return rooms;
  }

  private emitList(): void {
    const rooms = Array.from(this.localCache.values())
      .filter((r) => r.isActive)
      .sort((a, b) => b.participants.length - a.participants.length || b.createdAt - a.createdAt);
    for (const listener of this.listListeners) {
      listener(rooms);
    }
  }

  async listRooms(): Promise<HangoutVoiceRoom[]> {
    return this.fetchActiveRooms();
  }

  subscribeRooms(listener: HangoutRoomListListener): () => void {
    this.listListeners.add(listener);
    void this.fetchActiveRooms()
      .then((rooms) => listener(rooms))
      .catch((err) => {
        reportAppError('hangout.subscribeRooms', err);
        listener([]);
      });

    const timer = setInterval(() => {
      void this.fetchActiveRooms()
        .then((rooms) => listener(rooms))
        .catch(() => undefined);
    }, 15_000);

    return () => {
      clearInterval(timer);
      this.listListeners.delete(listener);
    };
  }

  subscribeRoom(roomId: string, listener: HangoutRoomListener): () => void {
    return this.firestore.onDocSnapshot<Record<string, unknown>>(
      `hangout_rooms/${roomId}`,
      (data) => {
        if (!data || data.isActive === false) {
          this.localCache.delete(roomId);
          listener(null);
          return;
        }
        const room = toHangoutRoom(roomId, data);
        this.localCache.set(roomId, room);
        listener(room);
      },
    );
  }

  async createRoom(
    input: CreateHangoutRoomInput,
  ): Promise<{ ok: true; room: HangoutVoiceRoom } | { ok: false; error: string }> {
    const rl = rateLimiter.check(`hangout_create:${input.host.id}`, RATE_LIMIT_POLICIES.roomCreate);
    if (!rl.allowed) {
      return { ok: false, error: `Please wait ${Math.ceil(rl.retryAfterMs / 1000)}s before creating another room.` };
    }

    const cleanTitle = sanitizePlainText(input.title, 40);
    if (cleanTitle.length < 2) {
      return { ok: false, error: 'Room title must be 2–40 characters.' };
    }
    const safeCheck = sanitizeChatMessage(cleanTitle);
    if (!safeCheck.ok) {
      return { ok: false, error: safeCheck.reason ?? 'Room title contains disallowed text.' };
    }
    const finalTitle = safeCheck.value.slice(0, 40);

    const roomId = `hr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const maxSeats = Math.max(2, Math.min(8, input.maxSeats ?? DEFAULT_MAX_SEATS));
    const room: HangoutVoiceRoom = {
      roomId,
      title: finalTitle,
      topic: input.topic,
      hostId: input.host.id,
      hostName: input.host.displayName,
      maxSeats,
      participants: [
        {
          id: input.host.id,
          playerTag: input.host.playerTag,
          displayName: input.host.displayName,
          avatarId: input.host.avatarId,
          dpUri: input.host.dpUri ?? null,
          badgeId: input.host.badgeId,
          rank: input.host.rank,
          level: input.host.level,
          age: input.host.age ?? null,
          gender: input.host.gender ?? null,
          ...(input.host.equippedCosmetics ? { equippedCosmetics: input.host.equippedCosmetics } : {}),
          seatIndex: 0,
          isHost: true,
          isMuted: false,
          isSpeaking: false,
        },
      ],
      messages: [
        {
          id: `hm-sys-${Date.now()}`,
          senderId: input.host.id,
          senderName: 'Room',
          text: `${input.host.displayName} created "${finalTitle}".`,
          createdAt: Date.now(),
        },
      ],
      createdAt: Date.now(),
      isActive: true,
    };

    await this.firestore.setDoc(
      `hangout_rooms/${roomId}`,
      stripDangerousKeys(room as unknown as Record<string, unknown>),
      false,
    );
    this.localCache.set(roomId, room);
    this.emitList();
    return { ok: true, room };
  }

  async joinRoom(
    roomId: string,
    participant: CreateHangoutRoomInput['host'],
  ): Promise<{ ok: true; room: HangoutVoiceRoom } | { ok: false; error: string }> {
    const raw = await this.firestore.getDoc<Record<string, unknown>>(`hangout_rooms/${roomId}`);
    if (!raw || raw.isActive === false) {
      return { ok: false, error: 'That voice room is no longer available.' };
    }
    const existing = toHangoutRoom(roomId, raw);

    if (existing.participants.some((p) => p.id === participant.id)) {
      return { ok: true, room: existing };
    }
    if (existing.participants.length >= existing.maxSeats) {
      return { ok: false, error: 'This voice room is full.' };
    }

    const usedSeats = new Set(existing.participants.map((p) => p.seatIndex));
    let nextSeat = 0;
    while (usedSeats.has(nextSeat) && nextSeat < existing.maxSeats) {
      nextSeat += 1;
    }

    const joined: HangoutParticipant = {
      id: participant.id,
      playerTag: participant.playerTag,
      displayName: participant.displayName,
      avatarId: participant.avatarId,
      dpUri: participant.dpUri ?? null,
      badgeId: participant.badgeId,
      rank: participant.rank,
      level: participant.level,
      age: participant.age ?? null,
      gender: participant.gender ?? null,
      ...(participant.equippedCosmetics
        ? { equippedCosmetics: participant.equippedCosmetics }
        : {}),
      seatIndex: nextSeat,
      isHost: false,
      isMuted: false,
      isSpeaking: false,
    };

    const updated: HangoutVoiceRoom = {
      ...existing,
      participants: [...existing.participants, joined],
      messages: [
        ...existing.messages.slice(-49),
        {
          id: `hm-join-${Date.now()}-${participant.id}`,
          senderId: participant.id,
          senderName: 'Room',
          text: `${participant.displayName} joined.`,
          createdAt: Date.now(),
        },
      ],
    };

    await this.firestore.setDoc(
      `hangout_rooms/${roomId}`,
      stripDangerousKeys(updated as unknown as Record<string, unknown>),
      true,
    );
    this.localCache.set(roomId, updated);
    this.emitList();
    return { ok: true, room: updated };
  }

  async quickJoin(
    participant: CreateHangoutRoomInput['host'],
  ): Promise<{ ok: true; room: HangoutVoiceRoom } | { ok: false; error: string }> {
    const rooms = await this.fetchActiveRooms();
    const open = rooms.find((r) => r.participants.length < r.maxSeats);
    if (!open) {
      return { ok: false, error: 'No open hangout rooms right now — create one!' };
    }
    return this.joinRoom(open.roomId, participant);
  }

  async leaveRoom(roomId: string, participantId: string): Promise<void> {
    const raw = await this.firestore.getDoc<Record<string, unknown>>(`hangout_rooms/${roomId}`);
    if (!raw) return;
    const existing = toHangoutRoom(roomId, raw);
    const remaining = existing.participants.filter((p) => p.id !== participantId);

    if (remaining.length === 0) {
      await this.firestore.setDoc(`hangout_rooms/${roomId}`, { participants: [], isActive: false }, true);
      this.localCache.delete(roomId);
    } else {
      const nextHost = remaining.find((p) => p.isHost) ?? remaining[0];
      const next = {
        ...existing,
        hostId: nextHost.id,
        hostName: nextHost.displayName,
        participants: remaining.map((p) => ({ ...p, isHost: p.id === nextHost.id })),
      };
      await this.firestore.setDoc(
        `hangout_rooms/${roomId}`,
        stripDangerousKeys(next as unknown as Record<string, unknown>),
        true,
      );
      this.localCache.set(roomId, next);
    }
    this.emitList();
  }

  async setParticipantMuted(roomId: string, participantId: string, muted: boolean): Promise<void> {
    const cached = this.localCache.get(roomId);
    if (!cached) return;
    const participants = cached.participants.map((p) =>
      p.id === participantId ? { ...p, isMuted: muted, isSpeaking: muted ? false : p.isSpeaking } : p,
    );
    await this.firestore.setDoc(`hangout_rooms/${roomId}`, { participants }, true);
    this.localCache.set(roomId, { ...cached, participants });
    this.emitList();
  }

  setSpeakingParticipants(roomId: string, speakingIds: string[]): void {
    const cached = this.localCache.get(roomId);
    if (!cached) return;
    const active = new Set(speakingIds);
    const updated: HangoutVoiceRoom = {
      ...cached,
      participants: cached.participants.map((p) => ({
        ...p,
        isSpeaking: active.has(p.id) && !p.isMuted,
      })),
    };
    this.localCache.set(roomId, updated);
    this.emitList();
  }

  async sendMessage(
    roomId: string,
    senderId: string,
    senderName: string,
    rawText: string,
  ): Promise<{ ok: true; message: HangoutChatMessage } | { ok: false; error: string }> {
    const rl = rateLimiter.check(`hangout_chat:${senderId}`, RATE_LIMIT_POLICIES.chat);
    if (!rl.allowed) {
      return { ok: false, error: `Wait ${(rl.retryAfterMs / 1000).toFixed(1)}s before sending again.` };
    }

    const clean = sanitizeChatMessage(rawText);
    if (!clean.ok) {
      return { ok: false, error: clean.reason ?? 'Message blocked.' };
    }

    const message: HangoutChatMessage = {
      id: `hm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId,
      senderName,
      text: clean.value,
      createdAt: Date.now(),
    };

    const cached = this.localCache.get(roomId);
    const nextMessages = [...(cached?.messages ?? []).slice(-49), message];
    await Promise.all([
      this.firestore.setDoc(`hangout_rooms/${roomId}/messages/${message.id}`, {
        senderId,
        text: clean.value,
        createdAt: message.createdAt,
      }),
      this.firestore.setDoc(`hangout_rooms/${roomId}`, { messages: nextMessages }, true),
    ]);
    return { ok: true, message };
  }
}
