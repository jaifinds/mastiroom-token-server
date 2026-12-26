import type { GamePhase, VoiceConnectionState } from '@/types';

/**
 * Pure domain helpers for UX polish rules (zero React Native imports so Jest tests run fast).
 */
export function isActiveMidGamePhase(phase: GamePhase): boolean {
  return (
    phase === 'CATEGORY_VOTE' ||
    phase === 'WORD_REVEAL' ||
    phase === 'DISCUSSION' ||
    phase === 'PLAYER_VOTE'
  );
}

export function computeExitPenalty(
  phase: GamePhase,
  currentBalance: number,
  penaltyCoins: number,
): { isPenaltyActive: boolean; deduction: number; balanceAfter: number } {
  const safeBalance = Math.max(0, Math.floor(Number.isFinite(currentBalance) ? currentBalance : 0));
  const isPenaltyActive = isActiveMidGamePhase(phase);
  if (!isPenaltyActive) {
    return { isPenaltyActive: false, deduction: 0, balanceAfter: safeBalance };
  }
  const deduction = Math.min(safeBalance, Math.max(0, Math.floor(penaltyCoins)));
  return {
    isPenaltyActive: true,
    deduction,
    balanceAfter: Math.max(0, safeBalance - deduction),
  };
}

export function computeCoinShortfall(
  currentBalance: number,
  requiredCoins: number,
): { sufficient: boolean; shortfall: number } {
  const bal = Math.max(0, Math.floor(Number.isFinite(currentBalance) ? currentBalance : 0));
  const req = Math.max(0, Math.floor(Number.isFinite(requiredCoins) ? requiredCoins : 0));
  return {
    sufficient: bal >= req,
    shortfall: Math.max(0, req - bal),
  };
}

export function shouldReconnectVoiceOnResume(
  connectionState: VoiceConnectionState,
  hasActiveRoom: boolean,
): boolean {
  if (!hasActiveRoom) return false;
  return connectionState === 'disconnected' || connectionState === 'error';
}
