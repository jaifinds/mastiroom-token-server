import { RATE_LIMIT_POLICIES, rateLimiter, sanitizeChatMessage, sanitizePlainText } from '@/security';
import type {
  HangoutRoomListListener,
  HangoutRoomListener,
  HangoutVoiceRoomService,
} from '@/services/interfaces';
import type {
  CreateHangoutRoomInput,
  HangoutChatMessage,
  HangoutParticipant,
  HangoutVoiceRoom,
} from '@/types';

const DEFAULT_MAX_SEATS = 8;

function cloneRoom(room: HangoutVoiceRoom): HangoutVoiceRoom {
  return {
    ...room,
    participants: room.participants.map((p) => ({ ...p })),
    messages: room.messages.slice(-50).map((m) => ({ ...m })),
  };
}

/**
 * Offline mock HangoutVoiceRoomService (used ONLY when EXPO_PUBLIC_USE_MOCK_SERVICES=true or in Jest).
 * Seeds 3 hangout rooms so offline testing works immediately. Zero spy/word/voting UI or fields.
 */
export class MockHangoutVoiceRoomService implements HangoutVoiceRoomService {
  private rooms = new Map<string, HangoutVoiceRoom>();
  private listListeners = new Set<HangoutRoomListListener>();
  private roomListeners = new Map<string, Set<HangoutRoomListener>>();

  constructor(seedRooms = true) {
    if (seedRooms) {
      this.seedDemoRooms();
    }
  }

  private seedDemoRooms(): void {
    const now = Date.now();
    const seeds: HangoutVoiceRoom[] = [
      {
        roomId: 'hangout-chai-beats',
        title: 'Chai & Lo-Fi Beats',
        topic: 'music',
        hostId: 'h-bot-1',
        hostName: 'Ananya',
        maxSeats: DEFAULT_MAX_SEATS,
        participants: [
          {
            id: 'h-bot-1',
            playerTag: 'SPY-2041',
            displayName: 'Ananya',
            avatarId: 'av-indigo',
            dpUri: null,
            badgeId: 'bd-mic',
            rank: 'Platinum',
            level: 6,
            age: 23,
            gender: 'female',
            seatIndex: 0,
            isHost: true,
            isMuted: false,
            isSpeaking: true,
          },
          {
            id: 'h-bot-2',
            playerTag: 'SPY-3092',
            displayName: 'Kabir',
            avatarId: 'av-coral',
            dpUri: null,
            badgeId: 'bd-flame',
            rank: 'Gold',
            level: 4,
            age: 24,
            gender: 'male',
            seatIndex: 1,
            isHost: false,
            isMuted: false,
            isSpeaking: false,
          },
        ],
        messages: [
          {
            id: 'hm-1',
            senderId: 'h-bot-1',
            senderName: 'Ananya',
            text: 'Welcome in! Grab a seat and chill.',
            createdAt: now - 45_000,
          },
        ],
        createdAt: now - 120_000,
        isActive: true,
      },
      {
        roomId: 'hangout-cricket-adda',
        title: 'Match Day Cricket Adda',
        topic: 'cricket',
        hostId: 'h-bot-3',
        hostName: 'Rohan',
        maxSeats: DEFAULT_MAX_SEATS,
        participants: [
          {
            id: 'h-bot-3',
            playerTag: 'SPY-4401',
            displayName: 'Rohan',
            avatarId: 'av-amber',
            dpUri: null,
            badgeId: 'bd-crown',
            rank: 'Diamond',
            level: 8,
            age: 25,
            gender: 'male',
            seatIndex: 0,
            isHost: true,
            isMuted: false,
            isSpeaking: false,
          },
        ],
        messages: [
          {
            id: 'hm-2',
            senderId: 'h-bot-3',
            senderName: 'Rohan',
            text: 'Who is winning tonight?',
            createdAt: now - 25_000,
          },
        ],
        createdAt: now - 90_000,
        isActive: true,
      },
      {
        roomId: 'hangout-late-night',
        title: 'Late Night Gossip Lounge',
        topic: 'late_night',
        hostId: 'h-bot-4',
        hostName: 'Diya',
        maxSeats: DEFAULT_MAX_SEATS,
        participants: [
          {
            id: 'h-bot-4',
            playerTag: 'SPY-5120',
            displayName: 'Diya',
            avatarId: 'av-teal',
            dpUri: null,
            badgeId: 'bd-detective',
            rank: 'Silver',
            level: 3,
            age: 22,
            gender: 'female',
            seatIndex: 0,
            isHost: true,
            isMuted: false,
            isSpeaking: false,
          },
        ],
        messages: [],
        createdAt: now - 60_000,
        isActive: true,
      },
    ];
    for (const r of seeds) {
      this.rooms.set(r.roomId, r);
    }
  }

  private emitList(): void {
    const snap = this.getActiveList();
    for (const listener of this.listListeners) {
      listener(snap);
    }
  }

