import {
  CATEGORIES,
  ECONOMY_CONFIG,
  GAME_TIMERS,
  WORD_BANK,
  XP_CONFIG,
  createEmptyCategoryVoteCounts,
} from '@/constants';
import {
  assertTransition,
  countCategoryVotes,
  resolveWinningCategory,
  tallyPlayerVotes,
} from '@/domain';
import type { GameEngineService, GameRoomService } from '@/services/interfaces';
import type {
  CategoryId,
  PrivatePlayerState,
  RevealedPlayerWord,
  RoomPublicState,
  RoomTurnState,
  RoundResults,
  RoundVoteSummary,
  WordPair,
} from '@/types';

interface RoomRoundSecret {
  roundNumber: number;
  categoryId: CategoryId;
  wordPair: WordPair;
  spyPlayerId: string;
  isWordlessSpy: boolean;
  assignments: Record<string, string | null>; // playerId -> word (null for Wordless Spy)
  categoryVotes: Record<string, CategoryId>;
  playerVotes: Record<string, string>;
}

/**
 * Authoritative local mock GameEngineService.
 *
 * SECURITY ARCHITECTURE:
 * - All secret words, word pairs, and spyPlayerId live ONLY inside private `#secrets` map.
 * - GameRoomService (public broadcast state) NEVER receives words or spy identity
 *   until `finalizePlayerVote` transitions the FSM to RESULTS.
 * - `getPrivateState(roomId, playerId)` returns ONLY that player's assigned word and
 *   NEVER reveals `isSpy`, ensuring blind spy gameplay.
 * - Supports 3–6 player rooms (owner start control) and turn-by-turn speaking phase.
 */
export class MockGameEngineService implements GameEngineService {
  readonly #secrets = new Map<string, RoomRoundSecret>();
  private readonly roomService: GameRoomService;
  private readonly rng: () => number;
  private extraWordPairs: WordPair[] = [];

  constructor(roomService: GameRoomService, rng: () => number = Math.random) {
    this.roomService = roomService;
    this.rng = rng;
  }

  setExtraWordPairs(pairs: WordPair[]): void {
    this.extraWordPairs = pairs.slice();
  }

  private getOrCreateCategoryVotes(roomId: string): Record<string, CategoryId> {
    const existing = this.#secrets.get(roomId);
    if (existing) {
      return existing.categoryVotes;
    }
    const stub: RoomRoundSecret = {
      roundNumber: this.roomService.getRoomState(roomId)?.roundNumber ?? 1,
      categoryId: CATEGORIES[0].id,
      wordPair: WORD_BANK.food[0],
      spyPlayerId: '',
      isWordlessSpy: Boolean(this.roomService.getRoomState(roomId)?.isWordlessSpy),
      assignments: {},
      categoryVotes: {},
      playerVotes: {},
    };
    this.#secrets.set(roomId, stub);
    return stub.categoryVotes;
  }

