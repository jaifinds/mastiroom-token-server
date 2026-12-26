import type { CategoryId, CustomWordSubmission, WordPair } from '@/types';

export interface WordSubmissionResult {
  ok: boolean;
  submission?: CustomWordSubmission;
  errorCode?: 'INVALID_INPUT' | 'RATE_LIMITED' | 'NOT_FOUND' | 'UNAUTHORIZED_ADMIN' | 'ALREADY_REVIEWED';
  errorMessage?: string;
}

/**
 * Contract for custom word submissions & admin approval pipeline.
 * Submitted words ALWAYS land in `pending_review` — NEVER directly in the live pool.
 * Only ADMIN_UID can approve or reject submissions into `live_words`.
 */
export interface WordSubmissionService {
  submitWordPair(
    categoryId: CategoryId | null,
    villagerWord: string,
    spyWord: string,
    submittedBy: string,
  ): Promise<WordSubmissionResult>;
  getPendingSubmissions(requesterUid: string): CustomWordSubmission[];
  getUserSubmissions(userUid: string): CustomWordSubmission[];
  getLiveApprovedWords(): WordPair[];
  approveSubmittedWord(
    submissionId: string,
    requesterUid: string,
    isAdminOverride?: boolean,
  ): Promise<WordSubmissionResult>;
  rejectSubmittedWord(
    submissionId: string,
    requesterUid: string,
    isAdminOverride?: boolean,
  ): Promise<WordSubmissionResult>;
  deleteSubmittedWord?(
    submissionId: string,
    requesterUid: string,
    isAdminOverride?: boolean,
  ): Promise<WordSubmissionResult>;
  hydrateSubmissions?(requesterUid: string, isAdmin?: boolean): Promise<CustomWordSubmission[]>;
  hydrateLiveWords?(): Promise<WordPair[]>;
  subscribe(listener: (submissions: CustomWordSubmission[]) => void): () => void;
}
