import { EMOJI_PACK_ITEMS } from '@/domain/cosmeticStyles';
import {
  GD_CONSTANTS,
  advanceAfterRoundEnd,
  applyProgressiveHints,
  beginChoosingWord,
  canStartGuessDrawingMatch,
  createGuessDrawingPlayer,
  createGuessDrawingRoom,
  evaluateGuessSubmission,
  finishRoundToSummary,
  resetGuessDrawingToLobby,
  selectWordAndStartDrawing,
  toggleGuessDrawingReady,
  type GuessDrawingJoinProfile,
} from '@/domain/guessDrawing';
import { pickWordChoices } from '@/domain/guessDrawingWordBank';
import { pruneStaleLobbyPlayers } from '@/domain/matchPresence';
import { stripDangerousKeys } from '@/security';
import type { GuessDrawingService } from '@/services/interfaces/GuessDrawingService';
import type { FirestoreDriver } from './firebaseTypes';
import { reportAppError } from '@/services/telemetry/errorReporter';
import type {
  DrawingStroke,
  GuessDrawingFeedbackReason,
  GuessDrawingPhase,
  GuessDrawingRoomState,
  GuessDrawingRoomSummary,
  GuessDrawingWordEntry,
} from '@/types/guessDrawing';

const VALID_GD_PHASES = new Set<GuessDrawingPhase>([
  'lobby',
  'choosing_word',
  'drawing',
  'round_end',
  'game_over',
]);

function generateCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

