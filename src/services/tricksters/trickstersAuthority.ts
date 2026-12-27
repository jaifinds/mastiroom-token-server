import {
  advanceToFusePenalty,
  cutTrickstersFuse,
  dealTrickstersRound,
  playTrickstersCards,
  resetTrickstersMatch,
  resolveTrickstersQuestion,
} from '@/domain/trickstersCafe';
import type { TrickstersAuthoritativeEngine } from '@/services/interfaces/TrickstersAuthority';
import type { TrickstersEngineSnapshot } from '@/types/tricksters';

/**
 * Spark-plan client-coordinated Tricksters Cafe rules engine.
 * Delegates straight to pure deterministic domain functions.
 */
export class ClientCoordinatedTrickstersAuthority implements TrickstersAuthoritativeEngine {
  readonly mode = 'client_coordinated' as const;

  async dealRound(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot> {
    return dealTrickstersRound(snapshot);
  }

  async playCards(
    snapshot: TrickstersEngineSnapshot,
    playerId: string,
    cardIds: string[],
  ): Promise<TrickstersEngineSnapshot> {
    return playTrickstersCards(snapshot, playerId, cardIds);
  }

  async resolveQuestion(
    snapshot: TrickstersEngineSnapshot,
    questionerId: string,
    wasAutoQuestion: boolean,
  ): Promise<TrickstersEngineSnapshot> {
    return resolveTrickstersQuestion(snapshot, questionerId, wasAutoQuestion);
  }

  async advanceToPenalty(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot> {
    return advanceToFusePenalty(snapshot);
  }

  async cutFuse(
    snapshot: TrickstersEngineSnapshot,
    playerId: string,
    wireIndex: number,
  ): Promise<TrickstersEngineSnapshot> {
    return cutTrickstersFuse(snapshot, playerId, wireIndex);
  }

  async resetMatch(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot> {
    return resetTrickstersMatch(snapshot);
  }
}

/**
 * Ready-to-wire HTTPS server-authoritative adapter for moving secret card dealing,
 * reveal validation, and live dynamite fuse assignment onto a backend endpoint or
 * Firebase Cloud Function without altering hooks or UI components.
 */
export class RemoteHttpTrickstersAuthority implements TrickstersAuthoritativeEngine {
  readonly mode = 'remote_authoritative' as const;
  private readonly endpointUrl: string;
  private readonly getAuthToken?: () => Promise<string | null>;

  constructor(endpointUrl: string, getAuthToken?: () => Promise<string | null>) {
    this.endpointUrl = endpointUrl.replace(/\/$/, '');
    this.getAuthToken = getAuthToken;
  }

  private async postAction(
    action: string,
    payload: Record<string, unknown>,
  ): Promise<TrickstersEngineSnapshot> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.getAuthToken) {
      const token = await this.getAuthToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${this.endpointUrl}/${action}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error ?? `Tricksters authority HTTP ${res.status}`);
    }
    return (await res.json()) as TrickstersEngineSnapshot;
  }

  async dealRound(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot> {
    return this.postAction('deal-round', { roomId: snapshot.room.roomId });
  }

  async playCards(
    snapshot: TrickstersEngineSnapshot,
    playerId: string,
    cardIds: string[],
  ): Promise<TrickstersEngineSnapshot> {
    return this.postAction('play-cards', {
      roomId: snapshot.room.roomId,
      playerId,
      cardIds,
    });
  }

  async resolveQuestion(
    snapshot: TrickstersEngineSnapshot,
    questionerId: string,
    wasAutoQuestion: boolean,
  ): Promise<TrickstersEngineSnapshot> {
    return this.postAction('resolve-question', {
      roomId: snapshot.room.roomId,
      questionerId,
      wasAutoQuestion,
    });
  }

  async advanceToPenalty(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot> {
    return this.postAction('advance-penalty', { roomId: snapshot.room.roomId });
  }

  async cutFuse(
    snapshot: TrickstersEngineSnapshot,
    playerId: string,
    wireIndex: number,
  ): Promise<TrickstersEngineSnapshot> {
    return this.postAction('cut-fuse', {
      roomId: snapshot.room.roomId,
      playerId,
      wireIndex,
    });
  }

  async resetMatch(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot> {
    return this.postAction('reset-match', { roomId: snapshot.room.roomId });
  }
}
