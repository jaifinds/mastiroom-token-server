import {
  InvalidStateTransitionError,
  assertTransition,
  canTransition,
  transitionGamePhase,
} from '@/domain/stateMachine';
import type { GamePhase } from '@/types';

describe('SpyVoice Finite-State Machine', () => {
  it('allows the full valid gameplay cycle', () => {
    expect(
      transitionGamePhase('LOBBY', 'CATEGORY_VOTE', {
        playerCount: 6,
        readyCount: 6,
        isOwner: true,
      }).ok,
    ).toBe(true);
    expect(
      transitionGamePhase('CATEGORY_VOTE', 'WORD_REVEAL', { activeCategory: 'food' }).ok,
    ).toBe(true);
    expect(
      transitionGamePhase('WORD_REVEAL', 'DISCUSSION', { hasWordAssignments: true }).ok,
    ).toBe(true);
    expect(transitionGamePhase('DISCUSSION', 'PLAYER_VOTE').ok).toBe(true);
    expect(transitionGamePhase('PLAYER_VOTE', 'RESULTS').ok).toBe(true);
    expect(transitionGamePhase('RESULTS', 'NEXT_ROUND').ok).toBe(true);
    expect(transitionGamePhase('NEXT_ROUND', 'CATEGORY_VOTE').ok).toBe(true);
  });

  it('rejects skipping directly across phases', () => {
    const invalidPairs: Array<[GamePhase, GamePhase]> = [
      ['LOBBY', 'DISCUSSION'],
      ['LOBBY', 'RESULTS'],
      ['CATEGORY_VOTE', 'PLAYER_VOTE'],
      ['WORD_REVEAL', 'RESULTS'],
      ['DISCUSSION', 'RESULTS'],
      ['RESULTS', 'WORD_REVEAL'],
      ['PLAYER_VOTE', 'DISCUSSION'],
    ];

    for (const [from, to] of invalidPairs) {
      expect(canTransition(from, to)).toBe(false);
      const res = transitionGamePhase(from, to);
      expect(res.ok).toBe(false);
      expect(res.nextPhase).toBe(from);
      expect(() => assertTransition(from, to)).toThrow(InvalidStateTransitionError);
    }
  });

  it('guards LOBBY -> CATEGORY_VOTE for 3–6 ready players without manual owner gate', () => {
    // Reject fewer than 3 players
    expect(
      transitionGamePhase('LOBBY', 'CATEGORY_VOTE', { playerCount: 2, readyCount: 2 }).ok,
    ).toBe(false);

    // Reject more than 6 players
    expect(
      transitionGamePhase('LOBBY', 'CATEGORY_VOTE', { playerCount: 7, readyCount: 7 }).ok,
    ).toBe(false);

    // Reject unready players
    expect(
      transitionGamePhase('LOBBY', 'CATEGORY_VOTE', { playerCount: 3, readyCount: 2 }).ok,
    ).toBe(false);
    expect(
      transitionGamePhase('LOBBY', 'CATEGORY_VOTE', { playerCount: 6, readyCount: 4 }).ok,
    ).toBe(false);

    // Allow 3, 4, 5, and 6 ready players to auto-start regardless of owner
    for (const count of [3, 4, 5, 6]) {
      expect(
        transitionGamePhase('LOBBY', 'CATEGORY_VOTE', {
          playerCount: count,
          readyCount: count,
          isOwner: false,
        }).ok,
      ).toBe(true);
    }
  });

  it('guards CATEGORY_VOTE -> WORD_REVEAL without a winning category', () => {
    expect(
      transitionGamePhase('CATEGORY_VOTE', 'WORD_REVEAL', { activeCategory: null }).ok,
    ).toBe(false);
    expect(
      transitionGamePhase('CATEGORY_VOTE', 'WORD_REVEAL', { activeCategory: 'desi_culture' }).ok,
    ).toBe(true);
  });

  it('guards WORD_REVEAL -> DISCUSSION without assigned words', () => {
    expect(
      transitionGamePhase('WORD_REVEAL', 'DISCUSSION', { hasWordAssignments: false }).ok,
    ).toBe(false);
  });
});
