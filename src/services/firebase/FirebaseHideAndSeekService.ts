import type AsyncStorageMod from '@react-native-async-storage/async-storage';
import {
  DEFAULT_HIDE_AND_SEEK_SETTINGS,
  HIDE_AND_SEEK_CONSTANTS,
  advanceHideAndSeekPhase,
  assignHideAndSeekRoles,
  createHideAndSeekPlayer,
  createHideAndSeekRoom,
  resetToHideAndSeekLobby,
} from '@/domain/hideAndSeek';
import { pruneStaleLobbyPlayers } from '@/domain/matchPresence';
import { normalizeHideAndSeekRoom } from './roomSnapshotGuard';
import { stripDangerousKeys } from '@/security';
import type { HideAndSeekJoinProfile } from '@/domain/hideAndSeek';
import type { HideAndSeekService } from '@/services/interfaces/HideAndSeekService';
import type { FirestoreDriver } from './firebaseTypes';
import { reportAppError } from '@/services/telemetry/errorReporter';
import type {
  HideAndSeekPropKind,
  HideAndSeekRoomState,
  HideAndSeekRoomSummary,
  HideAndSeekSettings,
  HideAndSeekVector3,
} from '@/types/hideAndSeek';

const SETTINGS_KEY = '@jokoo:hide_and_seek_settings_v1';

function generateCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function generateRoomNumber(): string {
  return String(100 + Math.floor(Math.random() * 899));
}

function getStorage(): {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
} | null {
  if (process.env.NODE_ENV === 'test') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-async-storage/async-storage') as {
      default?: typeof AsyncStorageMod;
    };
    const inst =
      mod.default ??
      (mod as unknown as {
        getItem(k: string): Promise<string | null>;
        setItem(k: string, v: string): Promise<void>;
      });
    return inst && typeof inst.getItem === 'function' ? inst : null;
  } catch {
    return null;
  }
}

/**
 * Real Cloud Firestore Hide and Seek multiplayer adapter (`hide_and_seek_rooms/{roomId}`).
 * ZERO bots, ZERO fake rooms, Spark-plan affordable 10s heartbeat + stale lobby ghost pruning.
 */
export class FirebaseHideAndSeekService implements HideAndSeekService {
  private readonly firestore: FirestoreDriver;
  private memSettings: HideAndSeekSettings = { ...DEFAULT_HIDE_AND_SEEK_SETTINGS };

  constructor(firestore: FirestoreDriver) {
    this.firestore = firestore;
  }

  async listOpenRooms(): Promise<HideAndSeekRoomSummary[]> {
    try {
      const docs = await this.firestore.queryCollection<Record<string, unknown>>(
        'hide_and_seek_rooms',
        [
          { field: 'isPublic', op: '==', value: true },
          { field: 'phase', op: '==', value: 'lobby' },
        ],
      );
      const now = Date.now();
      return docs
        .map((d) => {
          const room = d.data as unknown as HideAndSeekRoomState;
          const rawPlayers = Array.isArray(room.players) ? room.players : [];
          const { kept: players } = pruneStaleLobbyPlayers(rawPlayers, null, now);
          return {
            roomId: room.roomId || d.id,
            roomCode: room.roomCode || '',
            roomNumber: room.roomNumber || '101',
            hostName:
              players.find((p) => p.isOwner)?.displayName ?? players[0]?.displayName ?? 'Host',
            isPublic: Boolean(room.isPublic),
            playerCount: players.length,
            maxPlayers: room.maxPlayers ?? HIDE_AND_SEEK_CONSTANTS.maxPlayers,
            phase: room.phase ?? 'lobby',
          };
        })
        .filter((r) => r.roomCode.length >= 4 && r.playerCount > 0 && r.playerCount < r.maxPlayers)
        .sort((a, b) => b.playerCount - a.playerCount);
    } catch (err) {
      reportAppError('hideAndSeek.listOpenRooms', err);
      return [];
    }
  }

