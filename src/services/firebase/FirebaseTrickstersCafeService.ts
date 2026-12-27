import type AsyncStorageMod from '@react-native-async-storage/async-storage';
import { pruneStaleLobbyPlayers } from '@/domain/matchPresence';
import {
  TRICKSTERS_CONSTANTS,
} from '@/domain/trickstersCafe';
import { stripDangerousKeys } from '@/security';
import type { TrickstersAuthoritativeEngine } from '@/services/interfaces/TrickstersAuthority';
import type {
  TrickstersCafeService,
  TrickstersJoinPlayer,
} from '@/services/interfaces/TrickstersCafeService';
import { ClientCoordinatedTrickstersAuthority } from '@/services/tricksters/trickstersAuthority';
import type { FirestoreDriver } from './firebaseTypes';
import { reportAppError } from '@/services/telemetry/errorReporter';
import type {
  TrickstersCard,
  TrickstersEngineSnapshot,
  TrickstersGiftEvent,
  TrickstersMode,
  TrickstersPreferences,
  TrickstersRoomState,
  TrickstersRoomSummary,
} from '@/types/tricksters';

const PREFS_KEY = '@jokoo:tricksters_prefs_v1';

export const DEFAULT_TRICKSTERS_PREFS: TrickstersPreferences = {
  musicVolume: 50,
  sfxVolume: 75,
  vibrationEnabled: true,
  blockBulletComments: false,
  hatId: 'fedora',
  questionEffectId: 'stamp',
  leadingEffectId: 'spotlight',
};

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function getStorage(): { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> } | null {
  if (process.env.NODE_ENV === 'test') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-async-storage/async-storage') as {
      default?: typeof AsyncStorageMod;
    };
    const inst = mod.default ?? (mod as unknown as { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> });
    return inst && typeof inst.getItem === 'function' ? inst : null;
  } catch {
    return null;
  }
}

/**
 * Production Cloud Firestore Tricksters Cafe adapter (ZERO bots / ZERO fake rooms!).
 *
 * PRIVACY & ARCHITECTURE:
 * - Public table state lives at `tricksters_rooms/{roomId}` (zero hands, zero `realFuseByPlayerId`).
 * - Private round hands & fuse assignment live in `tricksters_rooms/{roomId}/engine/round`
 *   (owner/controller projection structured cleanly for future server-authoritative migration).
 */
export class FirebaseTrickstersCafeService implements TrickstersCafeService {
  private readonly firestore: FirestoreDriver;
  private readonly authority: TrickstersAuthoritativeEngine;
  private cachedSnapshots = new Map<string, TrickstersEngineSnapshot>();
  private memPrefs: TrickstersPreferences = { ...DEFAULT_TRICKSTERS_PREFS };

  constructor(
    firestore: FirestoreDriver,
    authority: TrickstersAuthoritativeEngine = new ClientCoordinatedTrickstersAuthority(),
  ) {
    this.firestore = firestore;
    this.authority = authority;
  }

  getAuthorityMode(): TrickstersAuthoritativeEngine['mode'] {
    return this.authority.mode;
  }

  private async persistPublicAndEngine(snapshot: TrickstersEngineSnapshot): Promise<void> {
    const safePublic = stripDangerousKeys(snapshot.room as unknown as Record<string, unknown>);
    await this.firestore.setDoc(`tricksters_rooms/${snapshot.room.roomId}`, safePublic, true);
    await this.firestore.setDoc(
      `tricksters_rooms/${snapshot.room.roomId}/engine/round`,
      stripDangerousKeys({
        handsByPlayerId: snapshot.handsByPlayerId,
        playedCardsById: snapshot.playedCardsById,
        realFuseByPlayerId: snapshot.realFuseByPlayerId,
        updatedAt: snapshot.room.updatedAt,
      }),
      false,
    );
    this.cachedSnapshots.set(snapshot.room.roomId, snapshot);
  }

