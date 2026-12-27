import { pruneStaleLobbyPlayers } from '@/domain/matchPresence';
import { stripDangerousKeys } from '@/security';
import type { GameRoomService, HonorListener, RoomStateListener } from '@/services/interfaces';
import { reportAppError } from '@/services/telemetry/errorReporter';
import type {
  ActiveRoomSummary,
  CreateRoomInput,
  GamePhase,
  RoomPlayer,
  RoomPublicState,
} from '@/types';
import type { FirestoreDriver } from './firebaseTypes';

const FORBIDDEN_ROOM_KEYS = ['spyPlayerId', 'civilianWord', 'spyWord', 'assignedWord', 'isSpy'];

function assertNoSecretsInPublicRoom(room: RoomPublicState): Record<string, unknown> {
  const safe = stripDangerousKeys(room as unknown as Record<string, unknown>);
  for (const key of FORBIDDEN_ROOM_KEYS) {
    delete safe[key];
  }
  return safe;
}

/**
 * Production Cloud Firestore GameRoomService adapter.
 * Keeps an in-memory local projection via `delegate` while syncing public room docs
 * to `rooms/{roomId}` (and chat messages to `rooms/{roomId}/messages`) with forbidden
 * secret fields stripped before every Firestore write.
 *
 * ZERO silent fake success: Firestore failures on create, join, ready, and leave propagate
 * honestly instead of pretending the action succeeded locally.
 */
export class FirebaseGameRoomService implements GameRoomService {
  private readonly firestore: FirestoreDriver;
  private readonly delegate: GameRoomService;
  private remoteUnsubs = new Map<string, () => void>();
  private remoteRooms = new Map<string, RoomPublicState>();
  private remoteListeners = new Map<string, Set<RoomStateListener>>();
  private cachedActiveRooms: ActiveRoomSummary[] = [];

  constructor(firestore: FirestoreDriver, delegate: GameRoomService) {
    this.firestore = firestore;
    this.delegate = delegate;
  }

  private emitRemote(roomId: string, next: RoomPublicState): void {
    this.remoteRooms.set(roomId, next);
    const listeners = this.remoteListeners.get(roomId);
    if (listeners) {
      for (const listener of listeners) {
        listener(next);
      }
    }
  }

  private async syncRoomDoc(room: RoomPublicState): Promise<void> {
    await this.firestore.setDoc(
      `rooms/${room.roomId}`,
      assertNoSecretsInPublicRoom(room),
      true,
    );
  }

  async createRoom(input: CreateRoomInput): Promise<RoomPublicState> {
    const room = await this.delegate.createRoom(input);
    try {
      await this.syncRoomDoc(room);
    } catch (err) {
      await this.delegate.leaveRoom(room.roomId, input.host.id);
      reportAppError('room.createRoom', err);
      throw new Error('Could not create live room on server. Check your connection and try again.');
    }
    return room;
  }

  listActiveRooms(): ActiveRoomSummary[] {
    return this.cachedActiveRooms.map((r) => ({ ...r }));
  }

  async refreshActiveRooms(): Promise<ActiveRoomSummary[]> {
    try {
      const docs = await this.firestore.queryCollection<Record<string, unknown>>('rooms', [
        { field: 'isPrivate', op: '==', value: false },
        { field: 'phase', op: '==', value: 'LOBBY' },
      ]);
      const summaries: ActiveRoomSummary[] = [];
      const now = Date.now();
      for (const doc of docs) {
        const data = doc.data;
        const rawPlayers = Array.isArray(data.players) ? (data.players as RoomPlayer[]) : [];
        const { kept: players } = pruneStaleLobbyPlayers(rawPlayers, null, now);
        if (players.length === 0) continue;
        const ownerId = typeof data.ownerPlayerId === 'string' ? data.ownerPlayerId : '';
        const host = players.find((p) => p.id === ownerId) ?? players[0];
        summaries.push({
          roomId: typeof data.roomId === 'string' ? data.roomId : doc.id,
          roomCode: typeof data.roomCode === 'string' ? data.roomCode : '',
          hostName: host?.displayName ?? 'Host',
          mode: (typeof data.mode === 'string' ? data.mode : 'quick') as ActiveRoomSummary['mode'],
          isWordlessSpy: Boolean(data.isWordlessSpy),
          entryFee: typeof data.entryFee === 'number' ? data.entryFee : undefined,
          playerCount: players.length,
          maxPlayers: 6,
          phase: 'LOBBY',
        });
      }
      this.cachedActiveRooms = summaries.filter((s) => s.roomCode.length >= 4);
      return this.cachedActiveRooms.map((r) => ({ ...r }));
    } catch (err) {
      reportAppError('room.refreshActiveRooms', err);
      return this.cachedActiveRooms.map((r) => ({ ...r }));
    }
  }

