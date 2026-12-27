import {
  GAME_ROOM_CONFIG,
  HIGH_RANKS,
  MOCK_BOTS,
  createEmptyCategoryVoteCounts,
} from '@/constants';
import type { GameRoomService, HonorListener, RoomStateListener } from '@/services/interfaces';
import type {
  ActiveRoomSummary,
  CreateRoomInput,
  EventLogEntry,
  GamePhase,
  HonorAnnouncement,
  RoomPlayer,
  RoomPublicState,
} from '@/types';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

function makeLog(
  kind: EventLogEntry['kind'],
  message: string,
  senderId?: string,
): EventLogEntry {
  return {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    kind,
    message,
    ...(senderId ? { senderId } : {}),
  };
}

/**
 * Local in-memory implementation of GameRoomService.
 * SECURITY INVARIANT: Strictly holds public projection only (no secret words, no spy IDs).
 * Supports 3–6 player rooms and seeds discoverable mock public rooms for Join Room.
 */
export class MockGameRoomService implements GameRoomService {
  private rooms = new Map<string, RoomPublicState>();
  private roomCodeIndex = new Map<string, string>();
  private listeners = new Map<string, Set<RoomStateListener>>();
  private honorListeners = new Map<string, Set<HonorListener>>();
  private honorTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private readonly fillWithBots: boolean;

  constructor(seedRooms = true, fillWithBots = true) {
    this.fillWithBots = fillWithBots;
    if (seedRooms) {
      this.seedMockPublicRooms();
    }
  }

  private seedMockPublicRooms(): void {
    const seeds: Array<{ code: string; hostIdx: number; mode: 'quick' | 'custom'; botCount: number }> = [
      { code: 'CHAI24', hostIdx: 0, mode: 'quick', botCount: 4 },
      { code: 'VOICE9', hostIdx: 1, mode: 'custom', botCount: 3 },
    ];

    for (const seed of seeds) {
      const roomId = `room-seed-${seed.code}`;
      const selectedBots = MOCK_BOTS.slice(0, seed.botCount);
      const players: RoomPlayer[] = selectedBots.map((bot, idx) => ({
        id: bot.id,
        playerTag: bot.playerTag,
        displayName: bot.displayName,
        avatarId: bot.avatarId,
        dpUri: null,
        badgeId: bot.badgeId,
        rank: bot.rank,
        level: bot.level,
        seatIndex: idx,
        isHost: idx === 0,
        isReady: true,
        isSpeaking: false,
        isMuted: false,
        isConnected: true,
        hasVotedCategory: false,
        hasVotedPlayer: false,
        isBot: true,
      }));

      const state: RoomPublicState = {
        roomId,
        roomCode: seed.code,
        mode: seed.mode,
        isPrivate: false,
        ownerPlayerId: players[0].id,
        entryFee: 0,
        prizePool: 0,
        phase: 'LOBBY',
        roundNumber: 1,
        players,
        minPlayers: GAME_ROOM_CONFIG.minPlayers,
        maxPlayers: GAME_ROOM_CONFIG.maxPlayers,
        activeCategory: null,
        categoryVoteCounts: createEmptyCategoryVoteCounts(),
        phaseDeadlineMs: null,
        turnState: null,
        eventLog: [
          makeLog('system', `Active room ${seed.code} waiting for players.`),
        ],
        results: null,
      };
      this.rooms.set(roomId, state);
      this.roomCodeIndex.set(seed.code, roomId);
    }
  }

  private emit(roomId: string): void {
    const state = this.rooms.get(roomId);
    if (!state) return;
    const snapshot = this.cloneState(state);
    const set = this.listeners.get(roomId);
    if (!set) return;
    for (const listener of set) {
      listener(snapshot);
    }
  }

  private emitHonor(roomId: string, announcement: HonorAnnouncement): void {
    const set = this.honorListeners.get(roomId);
    if (!set) return;
    for (const listener of set) {
      listener(announcement);
    }
  }