  private async loadSnapshot(roomId: string): Promise<TrickstersEngineSnapshot> {
    const [pub, eng] = await Promise.all([
      this.firestore.getDoc<Record<string, unknown>>(`tricksters_rooms/${roomId}`),
      this.firestore.getDoc<Record<string, unknown>>(`tricksters_rooms/${roomId}/engine/round`),
    ]);
    if (!pub) {
      throw new Error('Tricksters Cafe room no longer exists.');
    }
    const cached = this.cachedSnapshots.get(roomId);
    const snapshot: TrickstersEngineSnapshot = {
      room: pub as unknown as TrickstersRoomState,
      handsByPlayerId: (eng?.handsByPlayerId as Record<string, TrickstersCard[]>) ?? cached?.handsByPlayerId ?? {},
      playedCardsById: (eng?.playedCardsById as Record<string, TrickstersCard>) ?? cached?.playedCardsById ?? {},
      realFuseByPlayerId: (eng?.realFuseByPlayerId as Record<string, number>) ?? cached?.realFuseByPlayerId ?? {},
    };
    this.cachedSnapshots.set(roomId, snapshot);
    return snapshot;
  }

  async listOpenRooms(mode?: TrickstersMode): Promise<TrickstersRoomSummary[]> {
    try {
      const filters: Array<{ field: string; op: '==' | '!='; value: unknown }> = [
        { field: 'isPrivate', op: '==', value: false },
        { field: 'phase', op: '==', value: 'MATCHMAKING' },
      ];
      if (mode) {
        filters.push({ field: 'mode', op: '==', value: mode });
      }
      const docs = await this.firestore.queryCollection<Record<string, unknown>>(
        'tricksters_rooms',
        filters,
      );
      const now = Date.now();
      return docs
        .map((d) => {
          const room = d.data as unknown as TrickstersRoomState;
          const rawPlayers = Array.isArray(room.players) ? room.players : [];
          const { kept: players } = pruneStaleLobbyPlayers(rawPlayers, null, now);
          return {
            roomId: room.roomId || d.id,
            roomCode: room.roomCode || '',
            hostName: players.find((p) => p.isOwner)?.displayName ?? players[0]?.displayName ?? 'Host',
            mode: room.mode ?? 'standard',
            entryFee: typeof room.entryFee === 'number' ? room.entryFee : 0,
            playerCount: players.length,
            maxPlayers: 4 as const,
            phase: room.phase ?? 'MATCHMAKING',
          };
        })
        .filter((r) => r.roomCode.length >= 4 && r.playerCount > 0 && r.playerCount < 4)
        .sort((a, b) => b.playerCount - a.playerCount);
    } catch (err) {
      reportAppError('tricksters.listOpenRooms', err);
      return [];
    }
  }

  async matchOrCreateRoom(
    mode: TrickstersMode,
    player: TrickstersJoinPlayer,
    isPrivate: boolean,
  ): Promise<TrickstersRoomState> {
    if (!isPrivate) {
      const open = await this.listOpenRooms(mode);
      for (const candidate of open) {
        const joined = await this.joinRoomByCode(candidate.roomCode, player);
        if (joined.ok) return joined.room;
      }
    }

    const now = Date.now();
    const roomCode = generateRoomCode();
    const roomId = `tc-${now}-${roomCode}`;
    const entryFee = mode === 'gold' ? TRICKSTERS_CONSTANTS.goldEntryFee : TRICKSTERS_CONSTANTS.standardEntryFee;
    const basePoints = mode === 'gold' ? TRICKSTERS_CONSTANTS.goldBasePoints : TRICKSTERS_CONSTANTS.standardBasePoints;

    const room: TrickstersRoomState = {
      roomId,
      roomCode,
      mode,
      isPrivate,
      ownerPlayerId: player.id,
      entryFee,
      basePoints,
      phase: 'MATCHMAKING',
      roundNumber: 0,
      themeCard: null,
      players: [
        {
          ...player,
          seatIndex: 0,
          isOwner: true,
          isConnected: true,
          isEliminated: false,
          isSpectating: false,
          fusesCut: 0,
          handCount: 0,
          lastSeenAt: now,
        },
      ],
      maxPlayers: 4,
      activeTurnPlayerId: null,
      turnDeadlineMs: null,
      lastPlay: null,
      revealResult: null,
      fuseState: null,
      winnerPlayerId: null,
      bulletComments: [],
      updatedAt: now,
    };

    const snapshot: TrickstersEngineSnapshot = {
      room,
      handsByPlayerId: {},
      playedCardsById: {},
      realFuseByPlayerId: {},
    };
    await this.persistPublicAndEngine(snapshot);
    return room;
  }