  private emitRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    const snap = room && room.isActive ? cloneRoom(room) : null;
    const set = this.roomListeners.get(roomId);
    if (!set) return;
    for (const listener of set) {
      listener(snap);
    }
  }

  private getActiveList(): HangoutVoiceRoom[] {
    return Array.from(this.rooms.values())
      .filter((r) => r.isActive)
      .sort((a, b) => b.participants.length - a.participants.length || b.createdAt - a.createdAt)
      .map(cloneRoom);
  }

  async listRooms(): Promise<HangoutVoiceRoom[]> {
    return this.getActiveList();
  }

  subscribeRooms(listener: HangoutRoomListListener): () => void {
    this.listListeners.add(listener);
    listener(this.getActiveList());
    return () => {
      this.listListeners.delete(listener);
    };
  }

  subscribeRoom(roomId: string, listener: HangoutRoomListener): () => void {
    let set = this.roomListeners.get(roomId);
    if (!set) {
      set = new Set();
      this.roomListeners.set(roomId, set);
    }
    set.add(listener);
    const current = this.rooms.get(roomId);
    listener(current && current.isActive ? cloneRoom(current) : null);
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        this.roomListeners.delete(roomId);
      }
    };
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

    const roomId = `hangout-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const maxSeats = Math.max(2, Math.min(8, input.maxSeats ?? DEFAULT_MAX_SEATS));
    const hostParticipant: HangoutParticipant = {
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
      seatIndex: 0,
      isHost: true,
      isMuted: false,
      isSpeaking: false,
    };

    const room: HangoutVoiceRoom = {
      roomId,
      title: finalTitle,
      topic: input.topic,
      hostId: input.host.id,
      hostName: input.host.displayName,
      maxSeats,
      participants: [hostParticipant],
      messages: [
        {
          id: `hm-sys-${Date.now()}`,
          senderId: input.host.id,
          senderName: 'Room',
          text: `${input.host.displayName} opened "${finalTitle}".`,
          createdAt: Date.now(),
        },
      ],
      createdAt: Date.now(),
      isActive: true,
    };

    this.rooms.set(roomId, room);
    this.emitList();
    this.emitRoom(roomId);
    return { ok: true, room: cloneRoom(room) };
  }

  async joinRoom(
    roomId: string,
    participant: CreateHangoutRoomInput['host'],
  ): Promise<{ ok: true; room: HangoutVoiceRoom } | { ok: false; error: string }> {
    const existing = this.rooms.get(roomId);
    if (!existing || !existing.isActive) {
      return { ok: false, error: 'That voice room is no longer available.' };
    }

    if (existing.participants.some((p) => p.id === participant.id)) {
      return { ok: true, room: cloneRoom(existing) };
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
          text: `${participant.displayName} joined the hangout.`,
          createdAt: Date.now(),
        },
      ],
    };

    this.rooms.set(roomId, updated);
    this.emitList();
    this.emitRoom(roomId);
    return { ok: true, room: cloneRoom(updated) };
  }

  async quickJoin(
    participant: CreateHangoutRoomInput['host'],
  ): Promise<{ ok: true; room: HangoutVoiceRoom } | { ok: false; error: string }> {
    const available = this.getActiveList().find((r) => r.participants.length < r.maxSeats);
    if (!available) {
      return { ok: false, error: 'No open hangout rooms right now — create one!' };
    }
    return this.joinRoom(available.roomId, participant);
  }

  async leaveRoom(roomId: string, participantId: string): Promise<void> {
    const existing = this.rooms.get(roomId);
    if (!existing) return;

    const remaining = existing.participants.filter((p) => p.id !== participantId);
    if (remaining.length === 0) {
      this.rooms.set(roomId, { ...existing, participants: [], isActive: false });
    } else {
      const nextHost =
        remaining.find((p) => p.isHost) ?? remaining[0];
      this.rooms.set(roomId, {
        ...existing,
        hostId: nextHost.id,
        hostName: nextHost.displayName,
        participants: remaining.map((p) => ({ ...p, isHost: p.id === nextHost.id })),
      });
    }
    this.emitList();
    this.emitRoom(roomId);
  }

  async setParticipantMuted(roomId: string, participantId: string, muted: boolean): Promise<void> {
    const existing = this.rooms.get(roomId);
    if (!existing) return;
    this.rooms.set(roomId, {
      ...existing,
      participants: existing.participants.map((p) =>
        p.id === participantId ? { ...p, isMuted: muted, isSpeaking: muted ? false : p.isSpeaking } : p,
      ),
    });
    this.emitRoom(roomId);
  }

  setSpeakingParticipants(roomId: string, speakingIds: string[]): void {
    const existing = this.rooms.get(roomId);
    if (!existing) return;
    const active = new Set(speakingIds);
    let changed = false;
    const next = existing.participants.map((p) => {
      const speaking = active.has(p.id) && !p.isMuted;
      if (speaking !== p.isSpeaking) {
        changed = true;
        return { ...p, isSpeaking: speaking };
      }
      return p;
    });
    if (!changed) return;
    this.rooms.set(roomId, { ...existing, participants: next });
    this.emitRoom(roomId);
  }

  async sendMessage(
    roomId: string,
    senderId: string,
    senderName: string,
    rawText: string,
  ): Promise<{ ok: true; message: HangoutChatMessage } | { ok: false; error: string }> {
    const existing = this.rooms.get(roomId);
    if (!existing || !existing.isActive) {
      return { ok: false, error: 'Room is closed.' };
    }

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

    this.rooms.set(roomId, {
      ...existing,
      messages: [...existing.messages.slice(-49), message],
    });
    this.emitRoom(roomId);
    return { ok: true, message };
  }
}
