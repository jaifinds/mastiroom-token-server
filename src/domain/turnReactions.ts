import { ECONOMY_CONFIG } from '@/constants/economy';

export type TurnReactionKind = 'egg' | 'rose';

export const TURN_REACTION_TTL_MS = 4_500;

export const TURN_REACTION_COSTS: Record<TurnReactionKind, number> = {
  egg: ECONOMY_CONFIG.eggActionCost,
  rose: ECONOMY_CONFIG.roseActionCost,
};

export interface TurnReactionEvent {
  id: string;
  kind: TurnReactionKind;
  senderId: string;
  senderName: string;
  targetId: string;
  targetName: string;
  noticeText: string;
  createdAt: number;
  expiresAtMs: number;
}

export function formatTurnReactionNotice(
  kind: TurnReactionKind,
  senderName: string,
  targetName: string,
): string {
  const safeSender = senderName.trim() || 'Player';
  const safeTarget = targetName.trim() || 'Player';
  return kind === 'egg'
    ? `${safeSender} threw an egg on ${safeTarget}`
    : `${safeSender} sent a rose to ${safeTarget}`;
}

export function createTurnReactionEvent(
  kind: TurnReactionKind,
  sender: { id: string; displayName: string },
  target: { id: string; displayName: string },
  nowMs: number = Date.now(),
): TurnReactionEvent {
  return {
    id: `trx-${kind}-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    kind,
    senderId: sender.id,
    senderName: sender.displayName,
    targetId: target.id,
    targetName: target.displayName,
    noticeText: formatTurnReactionNotice(kind, sender.displayName, target.displayName),
    createdAt: nowMs,
    expiresAtMs: nowMs + TURN_REACTION_TTL_MS,
  };
}

export function pruneExpiredReactions(
  events: readonly TurnReactionEvent[],
  nowMs: number = Date.now(),
): TurnReactionEvent[] {
  return events.filter((ev) => ev.expiresAtMs > nowMs);
}
