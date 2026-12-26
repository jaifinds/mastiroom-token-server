import {
  computeCoinShortfall,
  computeExitPenalty,
  isActiveMidGamePhase,
  shouldReconnectVoiceOnResume,
} from '@/domain/voiceRecovery';

describe('UX Polish Helpers (Exit Penalty, Coin Shortfall & AppState Voice Recovery)', () => {
  it('charges 10c mid-game (floored at 0) and 0c in LOBBY / RESULTS', () => {
    expect(isActiveMidGamePhase('LOBBY')).toBe(false);
    expect(isActiveMidGamePhase('RESULTS')).toBe(false);
    expect(isActiveMidGamePhase('CATEGORY_VOTE')).toBe(true);
    expect(isActiveMidGamePhase('WORD_REVEAL')).toBe(true);
    expect(isActiveMidGamePhase('DISCUSSION')).toBe(true);
    expect(isActiveMidGamePhase('PLAYER_VOTE')).toBe(true);

    expect(computeExitPenalty('LOBBY', 25, 10)).toEqual({
      isPenaltyActive: false,
      deduction: 0,
      balanceAfter: 25,
    });
    expect(computeExitPenalty('RESULTS', 25, 10)).toEqual({
      isPenaltyActive: false,
      deduction: 0,
      balanceAfter: 25,
    });
    expect(computeExitPenalty('DISCUSSION', 25, 10)).toEqual({
      isPenaltyActive: true,
      deduction: 10,
      balanceAfter: 15,
    });
    expect(computeExitPenalty('PLAYER_VOTE', 4, 10)).toEqual({
      isPenaltyActive: true,
      deduction: 4,
      balanceAfter: 0,
    });
    expect(computeExitPenalty('CATEGORY_VOTE', 0, 10)).toEqual({
      isPenaltyActive: true,
      deduction: 0,
      balanceAfter: 0,
    });
  });

  it('computes exact coin shortfall for InsufficientCoinsModal', () => {
    expect(computeCoinShortfall(3, 10)).toEqual({ sufficient: false, shortfall: 7 });
    expect(computeCoinShortfall(0, 5)).toEqual({ sufficient: false, shortfall: 5 });
    expect(computeCoinShortfall(10, 10)).toEqual({ sufficient: true, shortfall: 0 });
    expect(computeCoinShortfall(25, 5)).toEqual({ sufficient: true, shortfall: 0 });
  });

  it('reconnects voice on foreground resume ONLY when active room socket dropped', () => {
    expect(shouldReconnectVoiceOnResume('disconnected', true)).toBe(true);
    expect(shouldReconnectVoiceOnResume('error', true)).toBe(true);
    expect(shouldReconnectVoiceOnResume('connected', true)).toBe(false);
    expect(shouldReconnectVoiceOnResume('connecting', true)).toBe(false);
    expect(shouldReconnectVoiceOnResume('reconnecting', true)).toBe(false);
    expect(shouldReconnectVoiceOnResume('idle', true)).toBe(false);
    expect(shouldReconnectVoiceOnResume('disconnected', false)).toBe(false);
  });
});