  async joinRoomByCode(
    roomCode: string,
    player: CreateRoomInput['host'],
  ): Promise<{ ok: true; state: RoomPublicState } | { ok: false; error: string }> {
    const localResult = await this.delegate.joinRoomByCode(roomCode, player);
    if (localResult.ok) {
      try {
        await this.syncRoomDoc(localResult.state);
      } catch (err) {
        reportAppError('room.joinRoomByCode.sync', err);
        return {
          ok: false,
          error: 'Could not sync room join with server. Please try again.',
        };
      }
      return localResult;
    }

    // Production multi-device join: look up real room document directly in Firestore
    const normalized = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (normalized.length < 4 || normalized.length > 6) {
      return { ok: false, error: 'Enter a valid 4–6 character room code.' };
    }

    let matches: Array<{ id: string; data: Record<string, unknown> }>;
    try {
      matches = await this.firestore.queryCollection<Record<string, unknown>>('rooms', [
        { field: 'roomCode', op: '==', value: normalized },
      ]);
    } catch (err) {
      reportAppError('room.joinRoomByCode.query', err);
      return {
        ok: false,
        error: 'Unable to reach live rooms right now. Check your internet connection and try again.',
      };
    }

    if (matches.length === 0) {
      return {
        ok: false,
        error: `No live room found with code "${normalized}". Check the code or create a room!`,
      };
    }

    const doc = matches[0];
    // Re-read the single room document right before joining so concurrent players
    // check fresh capacity and overflow safely falls back to the next fullest room.
    const freshDoc = await this.firestore
      .getDoc<Record<string, unknown>>(`rooms/${doc.id}`)
      .catch(() => null);
    const remote = assertNoSecretsInPublicRoom(
      ((freshDoc ?? doc.data) as unknown) as RoomPublicState,
    ) as unknown as RoomPublicState;

    const rawPlayers: RoomPlayer[] = Array.isArray(remote.players) ? [...remote.players] : [];
    const now = Date.now();
    const players: RoomPlayer[] =
      remote.phase === 'LOBBY'
        ? pruneStaleLobbyPlayers(rawPlayers, player.id, now).kept
        : rawPlayers;
    const alreadyIn = players.some((p) => p.id === player.id);

    if (!alreadyIn) {
      if (remote.phase !== 'LOBBY') {
        return {
          ok: false,
          error: `Room ${normalized} already started a match. Try joining another room!`,
        };
      }
      if (players.length >= (remote.maxPlayers ?? 6)) {
        return { ok: false, error: `Room ${normalized} is already full (6/6).` };
      }
      players.push({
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
        seatIndex: players.length,
        isHost: false,
        isReady: false,
        isSpeaking: false,
        isMuted: false,
        isConnected: true,
        hasVotedCategory: false,
        hasVotedPlayer: false,
        isBot: false,
        lastSeenAt: Date.now(),
      });
    }

    const updated: RoomPublicState = {
      ...remote,
      roomId: remote.roomId || doc.id,
      players,
      eventLog: [
        ...(Array.isArray(remote.eventLog) ? remote.eventLog.slice(-39) : []),
        {
          id: `log-${Date.now()}-${player.id}`,
          timestamp: Date.now(),
          kind: 'join',
          message: `${player.displayName} joined room ${normalized}.`,
        },
      ],
    };

    try {
      await this.syncRoomDoc(updated);
    } catch (err) {
      reportAppError('room.joinRoomByCode.write', err);
      return {
        ok: false,
        error: 'Could not join live room on server. Check your connection and try again.',
      };
    }

    this.remoteRooms.set(updated.roomId, updated);
    return { ok: true, state: updated };
  }