  private cloneState(state: RoomPublicState): RoomPublicState {
    return {
      ...state,
      players: state.players.map((p) => ({ ...p })),
      categoryVoteCounts: { ...state.categoryVoteCounts },
      turnState: state.turnState
        ? {
            ...state.turnState,
            turnOrderPlayerIds: [...state.turnState.turnOrderPlayerIds],
            completedTurnPlayerIds: [...state.turnState.completedTurnPlayerIds],
          }
        : null,
      eventLog: state.eventLog.slice(-40).map((e) => ({ ...e })),
      results: state.results
        ? {
            ...state.results,
            votes: state.results.votes.map((v) => ({ ...v })),
            playerReveals: state.results.playerReveals.map((r) => ({ ...r })),
          }
        : null,
    };
  }

  async createRoom(input: CreateRoomInput): Promise<RoomPublicState> {
    const sanitizedCode = input.customCode
      ?.toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    const roomCode = sanitizedCode && sanitizedCode.length >= 4 ? sanitizedCode : generateRoomCode(6);
    const roomId = `room-${roomCode}-${Date.now().toString(36)}`;

    const requestedCount = input.targetPlayerCount ?? GAME_ROOM_CONFIG.maxPlayers;
    const clampedTotal = Math.max(
      GAME_ROOM_CONFIG.minPlayers,
      Math.min(GAME_ROOM_CONFIG.maxPlayers, requestedCount),
    );
    const botCount = clampedTotal - 1;

    const hostPlayer: RoomPlayer = {
      id: input.host.id,
      playerTag: input.host.playerTag,
      displayName: input.host.displayName,
      avatarId: input.host.avatarId,
      dpUri: input.host.dpUri ?? null,
      badgeId: input.host.badgeId,
      rank: input.host.rank,
      level: input.host.level ?? 1,
      // PUBLIC: computed age & gender only (never exact DOB, email, phone, or tokens)
      age: input.host.age ?? null,
      gender: input.host.gender ?? null,
      ...(input.host.equippedCosmetics ? { equippedCosmetics: input.host.equippedCosmetics } : {}),
      seatIndex: 0,
      isHost: true,
      isReady: false,
      isSpeaking: false,
      isMuted: false,
      isConnected: true,
      hasVotedCategory: false,
      hasVotedPlayer: false,
      isBot: false,
    };

    const botPlayers: RoomPlayer[] = this.fillWithBots
      ? MOCK_BOTS.slice(0, botCount).map((bot, idx) => ({
          id: bot.id,
          playerTag: bot.playerTag,
          displayName: bot.displayName,
          avatarId: bot.avatarId,
          dpUri: null,
          badgeId: bot.badgeId,
          rank: bot.rank,
          level: bot.level,
          seatIndex: idx + 1,
          isHost: false,
          isReady: true,
          isSpeaking: false,
          isMuted: false,
          isConnected: true,
          hasVotedCategory: false,
          hasVotedPlayer: false,
          isBot: true,
        }))
      : [];

    const players = [hostPlayer, ...botPlayers];

    const state: RoomPublicState = {
      roomId,
      roomCode,
      mode: input.mode,
      isWordlessSpy: Boolean(input.isWordlessSpy),
      isPrivate: input.isPrivate,
      ownerPlayerId: hostPlayer.id,
      entryFee: input.entryFee,
      prizePool: input.entryFee * (this.fillWithBots ? clampedTotal : players.length),
      phase: 'LOBBY',
      roundNumber: 1,
      players,
      minPlayers: GAME_ROOM_CONFIG.minPlayers,
      maxPlayers: GAME_ROOM_CONFIG.maxPlayers,
      activeCategory: null,
      categoryVoteCounts: createEmptyCategoryVoteCounts(),
      phaseDeadlineMs: null,
      turnState: null,
      eventLog: [
        makeLog(
          'system',
          `Room ${roomCode} created (${input.isWordlessSpy ? 'WORDLESS SPY' : input.mode.toUpperCase()} • ${players.length}/6 players).`,
        ),
        makeLog('join', `${hostPlayer.displayName} joined (seat 1).`),
        makeLog(
          'join',
          this.fillWithBots
            ? `${botPlayers.length} players ready. Tap Ready to start with 3–6 players!`
            : `Share code ${roomCode} — waiting for at least 3 players to join and tap Ready.`,
        ),
      ],
      results: null,
    };

    this.rooms.set(roomId, state);
    this.roomCodeIndex.set(roomCode, roomId);

    const honorPlayer = botPlayers.find((p) => HIGH_RANKS.has(p.rank));
    if (honorPlayer) {
      const existingTimer = this.honorTimers.get(roomId);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        this.honorTimers.delete(roomId);
        if (!this.rooms.has(roomId)) return;
        const announcement: HonorAnnouncement = {
          id: `honor-${Date.now()}`,
          playerName: honorPlayer.displayName,
          rank: honorPlayer.rank,
          timestamp: Date.now(),
        };
        this.appendLog(roomId, 'honor', `${honorPlayer.rank} player ${honorPlayer.displayName} entered the room.`);
        this.emitHonor(roomId, announcement);
      }, 450);
      timer.unref?.();
      this.honorTimers.set(roomId, timer);
    }

    return this.cloneState(state);
  }

  listActiveRooms(): ActiveRoomSummary[] {
    const summaries: ActiveRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (!room.isPrivate && room.phase === 'LOBBY') {
        const host = room.players.find((p) => p.id === room.ownerPlayerId) ?? room.players[0];
        summaries.push({
          roomId: room.roomId,
          roomCode: room.roomCode,
          hostName: host?.displayName ?? 'Host',
          mode: room.mode,
          isWordlessSpy: Boolean(room.isWordlessSpy),
          entryFee: room.entryFee,
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
          phase: room.phase,
        });
      }
    }
    return summaries;
  }

  async joinRoomByCode(
    roomCode: string,
    player: CreateRoomInput['host'],
  ): Promise<{ ok: true; state: RoomPublicState } | { ok: false; error: string }> {
    const normalized = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (normalized.length < 4 || normalized.length > 6) {
      return { ok: false, error: 'Enter a valid 4–6 character room code.' };
    }

    const existingId = this.roomCodeIndex.get(normalized);
    if (existingId) {
      const existing = this.rooms.get(existingId);
      if (existing) {
        const alreadySeated = existing.players.some((p) => p.id === player.id);
        if (!alreadySeated) {
          if (existing.players.length >= existing.maxPlayers) {
            return { ok: false, error: `Room ${normalized} is already full (6/6).` };
          }
          const joinedPlayer: RoomPlayer = {
            id: player.id,
            playerTag: player.playerTag,
            displayName: player.displayName,
            avatarId: player.avatarId,
            dpUri: player.dpUri ?? null,
            badgeId: player.badgeId,
            rank: player.rank,
            level: player.level ?? 1,
            age: player.age ?? null,
            gender: player.gender ?? null,
            ...(player.equippedCosmetics ? { equippedCosmetics: player.equippedCosmetics } : {}),
            seatIndex: existing.players.length,
            isHost: true, // Make joining user controller in offline mock room so they can start & test turns
            isReady: false,
            isSpeaking: false,
            isMuted: false,
            isConnected: true,
            hasVotedCategory: false,
            hasVotedPlayer: false,
            isBot: false,
          };
          const updated: RoomPublicState = {
            ...existing,
            ownerPlayerId: joinedPlayer.id,
            players: [
              ...existing.players.map((p) => ({ ...p, isHost: false })),
              joinedPlayer,
            ],
            eventLog: [
              ...existing.eventLog.slice(-39),
              makeLog('join', `${joinedPlayer.displayName} joined room ${normalized}.`),
            ],
          };
          this.rooms.set(existingId, updated);
          this.emit(existingId);
          return { ok: true, state: this.cloneState(updated) };
        }
        return { ok: true, state: this.cloneState(existing) };
      }
    }

    return {
      ok: false,
      error: `Room "${normalized}" was not found locally. Try CHAI24, VOICE9, or create a Custom Room.`,
    };
  }

  async leaveRoom(roomId: string, playerId: string): Promise<void> {
    const timer = this.honorTimers.get(roomId);
    if (timer) {
      clearTimeout(timer);
      this.honorTimers.delete(roomId);
    }
    const state = this.rooms.get(roomId);
    if (!state) return;
    const leaving = state.players.find((p) => p.id === playerId);
    if (leaving) {
      this.appendLog(roomId, 'system', `${leaving.displayName} left the room.`);
    }
    this.listeners.delete(roomId);
    this.honorListeners.delete(roomId);
  }

  getRoomState(roomId: string): RoomPublicState | null {
    const state = this.rooms.get(roomId);
    return state ? this.cloneState(state) : null;
  }

  subscribe(roomId: string, listener: RoomStateListener): () => void {
    let set = this.listeners.get(roomId);
    if (!set) {
      set = new Set();
      this.listeners.set(roomId, set);
    }
    set.add(listener);
    const current = this.rooms.get(roomId);
    if (current) {
      listener(this.cloneState(current));
    }
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        this.listeners.delete(roomId);
      }
    };
  }

  subscribeHonorEntries(roomId: string, listener: HonorListener): () => void {
    let set = this.honorListeners.get(roomId);
    if (!set) {
      set = new Set();
      this.honorListeners.set(roomId, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
      if (set && set.size === 0) {
        this.honorListeners.delete(roomId);
      }
    };
  }

  async setPlayerReady(roomId: string, playerId: string, ready: boolean): Promise<RoomPublicState> {
    return this.updateRoomInternal(roomId, (current) => {
      const target = current.players.find((p) => p.id === playerId);
      if (!target) return current;
      const updatedPlayers = current.players.map((p) =>
        p.id === playerId ? { ...p, isReady: ready } : p,
      );
      return {
        ...current,
        players: updatedPlayers,
        eventLog: [
          ...current.eventLog.slice(-39),
          makeLog('system', `${target.displayName} is ${ready ? 'Ready' : 'Not Ready'}.`),
        ],
      };
    });
  }

  updatePlayerProfileInRoom(
    roomId: string,
    playerId: string,
    patch: Partial<Pick<RoomPlayer, 'displayName' | 'avatarId' | 'dpUri' | 'badgeId' | 'level'>>,
  ): void {
    const state = this.rooms.get(roomId);
    if (!state) return;
    this.updateRoomInternal(roomId, (current) => ({
      ...current,
      players: current.players.map((p) =>
        p.id === playerId ? { ...p, ...patch } : p,
      ),
    }));
  }

  setPlayerMuted(roomId: string, playerId: string, muted: boolean): void {
    const state = this.rooms.get(roomId);
    if (!state) return;
    this.updateRoomInternal(roomId, (current) => ({
      ...current,
      players: current.players.map((p) =>
        p.id === playerId ? { ...p, isMuted: muted, isSpeaking: muted ? false : p.isSpeaking } : p,
      ),
    }));
  }

  setSpeakingPlayers(roomId: string, speakingIds: string[]): void {
    const state = this.rooms.get(roomId);
    if (!state) return;
    // During turn-by-turn DISCUSSION, highlight ONLY the active turn speaker cleanly
    const activeTurnSpeaker =
      state.phase === 'DISCUSSION' ? state.turnState?.activeSpeakerPlayerId ?? null : null;
    const active = activeTurnSpeaker ? new Set([activeTurnSpeaker]) : new Set(speakingIds);

    let changed = false;
    const nextPlayers = state.players.map((p) => {
      const speaking = active.has(p.id) && (activeTurnSpeaker === p.id || !p.isMuted);
      if (speaking !== p.isSpeaking) {
        changed = true;
        return { ...p, isSpeaking: speaking };
      }
      return p;
    });
    if (!changed) return;
    this.rooms.set(roomId, { ...state, players: nextPlayers });
    this.emit(roomId);
  }

  appendLog(
    roomId: string,
    kind: EventLogEntry['kind'],
    message: string,
    senderId?: string,
  ): void {
    const state = this.rooms.get(roomId);
    if (!state) return;
    this.rooms.set(roomId, {
      ...state,
      eventLog: [...state.eventLog.slice(-39), makeLog(kind, message, senderId)],
    });
    this.emit(roomId);
  }

  updateRoomInternal(
    roomId: string,
    updater: (current: RoomPublicState) => RoomPublicState,
  ): RoomPublicState {
    const state = this.rooms.get(roomId);
    if (!state) {
      throw new Error(`Room ${roomId} does not exist.`);
    }
    const next = updater(this.cloneState(state));
    this.rooms.set(roomId, next);
    this.emit(roomId);
    return this.cloneState(next);
  }

  getPhase(roomId: string): GamePhase | null {
    return this.rooms.get(roomId)?.phase ?? null;
  }
}