export function normalizeGuessDrawingRoom(
  raw: Record<string, unknown> | null | undefined,
): GuessDrawingRoomState | null {
  if (!raw || typeof raw.roomId !== 'string' || !raw.roomId) return null;
  const phase: GuessDrawingPhase =
    typeof raw.phase === 'string' && VALID_GD_PHASES.has(raw.phase as GuessDrawingPhase)
      ? (raw.phase as GuessDrawingPhase)
      : 'lobby';
  return {
    roomId: raw.roomId,
    roomCode: typeof raw.roomCode === 'string' ? raw.roomCode : '',
    ownerPlayerId: typeof raw.ownerPlayerId === 'string' ? raw.ownerPlayerId : '',
    phase,
    phaseDeadlineMs: typeof raw.phaseDeadlineMs === 'number' ? raw.phaseDeadlineMs : null,
    roundNumber: typeof raw.roundNumber === 'number' ? raw.roundNumber : 0,
    turnOrderIds: Array.isArray(raw.turnOrderIds) ? (raw.turnOrderIds as string[]) : [],
    currentDrawerIndex: typeof raw.currentDrawerIndex === 'number' ? raw.currentDrawerIndex : 0,
    currentDrawerId: typeof raw.currentDrawerId === 'string' ? raw.currentDrawerId : null,
    wordLengthHint: typeof raw.wordLengthHint === 'string' ? raw.wordLengthHint : null,
    categoryHint: typeof raw.categoryHint === 'string' ? raw.categoryHint : null,
    revealedHintsCount: typeof raw.revealedHintsCount === 'number' ? raw.revealedHintsCount : 0,
    wordChoices: Array.isArray(raw.wordChoices)
      ? (raw.wordChoices as GuessDrawingWordEntry[])
      : [],
    revealedWord: typeof raw.revealedWord === 'string' ? raw.revealedWord : null,
    strokes: Array.isArray(raw.strokes) ? (raw.strokes as DrawingStroke[]) : [],
    players: Array.isArray(raw.players) ? (raw.players as GuessDrawingRoomState['players']) : [],
    messages: Array.isArray(raw.messages)
      ? (raw.messages as GuessDrawingRoomState['messages'])
      : [],
    roundSummary:
      raw.roundSummary && typeof raw.roundSummary === 'object'
        ? (raw.roundSummary as GuessDrawingRoomState['roundSummary'])
        : null,
    minPlayers: typeof raw.minPlayers === 'number' ? raw.minPlayers : GD_CONSTANTS.minPlayers,
    maxPlayers: typeof raw.maxPlayers === 'number' ? raw.maxPlayers : GD_CONSTANTS.maxPlayers,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

/**
 * Production Cloud Firestore **Guess My Drawing** service (`guess_drawing_rooms/{roomId}`).
 * - Zero fake bots or seeded rooms.
 * - Secret word stored separately under `engine/secret` and only written into public `revealedWord`
 *   when the round transitions to `round_end`.
 */
export class FirebaseGuessDrawingService implements GuessDrawingService {
  private readonly firestore: FirestoreDriver;
  private secretCache = new Map<string, GuessDrawingWordEntry>();

  constructor(firestore: FirestoreDriver) {
    this.firestore = firestore;
  }

  private async persistRoom(room: GuessDrawingRoomState): Promise<void> {
    await this.firestore.setDoc(
      `guess_drawing_rooms/${room.roomId}`,
      stripDangerousKeys(room as unknown as Record<string, unknown>),
      true,
    );
  }

  private async loadRoom(roomId: string): Promise<GuessDrawingRoomState> {
    const raw = await this.firestore.getDoc<Record<string, unknown>>(
      `guess_drawing_rooms/${roomId}`,
    );
    const normalized = normalizeGuessDrawingRoom(raw);
    if (!normalized) throw new Error('Guess My Drawing room no longer exists.');
    return normalized;
  }

  private async loadSecret(roomId: string): Promise<GuessDrawingWordEntry | null> {
    const cached = this.secretCache.get(roomId);
    if (cached) return cached;
    const raw = await this.firestore.getDoc<Record<string, unknown>>(
      `guess_drawing_rooms/${roomId}/engine/secret`,
    );
    if (!raw || typeof raw.word !== 'string') return null;
    const entry: GuessDrawingWordEntry = {
      word: raw.word,
      category: typeof raw.category === 'string' ? raw.category : 'General',
      hint1: typeof raw.hint1 === 'string' ? raw.hint1 : '',
      hint2: typeof raw.hint2 === 'string' ? raw.hint2 : '',
    };
    this.secretCache.set(roomId, entry);
    return entry;
  }

  async listOpenRooms(): Promise<GuessDrawingRoomSummary[]> {
    try {
      const docs = await this.firestore.queryCollection<Record<string, unknown>>(
        'guess_drawing_rooms',
        [{ field: 'phase', op: '==', value: 'lobby' }],
      );
      const now = Date.now();
      return docs
        .map((d) => {
          const r = normalizeGuessDrawingRoom(d.data);
          if (!r) return null;
          const kept = pruneStaleLobbyPlayers(r.players, null, now).kept;
          return {
            roomId: r.roomId,
            roomCode: r.roomCode,
            hostName: kept.find((p) => p.isOwner)?.displayName ?? kept[0]?.displayName ?? 'Host',
            playerCount: kept.length,
            maxPlayers: r.maxPlayers,
            phase: r.phase,
          };
        })
        .filter((x): x is GuessDrawingRoomSummary => Boolean(x && x.playerCount > 0 && x.playerCount < x.maxPlayers))
        .sort((a, b) => b.playerCount - a.playerCount);
    } catch (err) {
      reportAppError('guessDrawing.listOpenRooms', err);
      return [];
    }
  }

  async matchOrCreateRoom(player: GuessDrawingJoinProfile): Promise<GuessDrawingRoomState> {
    const open = await this.listOpenRooms();
    for (const candidate of open) {
      const joined = await this.joinRoomByCode(candidate.roomCode, player);
      if (joined.ok) return joined.room;
    }
    const now = Date.now();
    const code = generateCode();
    const room = createGuessDrawingRoom(`gd-${now}-${code}`, code, player, now);
    await this.persistRoom(room);
    return room;
  }

  async joinRoomByCode(
    roomCode: string,
    player: GuessDrawingJoinProfile,
  ): Promise<{ ok: true; room: GuessDrawingRoomState } | { ok: false; error: string }> {
    const clean = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4 || clean.length > 6) {
      return { ok: false, error: 'Enter a valid 4–6 character room code.' };
    }
    try {
      const docs = await this.firestore.queryCollection<Record<string, unknown>>(
        'guess_drawing_rooms',
        [{ field: 'roomCode', op: '==', value: clean }],
      );
      if (docs.length === 0) {
        return { ok: false, error: `No Guess My Drawing room found for "${clean}".` };
      }
      const room = await this.loadRoom(docs[0].id);
      const now = Date.now();
      const pruned =
        room.phase === 'lobby'
          ? pruneStaleLobbyPlayers(room.players, player.id, now).kept
          : room.players;
      const existing = pruned.find((p) => p.id === player.id);

      let nextPlayers = pruned.map((p) => (p.id === player.id ? { ...p, lastSeenAt: now } : p));
      let nextMessages = room.messages;

      if (!existing) {
        if (room.phase !== 'lobby') {
          return { ok: false, error: `Room ${clean} already started.` };
        }
        if (pruned.length >= room.maxPlayers) {
          return { ok: false, error: `Room ${clean} is full (${room.maxPlayers}/${room.maxPlayers}).` };
        }
        nextPlayers = [
          ...pruned,
          createGuessDrawingPlayer(player, pruned.length + 1, false, now),
        ];
        nextMessages = [
          ...room.messages.slice(-45),
          {
            id: `sys-${now}-join-${player.id}`,
            kind: 'system',
            text: `${player.displayName} entered the room`,
            timestamp: now,
          },
        ];
        if (nextPlayers.length === room.maxPlayers) {
          nextMessages.push({
            id: `sys-${now}-full`,
            kind: 'system',
            text: 'The room is full, please get ready!',
            timestamp: now + 1,
          });
        }
      }

      const updated: GuessDrawingRoomState = {
        ...room,
        players: nextPlayers,
        messages: nextMessages,
        updatedAt: now,
      };
      await this.persistRoom(updated);
      return { ok: true, room: updated };
    } catch (err) {
      reportAppError('guessDrawing.joinRoomByCode', err);
      return { ok: false, error: 'Unable to reach Guess My Drawing rooms.' };
    }
  }

  async leaveRoom(roomId: string, playerId: string): Promise<void> {
    try {
      const room = await this.loadRoom(roomId);
      const remaining = room.players.filter((p) => p.id !== playerId);
      if (remaining.length === 0) {
        await this.firestore.deleteDoc(`guess_drawing_rooms/${roomId}`);
        this.secretCache.delete(roomId);
        return;
      }
      const nextOwner = remaining.find((p) => p.id === room.ownerPlayerId) ?? remaining[0];
      const nextPlayers = remaining.map((p, i) => ({
        ...p,
        seatNumber: i + 1,
        isOwner: p.id === nextOwner.id,
      }));
      const nextTurnOrder = room.turnOrderIds.filter((id) => id !== playerId);
      const isMidRound =
        room.phase === 'choosing_word' ||
        room.phase === 'drawing' ||
        room.phase === 'round_end';

      let nextState: GuessDrawingRoomState = {
        ...room,
        ownerPlayerId: nextOwner.id,
        players: nextPlayers,
        turnOrderIds: nextTurnOrder,
        updatedAt: Date.now(),
      };

      // Never freeze an active round if the drawer or too many players depart
      const activeRemaining = nextPlayers.filter((p) => !p.isSpectating);
      if (isMidRound && activeRemaining.length < room.minPlayers) {
        this.secretCache.delete(roomId);
        nextState = {
          ...nextState,
          phase: 'game_over',
          phaseDeadlineMs: null,
          currentDrawerId: null,
          messages: [
            ...nextState.messages.slice(-45),
            {
              id: `sys-${Date.now()}-end-depart`,
              kind: 'system',
              text: 'Not enough players left — match ended.',
              timestamp: Date.now(),
            },
          ],
        };
      } else if (
        (room.phase === 'choosing_word' || room.phase === 'drawing') &&
        room.currentDrawerId === playerId
      ) {
        this.secretCache.delete(roomId);
        const nextIdx = Math.min(room.currentDrawerIndex, Math.max(0, nextTurnOrder.length - 1));
        nextState =
          nextTurnOrder.length >= room.minPlayers
            ? beginChoosingWord(nextState, nextIdx, pickWordChoices())
            : {
                ...nextState,
                phase: 'game_over',
                phaseDeadlineMs: null,
                currentDrawerId: null,
              };
      }

      await this.persistRoom(nextState);
    } catch (err) {
      reportAppError('guessDrawing.leaveRoom', err);
    }
  }

  async sendHeartbeat(roomId: string, playerId: string): Promise<void> {
    try {
      const room = await this.loadRoom(roomId);
      const now = Date.now();
      const stamped = room.players.map((p) =>
        p.id === playerId ? { ...p, lastSeenAt: now } : p,
      );
      const nextPlayers =
        room.phase === 'lobby' ? pruneStaleLobbyPlayers(stamped, playerId, now).kept : stamped;
      const nextOwner = nextPlayers.find((p) => p.id === room.ownerPlayerId) ?? nextPlayers[0];
      await this.persistRoom({
        ...room,
        ownerPlayerId: nextOwner?.id ?? room.ownerPlayerId,
        players: nextPlayers.map((p, i) => ({
          ...p,
          seatNumber: i + 1,
          isOwner: nextOwner ? p.id === nextOwner.id : p.isOwner,
        })),
        updatedAt: now,
      });
    } catch (err) {
      reportAppError('guessDrawing.sendHeartbeat', err);
    }
  }

  async fetchRoomForRejoin(roomId: string): Promise<GuessDrawingRoomState | null> {
    try {
      const raw = await this.firestore.getDoc<Record<string, unknown>>(
        `guess_drawing_rooms/${roomId}`,
      );
      return normalizeGuessDrawingRoom(raw);
    } catch (err) {
      reportAppError('guessDrawing.fetchRoomForRejoin', err);
      return null;
    }
  }

  async toggleReady(roomId: string, playerId: string): Promise<GuessDrawingRoomState> {
    const room = await this.loadRoom(roomId);
    const next = toggleGuessDrawingReady(room, playerId);
    await this.persistRoom(next);
    if (canStartGuessDrawingMatch(next)) {
      return this.startMatch(roomId);
    }
    return next;
  }

  async toggleSpectate(roomId: string, playerId: string): Promise<GuessDrawingRoomState> {
    const room = await this.loadRoom(roomId);
    if (
      (room.phase === 'choosing_word' || room.phase === 'drawing') &&
      room.currentDrawerId === playerId
    ) {
      return room;
    }
    const next: GuessDrawingRoomState = {
      ...room,
      players: room.players.map((p) =>
        p.id === playerId ? { ...p, isSpectating: !p.isSpectating, isReady: false } : p,
      ),
      updatedAt: Date.now(),
    };
    await this.persistRoom(next);
    return next;
  }

  async startMatch(roomId: string): Promise<GuessDrawingRoomState> {
    const room = await this.loadRoom(roomId);
    if (room.phase !== 'lobby') return room;
    const started = beginChoosingWord(room, 0, pickWordChoices());
    await this.persistRoom(started);
    return started;
  }

  async refreshWordChoices(roomId: string): Promise<GuessDrawingRoomState> {
    const room = await this.loadRoom(roomId);
    const exclude = new Set(room.wordChoices.map((w) => w.word.toLowerCase()));
    const next: GuessDrawingRoomState = {
      ...room,
      wordChoices: pickWordChoices(undefined, exclude),
      updatedAt: Date.now(),
    };
    await this.persistRoom(next);
    return next;
  }

  async selectWord(
    roomId: string,
    drawerId: string,
    entry: GuessDrawingWordEntry,
  ): Promise<GuessDrawingRoomState> {
    const room = await this.loadRoom(roomId);
    const next = selectWordAndStartDrawing(room, drawerId, entry);
    this.secretCache.set(roomId, entry);
    await this.firestore.setDoc(
      `guess_drawing_rooms/${roomId}/engine/secret`,
      stripDangerousKeys(entry as unknown as Record<string, unknown>),
      false,
    );
    await this.persistRoom(next);
    return next;
  }

  async pushStrokes(roomId: string, strokes: DrawingStroke[]): Promise<void> {
    try {
      const room = await this.loadRoom(roomId);
      if (room.phase !== 'drawing') return;
      const bounded = strokes.slice(-GD_CONSTANTS.canvasMaxStrokes).map((s) => ({
        ...s,
        points: s.points.slice(-GD_CONSTANTS.canvasMaxPointsPerStroke),
      }));
      // Partial merge write so rapid strokes NEVER clobber concurrent guesses, scores, or phase transitions
      await this.firestore.setDoc(
        `guess_drawing_rooms/${roomId}`,
        stripDangerousKeys({
          strokes: bounded,
          updatedAt: Date.now(),
        }),
        true,
      );
    } catch (err) {
      reportAppError('guessDrawing.pushStrokes', err);
    }
  }

  async fetchSecretWordForDrawer(roomId: string, playerId: string): Promise<string | null> {
    try {
      const room = await this.loadRoom(roomId);
      if (room.phase !== 'drawing' || room.currentDrawerId !== playerId) return null;
      const secret = await this.loadSecret(roomId);
      return secret?.word ?? null;
    } catch (err) {
      reportAppError('guessDrawing.fetchSecretWordForDrawer', err);
      return null;
    }
  }

  async submitGuess(
    roomId: string,
    playerId: string,
    text: string,
  ): Promise<{ outcome: string; room: GuessDrawingRoomState; pointsEarned: number }> {
    const room = await this.loadRoom(roomId);
    const secret = await this.loadSecret(roomId);
    const res = evaluateGuessSubmission(room, secret?.word ?? '', playerId, text);
    if (res.outcome !== 'blocked_drawer_leak' && res.outcome !== 'ignored') {
      await this.persistRoom(res.room);
    }
    return { outcome: res.outcome, room: res.room, pointsEarned: res.pointsEarned };
  }

  async checkHints(roomId: string, secondsLeft: number): Promise<void> {
    try {
      const room = await this.loadRoom(roomId);
      const secret = await this.loadSecret(roomId);
      if (!secret) return;
      const updated = applyProgressiveHints(room, secret, secondsLeft);
      if (updated !== room) await this.persistRoom(updated);
    } catch (err) {
      reportAppError('guessDrawing.checkHints', err);
    }
  }

  async finishRound(roomId: string): Promise<GuessDrawingRoomState> {
    const room = await this.loadRoom(roomId);
    if (room.phase !== 'drawing') return room;
    const secret = await this.loadSecret(roomId);
    const done = finishRoundToSummary(room, secret?.word ?? 'Mystery', room.strokes);
    await this.persistRoom(done);
    return done;
  }

  async advanceRound(roomId: string): Promise<GuessDrawingRoomState> {
    const room = await this.loadRoom(roomId);
    if (room.phase !== 'round_end') return room;
    const next = advanceAfterRoundEnd(room);
    this.secretCache.delete(roomId);
    await this.persistRoom(next);
    return next;
  }

  async returnToLobby(roomId: string): Promise<GuessDrawingRoomState> {
    const room = await this.loadRoom(roomId);
    this.secretCache.delete(roomId);
    const reset = resetGuessDrawingToLobby(room);
    await this.persistRoom(reset);
    return reset;
  }

  async likeRoundDrawing(roomId: string, playerId: string): Promise<void> {
    try {
      const room = await this.loadRoom(roomId);
      if (!room.roundSummary || room.roundSummary.likedByPlayerIds.includes(playerId)) return;
      await this.persistRoom({
        ...room,
        roundSummary: {
          ...room.roundSummary,
          likesCount: room.roundSummary.likesCount + 1,
          likedByPlayerIds: [...room.roundSummary.likedByPlayerIds, playerId],
        },
        updatedAt: Date.now(),
      });
    } catch (err) {
      reportAppError('guessDrawing.likeRoundDrawing', err);
    }
  }

  async sendRoundGift(
    roomId: string,
    senderId: string,
    senderName: string,
    coins: number,
  ): Promise<void> {
    try {
      const room = await this.loadRoom(roomId);
      if (!room.roundSummary) return;
      const now = Date.now();
      await this.persistRoom({
        ...room,
        roundSummary: {
          ...room.roundSummary,
          gifts: [
            ...room.roundSummary.gifts.slice(-10),
            { id: `gift-${now}-${senderId}`, senderId, senderName, coins, timestamp: now },
          ],
        },
        updatedAt: now,
      });
    } catch (err) {
      reportAppError('guessDrawing.sendRoundGift', err);
    }
  }

  async submitWordFeedback(
    roomId: string,
    playerId: string,
    word: string,
    reasons: GuessDrawingFeedbackReason[],
  ): Promise<void> {
    const now = Date.now();
    await this.firestore.setDoc(
      `guess_drawing_rooms/${roomId}/feedback/${now}-${playerId}`,
      {
        playerId,
        word,
        reasons,
        createdAt: now,
      },
      false,
    );
  }

  async sendReaction(roomId: string, playerId: string, emoji: string): Promise<void> {
    const allowed = new Set<string>([
      '❤️',
      ...EMOJI_PACK_ITEMS['ep-starter'],
      ...EMOJI_PACK_ITEMS['ep-hype'],
      ...EMOJI_PACK_ITEMS['ep-royal'],
    ]);
    if (!allowed.has(emoji)) return;
    try {
      const room = await this.loadRoom(roomId);
      const sender = room.players.find((p) => p.id === playerId);
      if (!sender) return;
      const now = Date.now();
      await this.persistRoom({
        ...room,
        messages: [
          ...room.messages.slice(-45),
          {
            id: `rx-${now}-${playerId}`,
            kind: 'guess',
            senderId: playerId,
            senderName: sender.displayName,
            text: emoji,
            timestamp: now,
          },
        ],
        updatedAt: now,
      });
    } catch (err) {
      reportAppError('guessDrawing.sendReaction', err);
    }
  }

  subscribeRoom(
    roomId: string,
    listener: (room: GuessDrawingRoomState | null) => void,
  ): () => void {
    return this.firestore.onDocSnapshot<Record<string, unknown>>(
      `guess_drawing_rooms/${roomId}`,
      (data) => {
        listener(normalizeGuessDrawingRoom(data));
      },
    );
  }
}