  async startCategoryVote(roomId: string, _requesterId?: string): Promise<RoomPublicState> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }

    const readyCount = current.players.filter((p) => p.isReady).length;
    const nextPhase = assertTransition(current.phase, 'CATEGORY_VOTE', {
      playerCount: current.players.length,
      readyCount,
    });

    const categoryVotes: Record<string, CategoryId> = {};
    for (const player of current.players) {
      if (player.isBot) {
        const pick = CATEGORIES[Math.floor(this.rng() * CATEGORIES.length)].id;
        categoryVotes[player.id] = pick;
      }
    }

    this.#secrets.set(roomId, {
      roundNumber: current.roundNumber,
      categoryId: CATEGORIES[0].id,
      wordPair: WORD_BANK.food[0],
      spyPlayerId: '',
      isWordlessSpy: Boolean(current.isWordlessSpy),
      assignments: {},
      categoryVotes,
      playerVotes: {},
    });

    const initialCounts = countCategoryVotes(categoryVotes);
    const deadlineMs = Date.now() + GAME_TIMERS.categoryVoteSeconds * 1000;

    return this.roomService.updateRoomInternal(roomId, (room) => ({
      ...room,
      phase: nextPhase,
      activeCategory: null,
      categoryVoteCounts: initialCounts,
      phaseDeadlineMs: deadlineMs,
      turnState: null,
      results: null,
      players: room.players.map((p) => ({
        ...p,
        hasVotedCategory: Boolean(categoryVotes[p.id]),
        hasVotedPlayer: false,
      })),
      eventLog: [
        ...room.eventLog.slice(-39),
        {
          id: `log-${Date.now()}-cat`,
          timestamp: Date.now(),
          kind: 'phase',
          message: `Category vote started (${room.players.length} players)! ${GAME_TIMERS.categoryVoteSeconds}s left.`,
        },
      ],
    }));
  }

  async castCategoryVote(
    roomId: string,
    playerId: string,
    categoryId: CategoryId,
  ): Promise<RoomPublicState> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }
    if (current.phase !== 'CATEGORY_VOTE') {
      throw new Error(`Cannot vote for a category during ${current.phase}.`);
    }

    const votes = this.getOrCreateCategoryVotes(roomId);
    if (votes[playerId]) {
      return current;
    }

    votes[playerId] = categoryId;
    const updatedCounts = countCategoryVotes(votes);

    const updatedRoom = this.roomService.updateRoomInternal(roomId, (room) => ({
      ...room,
      categoryVoteCounts: updatedCounts,
      players: room.players.map((p) =>
        p.id === playerId ? { ...p, hasVotedCategory: true } : p,
      ),
    }));

    // 6s is a MAX timer, not a forced wait: finalize instantly once every player has picked.
    const everyoneVoted = updatedRoom.players.every((p) => Boolean(votes[p.id]));
    if (everyoneVoted) {
      const { room: finalizedRoom } = await this.finalizeCategoryVote(roomId);
      return finalizedRoom;
    }

    return updatedRoom;
  }

  async finalizeCategoryVote(roomId: string): Promise<{
    room: RoomPublicState;
    winningCategory: CategoryId;
  }> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }

    const secret = this.#secrets.get(roomId);
    const counts = countCategoryVotes(secret?.categoryVotes ?? {});
    const tieIndex = Math.floor(this.rng() * CATEGORIES.length);
    const winningCategory = resolveWinningCategory(counts, tieIndex);

    const nextPhase = assertTransition(current.phase, 'WORD_REVEAL', {
      activeCategory: winningCategory,
    });

    const approvedForCategory = this.extraWordPairs.filter(
      (w) => w.categoryId === winningCategory,
    );
    const bank = [...WORD_BANK[winningCategory], ...approvedForCategory];
    const wordPair = bank[Math.floor(this.rng() * bank.length)];
    const spyIndex = Math.floor(this.rng() * current.players.length);
    const spyPlayerId = current.players[spyIndex].id;

    const isWordlessSpy = Boolean(current.isWordlessSpy);
    const assignments: Record<string, string | null> = {};
    for (const player of current.players) {
      if (player.id === spyPlayerId) {
        assignments[player.id] = isWordlessSpy ? null : wordPair.spyWord;
      } else {
        assignments[player.id] = wordPair.civilianWord;
      }
    }

    this.#secrets.set(roomId, {
      roundNumber: current.roundNumber,
      categoryId: winningCategory,
      wordPair,
      spyPlayerId,
      isWordlessSpy,
      assignments,
      categoryVotes: secret?.categoryVotes ?? {},
      playerVotes: {},
    });

    const catLabel = CATEGORIES.find((c) => c.id === winningCategory)?.label ?? winningCategory;
    const deadlineMs = Date.now() + GAME_TIMERS.wordRevealSeconds * 1000;

    const room = this.roomService.updateRoomInternal(roomId, (r) => ({
      ...r,
      phase: nextPhase,
      activeCategory: winningCategory,
      categoryVoteCounts: counts,
      phaseDeadlineMs: deadlineMs,
      turnState: null,
      eventLog: [
        ...r.eventLog.slice(-39),
        {
          id: `log-${Date.now()}-win`,
          timestamp: Date.now(),
          kind: 'phase',
          message: `Category locked: ${catLabel}. Check your private word!`,
        },
      ],
    }));

    return { room, winningCategory };
  }

  /**
   * Returns ONLY the requesting player's secret word.
   * Intentionally omits `isSpy`, other players' words, and `wordPair`.
   */
  getPrivateState(roomId: string, playerId: string): PrivatePlayerState | null {
    const secret = this.#secrets.get(roomId);
    if (!secret) return null;
    if (!(playerId in secret.assignments)) return null;

    return {
      roomId,
      roundNumber: secret.roundNumber,
      playerId,
      categoryId: secret.categoryId,
      assignedWord: secret.assignments[playerId],
    };
  }

  /**
   * Begins the structured turn-by-turn speaking phase inside DISCUSSION.
   */
  async beginDiscussion(roomId: string): Promise<RoomPublicState> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }

    const secret = this.#secrets.get(roomId);
    const hasWordAssignments = Boolean(secret && Object.keys(secret.assignments).length === current.players.length);
    const nextPhase = assertTransition(current.phase, 'DISCUSSION', { hasWordAssignments });

    const orderedPlayers = [...current.players].sort((a, b) => a.seatIndex - b.seatIndex);
    // Randomly select the starting player index on each match/round (synced via turnState)
    const startIdx =
      orderedPlayers.length > 0
        ? Math.floor(this.rng() * orderedPlayers.length) % orderedPlayers.length
        : 0;
    const rotatedPlayers = [
      ...orderedPlayers.slice(startIdx),
      ...orderedPlayers.slice(0, startIdx),
    ];
    const turnOrderPlayerIds = rotatedPlayers.map((p) => p.id);
    const firstSpeaker = rotatedPlayers[0];
    const turnDeadlineMs = Date.now() + GAME_TIMERS.speakerTurnSeconds * 1000;

    const turnState: RoomTurnState = {
      turnOrderPlayerIds,
      firstSpeakerPlayerId: firstSpeaker?.id ?? null,
      currentTurnIndex: 0,
      activeSpeakerPlayerId: firstSpeaker?.id ?? null,
      completedTurnPlayerIds: [],
      turnDurationSeconds: GAME_TIMERS.speakerTurnSeconds,
      turnDeadlineMs,
    };

    return this.roomService.updateRoomInternal(roomId, (r) => ({
      ...r,
      phase: nextPhase,
      phaseDeadlineMs: turnDeadlineMs,
      turnState,
      players: r.players.map((p) => ({
        ...p,
        isSpeaking: p.id === turnState.activeSpeakerPlayerId,
      })),
      eventLog: [
        ...r.eventLog.slice(-39),
        {
          id: `log-${Date.now()}-disc`,
          timestamp: Date.now(),
          kind: 'turn',
          message: `Turn 1/${turnOrderPlayerIds.length}: ${firstSpeaker?.displayName ?? 'Player'} is speaking now.`,
        },
      ],
    }));
  }

  /**
   * Advances cleanly to the next player's speaking turn, resetting the turn timer.
   * STRICT SPEAKER OWNERSHIP:
   * - Only the active speaker (`requesterId === turnState.activeSpeakerPlayerId`) can end their turn manually.
   * - Room owners and other players are strictly rejected.
   * - Automated advancement is permitted ONLY when `options.fromTimer === true` and the speaking timer has expired.
   */
  async advanceSpeakerTurn(
    roomId: string,
    requesterId?: string,
    options?: { fromTimer?: boolean },
  ): Promise<RoomPublicState> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }
    if (current.phase !== 'DISCUSSION' || !current.turnState) {
      throw new Error(`Cannot advance speaker turn during ${current.phase}.`);
    }

    const { turnState } = current;
    const isActiveSpeaker =
      Boolean(requesterId) && requesterId === turnState.activeSpeakerPlayerId;
    const isTimerExpired =
      Boolean(options?.fromTimer) && Date.now() >= turnState.turnDeadlineMs - 500;

    if (!isActiveSpeaker && !isTimerExpired) {
      throw new Error(
        options?.fromTimer
          ? 'Speaking turn timer has not expired yet.'
          : 'Only the active speaker can end this turn.',
      );
    }

    const completed = turnState.activeSpeakerPlayerId
      ? Array.from(new Set([...turnState.completedTurnPlayerIds, turnState.activeSpeakerPlayerId]))
      : [...turnState.completedTurnPlayerIds];

    const nextIndex = turnState.currentTurnIndex + 1;

    // All players finished speaking -> transition smoothly to Player Voting
    if (nextIndex >= turnState.turnOrderPlayerIds.length) {
      return this.beginPlayerVote(roomId);
    }

    const nextSpeakerId = turnState.turnOrderPlayerIds[nextIndex];
    const nextSpeaker = current.players.find((p) => p.id === nextSpeakerId);
    const nextDeadlineMs = Date.now() + turnState.turnDurationSeconds * 1000;

    const updatedTurnState: RoomTurnState = {
      ...turnState,
      currentTurnIndex: nextIndex,
      activeSpeakerPlayerId: nextSpeakerId,
      completedTurnPlayerIds: completed,
      turnDeadlineMs: nextDeadlineMs,
    };

    return this.roomService.updateRoomInternal(roomId, (r) => ({
      ...r,
      phaseDeadlineMs: nextDeadlineMs,
      turnState: updatedTurnState,
      players: r.players.map((p) => ({
        ...p,
        isSpeaking: p.id === nextSpeakerId,
      })),
      eventLog: [
        ...r.eventLog.slice(-39),
        {
          id: `log-${Date.now()}-turn-${nextIndex}`,
          timestamp: Date.now(),
          kind: 'turn',
          message: `Turn ${nextIndex + 1}/${updatedTurnState.turnOrderPlayerIds.length}: ${nextSpeaker?.displayName ?? 'Player'} is speaking now.`,
        },
      ],
    }));
  }

  async beginPlayerVote(roomId: string): Promise<RoomPublicState> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }

    const nextPhase = assertTransition(current.phase, 'PLAYER_VOTE');

    const secret = this.#secrets.get(roomId);
    if (secret) {
      secret.playerVotes = {};
    }

    return this.roomService.updateRoomInternal(roomId, (r) => ({
      ...r,
      phase: nextPhase,
      phaseDeadlineMs: Date.now() + GAME_TIMERS.playerVoteSeconds * 1000,
      turnState: null,
      players: r.players.map((p) => ({ ...p, hasVotedPlayer: false, isSpeaking: false })),
      eventLog: [
        ...r.eventLog.slice(-39),
        {
          id: `log-${Date.now()}-vote`,
          timestamp: Date.now(),
          kind: 'vote',
          message: 'All turns finished! Tap a suspect and press Confirm Vote.',
        },
      ],
    }));
  }

  async castPlayerVote(
    roomId: string,
    voterId: string,
    targetId: string,
  ): Promise<RoomPublicState> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }
    if (current.phase !== 'PLAYER_VOTE') {
      throw new Error(`Cannot cast player vote during ${current.phase}.`);
    }
    if (voterId === targetId) {
      throw new Error('Players cannot vote for themselves.');
    }

    const validTarget = current.players.some((p) => p.id === targetId);
    if (!validTarget) {
      throw new Error('Selected vote target is not in this room.');
    }

    const secret = this.#secrets.get(roomId);
    if (!secret) {
      throw new Error('Missing authoritative round state.');
    }

    if (secret.playerVotes[voterId]) {
      return current;
    }

    secret.playerVotes[voterId] = targetId;

    const voter = current.players.find((p) => p.id === voterId);
    return this.roomService.updateRoomInternal(roomId, (r) => ({
      ...r,
      players: r.players.map((p) =>
        p.id === voterId ? { ...p, hasVotedPlayer: true } : p,
      ),
      eventLog: [
        ...r.eventLog.slice(-39),
        {
          id: `log-${Date.now()}-v-${voterId}`,
          timestamp: Date.now(),
          kind: 'vote',
          message: `${voter?.displayName ?? 'Player'} locked in their vote.`,
        },
      ],
    }));
  }

  async finalizePlayerVote(
    roomId: string,
    localPlayerId: string,
  ): Promise<{ room: RoomPublicState; results: RoundResults }> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }

    const secret = this.#secrets.get(roomId);
    if (!secret) {
      throw new Error('Missing authoritative round state.');
    }

    for (const bot of current.players) {
      if (bot.isBot && !secret.playerVotes[bot.id]) {
        const candidates = current.players.filter((p) => p.id !== bot.id);
        const voteSpyChance = this.rng() < 0.42;
        if (voteSpyChance && secret.spyPlayerId !== bot.id) {
          secret.playerVotes[bot.id] = secret.spyPlayerId;
        } else {
          const pick = candidates[Math.floor(this.rng() * candidates.length)];
          secret.playerVotes[bot.id] = pick.id;
        }
      }
    }

    const tally = tallyPlayerVotes(secret.playerVotes);
    const spyCaught = !tally.isTie && tally.eliminatedPlayerId === secret.spyPlayerId;

    const playerById = new Map(current.players.map((p) => [p.id, p]));
    const spyPlayer = playerById.get(secret.spyPlayerId);
    const eliminatedPlayer = tally.eliminatedPlayerId
      ? playerById.get(tally.eliminatedPlayerId) ?? null
      : null;

    const votes: RoundVoteSummary[] = Object.entries(secret.playerVotes).map(
      ([voterId, targetId]) => ({
        voterId,
        voterName: playerById.get(voterId)?.displayName ?? 'Unknown',
        targetId,
        targetName: playerById.get(targetId)?.displayName ?? 'Unknown',
      }),
    );

    const isRanked = current.mode === 'ranked';
    const playerReveals: RevealedPlayerWord[] = current.players.map((p) => {
      const isSpy = p.id === secret.spyPlayerId;
      // Strict 2x win payout, 0 coins on loss (zero consolation/refund)
      let coinReward = 0;
      if (spyCaught && !isSpy) {
        coinReward = isRanked
          ? ECONOMY_CONFIG.rankedCivilianWinReward
          : ECONOMY_CONFIG.quickCivilianWinReward;
      } else if (!spyCaught && isSpy) {
        coinReward = isRanked
          ? ECONOMY_CONFIG.rankedSpyWinReward
          : ECONOMY_CONFIG.quickSpyWinReward;
      }
      return {
        playerId: p.id,
        displayName: p.displayName,
        avatarId: p.avatarId,
        word: secret.assignments[p.id] ?? 'BLANK (No Word)',
        isSpy,
        votesReceived: tally.counts[p.id] ?? 0,
        coinReward,
      };
    });

    const localReveal = playerReveals.find((r) => r.playerId === localPlayerId);
    const localIsSpy = localPlayerId === secret.spyPlayerId;
    const localPlayerWon = spyCaught ? !localIsSpy : localIsSpy;

    const localPlayerXpEarned =
      XP_CONFIG.roundCompleteXp +
      (localPlayerWon
        ? localIsSpy
          ? XP_CONFIG.spyWinBonusXp
          : XP_CONFIG.civilianWinBonusXp
        : 0);

    const results: RoundResults = {
      roundNumber: secret.roundNumber,
      categoryId: secret.categoryId,
      spyPlayerId: secret.spyPlayerId,
      spyPlayerName: spyPlayer?.displayName ?? 'Unknown',
      spyCaught,
      eliminatedPlayerId: eliminatedPlayer?.id ?? null,
      eliminatedPlayerName: eliminatedPlayer?.displayName ?? null,
      civilianWord: secret.wordPair.civilianWord,
      spyWord: secret.isWordlessSpy ? 'BLANK (No Word)' : secret.wordPair.spyWord,
      isWordlessSpy: secret.isWordlessSpy,
      isTie: tally.isTie,
      votes,
      playerReveals,
      localPlayerReward: localReveal?.coinReward ?? 0,
      localPlayerWon,
      localPlayerXpEarned,
    };

    const nextPhase = assertTransition(current.phase, 'RESULTS');

    const room = this.roomService.updateRoomInternal(roomId, (r) => ({
      ...r,
      phase: nextPhase,
      phaseDeadlineMs: null,
      turnState: null,
      results,
      players: r.players.map((p) => ({
        ...p,
        hasVotedPlayer: Boolean(secret.playerVotes[p.id]),
        isSpeaking: false,
      })),
      eventLog: [
        ...r.eventLog.slice(-39),
        {
          id: `log-${Date.now()}-res`,
          timestamp: Date.now(),
          kind: 'phase',
          message: `Round ${secret.roundNumber} ended. ${
            spyCaught
              ? `${results.spyPlayerName} was caught!`
              : `Spy ${results.spyPlayerName} escaped!`
          }`,
        },
      ],
    }));

    return { room, results };
  }

  async prepareNextRound(roomId: string): Promise<RoomPublicState> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }

    const nextRoundPhase = assertTransition(current.phase, 'NEXT_ROUND');
    this.#secrets.delete(roomId);

    this.roomService.updateRoomInternal(roomId, (r) => ({
      ...r,
      phase: nextRoundPhase,
      roundNumber: r.roundNumber + 1,
      activeCategory: null,
      categoryVoteCounts: createEmptyCategoryVoteCounts(),
      phaseDeadlineMs: null,
      turnState: null,
      results: null,
      players: r.players.map((p) => ({
        ...p,
        hasVotedCategory: false,
        hasVotedPlayer: false,
        isReady: true,
      })),
    }));

    return this.startCategoryVote(roomId, current.ownerPlayerId);
  }

  async returnToLobby(roomId: string): Promise<RoomPublicState> {
    const current = this.roomService.getRoomState(roomId);
    if (!current) {
      throw new Error(`Room ${roomId} not found.`);
    }

    const nextPhase = assertTransition(current.phase, 'LOBBY');
    this.#secrets.delete(roomId);

    return this.roomService.updateRoomInternal(roomId, (r) => ({
      ...r,
      phase: nextPhase,
      activeCategory: null,
      categoryVoteCounts: createEmptyCategoryVoteCounts(),
      phaseDeadlineMs: null,
      turnState: null,
      results: null,
      players: r.players.map((p) => ({
        ...p,
        isReady: p.isBot,
        hasVotedCategory: false,
        hasVotedPlayer: false,
        isSpeaking: false,
      })),
      eventLog: [
        ...r.eventLog.slice(-39),
        {
          id: `log-${Date.now()}-lobby`,
          timestamp: Date.now(),
          kind: 'system',
          message: 'Returned to Lobby. Tap Ready when everyone is set!',
        },
      ],
    }));
  }

  clearRoomSecrets(roomId: string): void {
    this.#secrets.delete(roomId);
  }
}