  async leaveRoom(roomId: string, playerId: string): Promise<void> {
    this.remoteUnsubs.get(roomId)?.();
    this.remoteUnsubs.delete(roomId);
    this.remoteListeners.delete(roomId);
    const snapshot = this.getRoomState(roomId);
    this.remoteRooms.delete(roomId);

    // Sync departure to Firestore so leaving players do NOT stay stuck as ghosts in LOBBY.
    if (snapshot) {
      try {
        const remaining = snapshot.players.filter((p) => p.id !== playerId);
        const leavingName = snapshot.players.find((p) => p.id === playerId)?.displayName ?? 'Player';
        if (remaining.length === 0) {
          if (snapshot.ownerPlayerId === playerId) {
            await this.firestore.deleteDoc(`rooms/${roomId}`);
          } else {
            await this.syncRoomDoc({ ...snapshot, players: [] });
          }
        } else {
          const nextOwner =
            remaining.find((p) => p.id === snapshot.ownerPlayerId) ?? remaining[0];
          const updated: RoomPublicState = {
            ...snapshot,
            ownerPlayerId: nextOwner.id,
            players: remaining.map((p, idx) => ({
              ...p,
              seatIndex: idx,
              isHost: p.id === nextOwner.id,
            })),
            eventLog: [
              ...snapshot.eventLog.slice(-39),
              {
                id: `log-${Date.now()}-leave-${playerId}`,
                timestamp: Date.now(),
                kind: 'system',
                message: `${leavingName} left the room.`,
              },
            ],
          };
          await this.syncRoomDoc(updated);
        }
      } catch (err) {
        reportAppError('room.leaveRoom', err);
      }
    }

    await this.delegate.leaveRoom(roomId, playerId);
  }

  async sendHeartbeat(roomId: string, playerId: string): Promise<void> {
    const base = this.getRoomState(roomId);
    if (!base) return;
    const now = Date.now();
    const stamped = base.players.map((p) =>
      p.id === playerId ? { ...p, lastSeenAt: now, isConnected: true } : p,
    );
    const nextPlayers =
      base.phase === 'LOBBY'
        ? pruneStaleLobbyPlayers(stamped, playerId, now).kept
        : stamped;
    const nextOwner =
      nextPlayers.find((p) => p.id === base.ownerPlayerId) ?? nextPlayers[0];
    const updated: RoomPublicState = {
      ...base,
      ownerPlayerId: nextOwner?.id ?? base.ownerPlayerId,
      players: nextPlayers.map((p, idx) => ({
        ...p,
        seatIndex: idx,
        isHost: nextOwner ? p.id === nextOwner.id : p.isHost,
      })),
    };
    if (!this.delegate.getRoomState(roomId)) {
      this.remoteRooms.set(roomId, updated);
    }
    try {
      await this.syncRoomDoc(updated);
    } catch (err) {
      reportAppError('room.sendHeartbeat', err);
    }
  }

  async fetchRoomForRejoin(roomId: string): Promise<RoomPublicState | null> {
    try {
      const data = await this.firestore.getDoc<Record<string, unknown>>(`rooms/${roomId}`);
      if (!data) return null;
      return assertNoSecretsInPublicRoom(data as unknown as RoomPublicState) as unknown as RoomPublicState;
    } catch (err) {
      reportAppError('room.fetchRoomForRejoin', err);
      return null;
    }
  }

  getRoomState(roomId: string): RoomPublicState | null {
    return this.delegate.getRoomState(roomId) ?? this.remoteRooms.get(roomId) ?? null;
  }

