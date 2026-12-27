import type { TrickstersEngineSnapshot } from '@/types/tricksters';

/**
 * Clean server-authoritative boundary for Tricksters Cafe round resolution.
 *
 * - Default on Firebase Spark free plan: `ClientCoordinatedTrickstersAuthority`
 *   (executes pure deterministic rules locally inside `FirebaseTrickstersCafeService`).
 * - Future Blaze / Cloud Functions / HTTPS backend: plug `RemoteHttpTrickstersAuthority`
 *   into `FirebaseTrickstersCafeService` with zero changes to `useTrickstersCafe` or UI.
 */
export interface TrickstersAuthoritativeEngine {
  readonly mode: 'client_coordinated' | 'remote_authoritative';
  dealRound(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot>;
  playCards(
    snapshot: TrickstersEngineSnapshot,
    playerId: string,
    cardIds: string[],
  ): Promise<TrickstersEngineSnapshot>;
  resolveQuestion(
    snapshot: TrickstersEngineSnapshot,
    questionerId: string,
    wasAutoQuestion: boolean,
  ): Promise<TrickstersEngineSnapshot>;
  advanceToPenalty(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot>;
  cutFuse(
    snapshot: TrickstersEngineSnapshot,
    playerId: string,
    wireIndex: number,
  ): Promise<TrickstersEngineSnapshot>;
  resetMatch(snapshot: TrickstersEngineSnapshot): Promise<TrickstersEngineSnapshot>;
}