  async joinRoomByCode(
    roomCode: string,
    player: TrickstersJoinPlayer,
  ): Promise<{ ok: true; room: TrickstersRoomState } | { ok: false; error: string }> {
    const cleanCode = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4 || cleanCode.length > 6) {
      return { ok: false, error: 'Enter a valid 4–6 character table code.' };
    }
    try {
      const docs = await this.firestore.queryCollection<Record<string, unknown>>('tricksters_rooms', [
        { field: 'roomCode', op: '==', value: cleanCode },
      ]);
      if (docs.length === 0) {
        return { ok: false, error: `No Tricksters Cafe table found with code "${cleanCode}".` };
      }
      const fresh = await this.firestore.getDoc<Record<string, unknown>>(`tricksters_rooms/${docs[0].id}`);
      const room = ((fresh ?? docs[0].data) as unknown) as TrickstersRoomState;
      const rawPlayers = Array.isArray(room.players) ? [...room.players] : [];
      const now = Date.now();
      const players =
        room.phase === 'MATCHMAKING'
          ? pruneStaleLobbyPlayers(rawPlayers, player.id, now).kept
          : rawPlayers;
      const existing = players.find((p) => p.id === player.id);

      if (!existing) {
        if (room.phase !== 'MATCHMAKING') {
          return { ok: false, error: `Table ${cleanCode} already started.` };
        }
        if (players.length >= 4) {
          return { ok: false, error: `Table ${cleanCode} is already full (4/4).` };
        }
        players.push({
          ...player,
          seatIndex: players.length,
          isOwner: false,
          isConnected: true,
          isEliminated: false,
          isSpectating: false,
          fusesCut: 0,
          handCount: 0,
          lastSeenAt: Date.now(),
        });
      }

      const updated: TrickstersRoomState = {
        ...room,
        players,
        updatedAt: Date.now(),
      };
      await this.firestore.setDoc(
        `tricksters_rooms/${room.roomId}`,
        stripDangerousKeys(updated as unknown as Record<string, unknown>),
        true,
      );
      // Auto-start round when 4/4 real players sit down!
      if (updated.players.length === 4 && updated.phase === 'MATCHMAKING') {
        const started = await this.startRound(updated.roomId, updated.ownerPlayerId);
        return { ok: true, room: started };
      }
      return { ok: true, room: updated };
    } catch (err) {
      reportAppError('tricksters.joinRoomByCode', err);
      return { ok: false, error: 'Unable to reach live tables. Check your connection.' };
    }
  }

  async leaveRoom(roomId: string, playerId: string): Promise<void> {
    try {
      const room = await this.firestore.getDoc<Record<string, unknown>>(`tricksters_rooms/${roomId}`);
      if (!room) return;
      const typed = room as unknown as TrickstersRoomState;
      const remaining = (typed.players ?? []).filter((p) => p.id !== playerId);
      if (remaining.length === 0) {
        await this.firestore.deleteDoc(`tricksters_rooms/${roomId}`);
        this.cachedSnapshots.delete(roomId);
        return;
      }
      const nextOwner = remaining.find((p) => p.id === typed.ownerPlayerId) ?? remaining[0];
      const nextPlayers = remaining.map((p, idx) => ({
        ...p,
        seatIndex: idx,
        isOwner: p.id === nextOwner.id,
      }));
      const isMidMatch = typed.phase !== 'MATCHMAKING' && typed.phase !== 'GAME_OVER';
      const aliveRemaining = nextPlayers.filter((p) => !p.isEliminated && !p.isSpectating);

      let nextRoom: TrickstersRoomState = {
        ...typed,
        ownerPlayerId: nextOwner.id,
        players: nextPlayers,
        updatedAt: Date.now(),
      };

      if (isMidMatch && aliveRemaining.length <= 1) {
        nextRoom = {
          ...nextRoom,
          phase: 'GAME_OVER',
          winnerPlayerId: aliveRemaining[0]?.id ?? nextOwner.id,
          activeTurnPlayerId: null,
          turnDeadlineMs: null,
        };
      } else if (typed.phase === 'TURN_ACTIVE' && typed.activeTurnPlayerId === playerId) {
        nextRoom = {
          ...nextRoom,
          activeTurnPlayerId: aliveRemaining[0]?.id ?? nextOwner.id,
          turnDeadlineMs: Date.now() + TRICKSTERS_CONSTANTS.turnDurationSeconds * 1000,
        };
      }

      await this.firestore.setDoc(
        `tricksters_rooms/${roomId}`,
        stripDangerousKeys(nextRoom as unknown as Record<string, unknown>),
        true,
      );
    } catch (err) {
      reportAppError('tricksters.leaveRoom', err);
    }
  }

  async sendHeartbeat(roomId: string, playerId: string): Promise<void> {
    try {
      const raw = await this.firestore.getDoc<Record<string, unknown>>(`tricksters_rooms/${roomId}`);
      if (!raw) return;
      const room = raw as unknown as TrickstersRoomState;
      const now = Date.now();
      const stamped = (room.players ?? []).map((p) =>
        p.id === playerId ? { ...p, lastSeenAt: now, isConnected: true } : p,
      );
      const nextPlayers =
        room.phase === 'MATCHMAKING'
          ? pruneStaleLobbyPlayers(stamped, playerId, now).kept
          : stamped;
      const nextOwner = nextPlayers.find((p) => p.id === room.ownerPlayerId) ?? nextPlayers[0];
      const nextRoom: TrickstersRoomState = {
        ...room,
        ownerPlayerId: nextOwner?.id ?? room.ownerPlayerId,
        players: nextPlayers.map((p, idx) => ({
          ...p,
          seatIndex: idx,
          isOwner: nextOwner ? p.id === nextOwner.id : p.isOwner,
        })),
        updatedAt: now,
      };
      await this.firestore.setDoc(
        `tricksters_rooms/${roomId}`,
        stripDangerousKeys(nextRoom as unknown as Record<string, unknown>),
        true,
      );
    } catch (err) {
      reportAppError('tricksters.sendHeartbeat', err);
    }
  }

  async fetchRoomForRejoin(roomId: string): Promise<TrickstersRoomState | null> {
    try {
      const raw = await this.firestore.getDoc<Record<string, unknown>>(`tricksters_rooms/${roomId}`);
      return raw ? (raw as unknown as TrickstersRoomState) : null;
    } catch (err) {
      reportAppError('tricksters.fetchRoomForRejoin', err);
      return null;
    }
  }

  async startRound(roomId: string, requesterId: string): Promise<TrickstersRoomState> {
    const snap = await this.loadSnapshot(roomId);
    if (snap.room.ownerPlayerId !== requesterId) {
      throw new Error('Only the table owner can start the match.');
    }
    if (snap.room.players.length < TRICKSTERS_CONSTANTS.minPlayersToStart) {
      throw new Error(
        `Need at least ${TRICKSTERS_CONSTANTS.minPlayersToStart} players (max ${TRICKSTERS_CONSTANTS.maxPlayers}) seated to start.`,
      );
    }
    const next = await this.authority.dealRound(snap);
    await this.persistPublicAndEngine(next);
    return next.room;
  }

  async playCards(roomId: string, playerId: string, cardIds: string[]): Promise<TrickstersRoomState> {
    const snap = await this.loadSnapshot(roomId);
    const next = await this.authority.playCards(snap, playerId, cardIds);
    await this.persistPublicAndEngine(next);
    return next.room;
  }

  async questionPrevious(roomId: string, playerId: string): Promise<TrickstersRoomState> {
    const snap = await this.loadSnapshot(roomId);
    const next = await this.authority.resolveQuestion(snap, playerId, false);
    await this.persistPublicAndEngine(next);
    return next.room;
  }

  async advanceToPenalty(roomId: string): Promise<TrickstersRoomState> {
    const snap = await this.loadSnapshot(roomId);
    const next = await this.authority.advanceToPenalty(snap);
    await this.persistPublicAndEngine(next);
    return next.room;
  }

  async cutFuse(roomId: string, playerId: string, wireIndex: number): Promise<TrickstersRoomState> {
    const snap = await this.loadSnapshot(roomId);
    const next = await this.authority.cutFuse(snap, playerId, wireIndex);
    await this.persistPublicAndEngine(next);
    return next.room;
  }

  async startNextRound(roomId: string): Promise<TrickstersRoomState> {
    const snap = await this.loadSnapshot(roomId);
    const next = await this.authority.dealRound(snap);
    await this.persistPublicAndEngine(next);
    return next.room;
  }

  async matchAgain(roomId: string): Promise<TrickstersRoomState> {
    const snap = await this.loadSnapshot(roomId);
    const next = await this.authority.resetMatch(snap);
    await this.persistPublicAndEngine(next);
    return next.room;
  }

  async sendBulletComment(
    roomId: string,
    senderId: string,
    senderName: string,
    text: string,
  ): Promise<void> {
    const clean = text.trim().slice(0, 80);
    if (!clean) return;
    const snap = await this.loadSnapshot(roomId);
    const nextRoom: TrickstersRoomState = {
      ...snap.room,
      bulletComments: [
        ...(snap.room.bulletComments ?? []).slice(-19),
        {
          id: `bc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId,
          senderName,
          text: clean,
          timestamp: Date.now(),
        },
      ],
      updatedAt: Date.now(),
    };
    await this.firestore.setDoc(
      `tricksters_rooms/${roomId}`,
      stripDangerousKeys(nextRoom as unknown as Record<string, unknown>),
      true,
    );
  }

  async sendTableGift(
    roomId: string,
    gift: Omit<TrickstersGiftEvent, 'id' | 'timestamp'>,
  ): Promise<void> {
    const snap = await this.loadSnapshot(roomId);
    const giftEvent: TrickstersGiftEvent = {
      ...gift,
      id: `gf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
    };
    const nextRoom: TrickstersRoomState = {
      ...snap.room,
      lastGift: giftEvent,
      bulletComments: [
        ...(snap.room.bulletComments ?? []).slice(-19),
        {
          id: `bc-${giftEvent.id}`,
          senderId: gift.senderId,
          senderName: gift.senderName,
          text: `sent ${gift.giftId.replace('_', ' ')} to ${gift.targetName}!`,
          timestamp: giftEvent.timestamp,
        },
      ],
      updatedAt: giftEvent.timestamp,
    };
    await this.firestore.setDoc(
      `tricksters_rooms/${roomId}`,
      stripDangerousKeys(nextRoom as unknown as Record<string, unknown>),
      true,
    );
  }

  subscribeRoom(
    roomId: string,
    listener: (room: TrickstersRoomState | null) => void,
  ): () => void {
    return this.firestore.onDocSnapshot<Record<string, unknown>>(
      `tricksters_rooms/${roomId}`,
      (data) => {
        listener(data ? (data as unknown as TrickstersRoomState) : null);
      },
    );
  }

  async getMyHand(roomId: string, playerId: string): Promise<TrickstersCard[]> {
    try {
      const eng = await this.firestore.getDoc<Record<string, unknown>>(
        `tricksters_rooms/${roomId}/engine/round`,
      );
      const hands = eng?.handsByPlayerId as Record<string, TrickstersCard[]> | undefined;
      return hands?.[playerId] ?? [];
    } catch {
      return [];
    }
  }

  async loadPreferences(): Promise<TrickstersPreferences> {
    const storage = getStorage();
    if (!storage) return { ...this.memPrefs };
    try {
      const raw = await storage.getItem(PREFS_KEY);
      if (!raw) return { ...this.memPrefs };
      const parsed = JSON.parse(raw) as Partial<TrickstersPreferences>;
      this.memPrefs = { ...DEFAULT_TRICKSTERS_PREFS, ...parsed };
      return { ...this.memPrefs };
    } catch {
      return { ...this.memPrefs };
    }
  }

  async savePreferences(prefs: TrickstersPreferences): Promise<void> {
    this.memPrefs = { ...prefs };
    const storage = getStorage();
    if (!storage) return;
    try {
      await storage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage write errors
    }
  }
}