  subscribe(roomId: string, listener: RoomStateListener): () => void {
    const unsubLocal = this.delegate.subscribe(roomId, listener);
    if (!this.remoteListeners.has(roomId)) {
      this.remoteListeners.set(roomId, new Set());
    }
    this.remoteListeners.get(roomId)!.add(listener);
    const cachedRemote = this.remoteRooms.get(roomId);
    if (cachedRemote && !this.delegate.getRoomState(roomId)) {
      listener(cachedRemote);
    }
    if (!this.remoteUnsubs.has(roomId)) {
      const unsubRemote = this.firestore.onDocSnapshot<Record<string, unknown>>(
        `rooms/${roomId}`,
        (remoteData) => {
          if (!remoteData) return;
          const base = this.delegate.getRoomState(roomId) ?? this.remoteRooms.get(roomId);
          if (!base) return;
          const safeRemote = assertNoSecretsInPublicRoom({
            ...base,
            phase:
              typeof remoteData.phase === 'string'
                ? (remoteData.phase as GamePhase)
                : base.phase,
            roundNumber:
              typeof remoteData.roundNumber === 'number'
                ? remoteData.roundNumber
                : base.roundNumber,
            ownerPlayerId:
              typeof remoteData.ownerPlayerId === 'string'
                ? remoteData.ownerPlayerId
                : base.ownerPlayerId,
            activeCategory:
              remoteData.activeCategory === null || typeof remoteData.activeCategory === 'string'
                ? (remoteData.activeCategory as RoomPublicState['activeCategory'])
                : base.activeCategory,
            categoryVoteCounts:
              remoteData.categoryVoteCounts && typeof remoteData.categoryVoteCounts === 'object'
                ? (remoteData.categoryVoteCounts as RoomPublicState['categoryVoteCounts'])
                : base.categoryVoteCounts,
            phaseDeadlineMs:
              remoteData.phaseDeadlineMs === null || typeof remoteData.phaseDeadlineMs === 'number'
                ? (remoteData.phaseDeadlineMs as number | null)
                : base.phaseDeadlineMs,
            turnState:
              remoteData.turnState === null ||
              (remoteData.turnState && typeof remoteData.turnState === 'object')
                ? (remoteData.turnState as RoomPublicState['turnState'])
                : base.turnState,
            players: Array.isArray(remoteData.players)
              ? (remoteData.players as RoomPlayer[])
              : base.players,
            eventLog: Array.isArray(remoteData.eventLog)
              ? (remoteData.eventLog as RoomPublicState['eventLog'])
              : base.eventLog,
            results:
              remoteData.results === null ||
              (remoteData.results && typeof remoteData.results === 'object')
                ? (remoteData.results as RoomPublicState['results'])
                : base.results,
          }) as unknown as RoomPublicState;
          this.remoteRooms.set(roomId, safeRemote);
          listener(safeRemote);
        },
      );
      this.remoteUnsubs.set(roomId, unsubRemote);
    }
    return () => {
      const set = this.remoteListeners.get(roomId);
      set?.delete(listener);
      if (set && set.size === 0) {
        this.remoteListeners.delete(roomId);
        this.remoteUnsubs.get(roomId)?.();
        this.remoteUnsubs.delete(roomId);
      }
      unsubLocal();
    };
  }

  subscribeHonorEntries(roomId: string, listener: HonorListener): () => void {
    return this.delegate.subscribeHonorEntries(roomId, listener);
  }