  async matchOrCreateRoom(
    player: HideAndSeekJoinProfile,
    isPublic: boolean,
  ): Promise<HideAndSeekRoomState> {
    if (isPublic) {
      const open = await this.listOpenRooms();
      for (const candidate of open) {
        const joined = await this.joinRoomByCode(candidate.roomCode, player);
        if (joined.ok) return joined.room;
      }
    }

    const now = Date.now();
    const roomCode = generateCode();
    const roomNumber = generateRoomNumber();
    const roomId = `hs-${now}-${roomCode}`;
    const room = createHideAndSeekRoom(roomId, roomCode, roomNumber, player, isPublic, now);
    await this.persistRoomState(room);
    return room;
  }

  async joinRoomByCode(
    roomCode: string,
    player: HideAndSeekJoinProfile,
  ): Promise<{ ok: true; room: HideAndSeekRoomState } | { ok: false; error: string }> {
    const clean = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 3 || clean.length > 8) {
      return { ok: false, error: 'Enter a valid Hide and Seek room code or number.' };
    }
    try {
      let docs = await this.firestore.queryCollection<Record<string, unknown>>(
        'hide_and_seek_rooms',
        [{ field: 'roomCode', op: '==', value: clean }],
      );
      if (docs.length === 0 && /^\d+$/.test(clean)) {
        docs = await this.firestore.queryCollection<Record<string, unknown>>(
          'hide_and_seek_rooms',
          [{ field: 'roomNumber', op: '==', value: clean }],
        );
      }
      if (docs.length === 0) {
        return { ok: false, error: `No Hide and Seek room found for "${clean}".` };
      }

      const fresh = await this.firestore.getDoc<Record<string, unknown>>(
        `hide_and_seek_rooms/${docs[0].id}`,
      );
      const room = ((fresh ?? docs[0].data) as unknown) as HideAndSeekRoomState;
      const now = Date.now();
      const rawPlayers = Array.isArray(room.players) ? room.players : [];
      const players =
        room.phase === 'lobby' ? pruneStaleLobbyPlayers(rawPlayers, player.id, now).kept : rawPlayers;

      const existing = players.find((p) => p.id === player.id);
      const nextPlayers = existing
        ? players.map((p) => (p.id === player.id ? { ...p, lastSeenAt: now } : p))
        : [...players];

      if (!existing) {
        if (room.phase !== 'lobby') {
          return { ok: false, error: `Room ${room.roomNumber} is already in progress.` };
        }
        if (players.length >= room.maxPlayers) {
          return { ok: false, error: `Room ${room.roomNumber} is full (${room.maxPlayers}/${room.maxPlayers}).` };
        }
        nextPlayers.push(createHideAndSeekPlayer(player, nextPlayers.length, false, now));
      }

      const updated: HideAndSeekRoomState = {
        ...room,
        players: nextPlayers,
        updatedAt: now,
      };
      await this.persistRoomState(updated);
      return { ok: true, room: updated };
    } catch (err) {
      reportAppError('hideAndSeek.joinRoomByCode', err);
      return { ok: false, error: 'Unable to reach Hide and Seek rooms.' };
    }
  }

  async leaveRoom(roomId: string, playerId: string): Promise<void> {
    try {
      const raw = await this.firestore.getDoc<Record<string, unknown>>(
        `hide_and_seek_rooms/${roomId}`,
      );
      if (!raw) return;
      const room = raw as unknown as HideAndSeekRoomState;
      const remaining = (room.players ?? []).filter((p) => p.id !== playerId);
      if (remaining.length === 0) {
        await this.firestore.deleteDoc(`hide_and_seek_rooms/${roomId}`);
        return;
      }
      const nextOwner = remaining.find((p) => p.id === room.ownerPlayerId) ?? remaining[0];
      const isMidMatch = room.phase !== 'lobby' && room.phase !== 'game_over';
      const aliveHiders = remaining.filter((p) => p.role === 'hider' && !p.isEliminated);
      const aliveSeekers = remaining.filter((p) => p.role === 'seeker' && !p.isEliminated);

      let nextPhase = room.phase;
      let nextWinner = room.winnerTeam;
      let nextDeadline = room.phaseDeadlineMs;

      if (isMidMatch) {
        if (remaining.length < 2 || aliveSeekers.length === 0) {
          nextPhase = 'game_over';
          nextWinner = 'hiders';
          nextDeadline = null;
        } else if (aliveHiders.length === 0) {
          nextPhase = 'game_over';
          nextWinner = 'seekers';
          nextDeadline = null;
        }
      }

      const nextRoom: HideAndSeekRoomState = {
        ...room,
        ownerPlayerId: nextOwner.id,
        phase: nextPhase,
        winnerTeam: nextWinner,
        phaseDeadlineMs: nextDeadline,
        players: remaining.map((p) => ({ ...p, isOwner: p.id === nextOwner.id })),
        updatedAt: Date.now(),
      };
      await this.persistRoomState(nextRoom);
    } catch (err) {
      reportAppError('hideAndSeek.leaveRoom', err);
    }
  }

  async sendHeartbeat(roomId: string, playerId: string): Promise<void> {
    try {
      const raw = await this.firestore.getDoc<Record<string, unknown>>(
        `hide_and_seek_rooms/${roomId}`,
      );
      if (!raw) return;
      const room = raw as unknown as HideAndSeekRoomState;
      const now = Date.now();
      const stamped = (room.players ?? []).map((p) =>
        p.id === playerId ? { ...p, lastSeenAt: now } : p,
      );
      const nextPlayers =
        room.phase === 'lobby'
          ? pruneStaleLobbyPlayers(stamped, playerId, now).kept
          : stamped;
      const nextOwner = nextPlayers.find((p) => p.id === room.ownerPlayerId) ?? nextPlayers[0];
      await this.persistRoomState({
        ...room,
        ownerPlayerId: nextOwner?.id ?? room.ownerPlayerId,
        players: nextPlayers.map((p) => ({
          ...p,
          isOwner: nextOwner ? p.id === nextOwner.id : p.isOwner,
        })),
        updatedAt: now,
      });
    } catch (err) {
      reportAppError('hideAndSeek.sendHeartbeat', err);
    }
  }

  async fetchRoomForRejoin(roomId: string): Promise<HideAndSeekRoomState | null> {
    try {
      const raw = await this.firestore.getDoc<Record<string, unknown>>(
        `hide_and_seek_rooms/${roomId}`,
      );
      return normalizeHideAndSeekRoom(raw);
    } catch (err) {
      reportAppError('hideAndSeek.fetchRoomForRejoin', err);
      return null;
    }
  }

  async setRoomPublic(roomId: string, isPublic: boolean): Promise<HideAndSeekRoomState> {
    const room = await this.requireRoom(roomId);
    const updated: HideAndSeekRoomState = { ...room, isPublic, updatedAt: Date.now() };
    await this.persistRoomState(updated);
    return updated;
  }

  async startMatch(roomId: string, requesterId: string): Promise<HideAndSeekRoomState> {
    const room = await this.requireRoom(roomId);
    if (room.ownerPlayerId !== requesterId) {
      throw new Error('Only the room host can start Hide and Seek.');
    }
    const started = assignHideAndSeekRoles(room);
    await this.persistRoomState(started);
    return started;
  }

  async advancePhase(roomId: string): Promise<HideAndSeekRoomState> {
    const room = await this.requireRoom(roomId);
    const next = advanceHideAndSeekPhase(room);
    await this.persistRoomState(next);
    return next;
  }

  async returnToLobby(roomId: string): Promise<HideAndSeekRoomState> {
    const room = await this.requireRoom(roomId);
    const next = resetToHideAndSeekLobby(room);
    await this.persistRoomState(next);
    return next;
  }

  async syncPlayerTransform(
    roomId: string,
    playerId: string,
    position: HideAndSeekVector3,
    yaw: number,
    isMoving: boolean,
  ): Promise<void> {
    try {
      const now = Date.now();
      // Map-keyed partial merge: Firestore deep-merges ONLY `playerPosMap[playerId]`
      // so concurrent players moving at the same instant never overwrite each other.
      await this.firestore.setDoc(
        `hide_and_seek_rooms/${roomId}`,
        stripDangerousKeys({
          playerPosMap: {
            [playerId]: {
              x: position.x,
              y: position.y,
              z: position.z,
              yaw,
              isMoving,
              updatedAt: now,
            },
          },
          updatedAt: now,
        }),
        true,
      );
    } catch (err) {
      reportAppError('hideAndSeek.syncPlayerTransform', err);
    }
  }

  async updatePropState(
    roomId: string,
    playerId: string,
    propKind: HideAndSeekPropKind | null,
    propRotationDeg: number,
  ): Promise<void> {
    try {
      const raw = await this.firestore.getDoc<Record<string, unknown>>(
        `hide_and_seek_rooms/${roomId}`,
      );
      if (!raw) return;
      const room = raw as unknown as HideAndSeekRoomState;
      await this.persistRoomState({
        ...room,
        players: (room.players ?? []).map((p) =>
          p.id === playerId ? { ...p, propKind, propRotationDeg } : p,
        ),
        updatedAt: Date.now(),
      });
    } catch (err) {
      reportAppError('hideAndSeek.updatePropState', err);
    }
  }

  async persistRoomState(room: HideAndSeekRoomState): Promise<void> {
    await this.firestore.setDoc(
      `hide_and_seek_rooms/${room.roomId}`,
      stripDangerousKeys(room as unknown as Record<string, unknown>),
      true,
    );
  }

  async sendEmote(roomId: string, senderId: string, emoji: string): Promise<void> {
    try {
      const room = await this.requireRoom(roomId);
      const now = Date.now();
      const activeEmotes = (room.emotes ?? []).filter((e) => e.expiresAtMs > now).slice(-8);
      activeEmotes.push({
        id: `em-${now}-${senderId}`,
        senderId,
        emoji: emoji.slice(0, 6),
        expiresAtMs: now + HIDE_AND_SEEK_CONSTANTS.emoteDurationMs,
      });
      await this.persistRoomState({ ...room, emotes: activeEmotes, updatedAt: now });
    } catch (err) {
      reportAppError('hideAndSeek.sendEmote', err);
    }
  }

  subscribeRoom(
    roomId: string,
    listener: (room: HideAndSeekRoomState | null) => void,
  ): () => void {
    return this.firestore.onDocSnapshot<Record<string, unknown>>(
      `hide_and_seek_rooms/${roomId}`,
      (data) => {
        listener(normalizeHideAndSeekRoom(data));
      },
    );
  }

  async loadSettings(): Promise<HideAndSeekSettings> {
    const storage = getStorage();
    if (!storage) return { ...this.memSettings };
    try {
      const raw = await storage.getItem(SETTINGS_KEY);
      if (!raw) return { ...this.memSettings };
      const parsed = JSON.parse(raw) as Partial<HideAndSeekSettings>;
      const merged: HideAndSeekSettings = {
        cameraSensitivity:
          typeof parsed.cameraSensitivity === 'number'
            ? Math.max(0, Math.min(100, parsed.cameraSensitivity))
            : DEFAULT_HIDE_AND_SEEK_SETTINGS.cameraSensitivity,
        bgmVolume:
          typeof parsed.bgmVolume === 'number'
            ? Math.max(0, Math.min(100, parsed.bgmVolume))
            : DEFAULT_HIDE_AND_SEEK_SETTINGS.bgmVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? Math.max(0, Math.min(100, parsed.sfxVolume))
            : DEFAULT_HIDE_AND_SEEK_SETTINGS.sfxVolume,
      };
      this.memSettings = merged;
      return merged;
    } catch {
      return { ...this.memSettings };
    }
  }

  async saveSettings(settings: HideAndSeekSettings): Promise<void> {
    this.memSettings = { ...settings };
    const storage = getStorage();
    if (!storage) return;
    try {
      await storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Non-fatal
    }
  }

  private async requireRoom(roomId: string): Promise<HideAndSeekRoomState> {
    const raw = await this.firestore.getDoc<Record<string, unknown>>(
      `hide_and_seek_rooms/${roomId}`,
    );
    if (!raw) {
      throw new Error('Hide and Seek room no longer exists.');
    }
    return raw as unknown as HideAndSeekRoomState;
  }
}