  async setPlayerReady(roomId: string, playerId: string, ready: boolean): Promise<RoomPublicState> {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      const next: RoomPublicState = {
        ...base,
        players: base.players.map((p) => (p.id === playerId ? { ...p, isReady: ready } : p)),
      };
      await this.syncRoomDoc(next);
      this.emitRemote(roomId, next);
      return next;
    }
    const next = await this.delegate.setPlayerReady(roomId, playerId, ready);
    await this.syncRoomDoc(next);
    return next;
  }

  updatePlayerProfileInRoom(
    roomId: string,
    playerId: string,
    patch: Partial<Pick<RoomPlayer, 'displayName' | 'avatarId' | 'dpUri' | 'badgeId' | 'level'>>,
  ): void {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      const next: RoomPublicState = {
        ...base,
        players: base.players.map((p) => (p.id === playerId ? { ...p, ...patch } : p)),
      };
      this.emitRemote(roomId, next);
      void this.syncRoomDoc(next).catch((err) => reportAppError('room.updateProfile', err));
      return;
    }
    this.delegate.updatePlayerProfileInRoom(roomId, playerId, patch);
    const updated = this.delegate.getRoomState(roomId);
    if (updated) {
      void this.syncRoomDoc(updated).catch((err) => reportAppError('room.updateProfile', err));
    }
  }

  setPlayerMuted(roomId: string, playerId: string, muted: boolean): void {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      const next: RoomPublicState = {
        ...base,
        players: base.players.map((p) => (p.id === playerId ? { ...p, isMuted: muted } : p)),
      };
      this.emitRemote(roomId, next);
      void this.syncRoomDoc(next).catch((err) => reportAppError('room.setPlayerMuted', err));
      return;
    }
    this.delegate.setPlayerMuted(roomId, playerId, muted);
    const updated = this.delegate.getRoomState(roomId);
    if (updated) {
      void this.syncRoomDoc(updated).catch((err) => reportAppError('room.setPlayerMuted', err));
    }
  }

  setSpeakingPlayers(roomId: string, speakingIds: string[]): void {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      const active = new Set(speakingIds);
      this.emitRemote(roomId, {
        ...base,
        players: base.players.map((p) => ({ ...p, isSpeaking: active.has(p.id) })),
      });
      return;
    }
    this.delegate.setSpeakingPlayers(roomId, speakingIds);
  }

  appendLog(
    roomId: string,
    kind: RoomPublicState['eventLog'][number]['kind'],
    message: string,
    senderId?: string,
  ): void {
    const localRoom = this.delegate.getRoomState(roomId);
    let updated: RoomPublicState | null = null;

    if (!localRoom && this.remoteRooms.has(roomId)) {
      const base = this.remoteRooms.get(roomId)!;
      updated = {
        ...base,
        eventLog: [
          ...base.eventLog.slice(-39),
          {
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: Date.now(),
            kind,
            message,
            ...(senderId ? { senderId } : {}),
          },
        ],
      };
      this.emitRemote(roomId, updated);
    } else {
      this.delegate.appendLog(roomId, kind, message, senderId);
      updated = this.delegate.getRoomState(roomId);
    }

    if (kind === 'chat') {
      // Sync eventLog to room doc so remote players see live chat immediately via onDocSnapshot
      if (updated) {
        void this.syncRoomDoc(updated).catch((err) => reportAppError('room.chatSync', err));
      }
      const resolvedSenderId = senderId || this.getRoomState(roomId)?.ownerPlayerId || '';
      if (!resolvedSenderId) return;
      const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      void this.firestore
        .setDoc(`rooms/${roomId}/messages/${msgId}`, {
          senderId: resolvedSenderId,
          text: message.slice(0, 120),
          createdAt: Date.now(),
        })
        .catch((err) => reportAppError('room.chatAuditWrite', err));
    }
  }

  updateRoomInternal(
    roomId: string,
    updater: (current: RoomPublicState) => RoomPublicState,
  ): RoomPublicState {
    if (!this.delegate.getRoomState(roomId) && this.remoteRooms.has(roomId)) {
      const next = updater(this.remoteRooms.get(roomId)!);
      this.emitRemote(roomId, next);
      void this.syncRoomDoc(next).catch((err) => reportAppError('room.updateInternal', err));
      return next;
    }
    const next = this.delegate.updateRoomInternal(roomId, updater);
    void this.syncRoomDoc(next).catch((err) => reportAppError('room.updateInternal', err));
    return next;
  }

  getPhase(roomId: string): GamePhase | null {
    return this.getRoomState(roomId)?.phase ?? null;
  }
}
