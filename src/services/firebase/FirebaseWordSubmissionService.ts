import { ENV_CONFIG } from '@/config';
import type { WordSubmissionResult, WordSubmissionService } from '@/services/interfaces';
import type { CategoryId, CustomWordSubmission, WordPair } from '@/types';
import type { FirestoreDriver } from './firebaseTypes';

/**
 * Production-ready Firestore WordSubmissionService adapter.
 * Enforces the `pending_review` -> `ADMIN_UID`-only approval -> `live_words` pipeline
 * matching firestore.rules.
 */
export class FirebaseWordSubmissionService implements WordSubmissionService {
  private readonly firestore: FirestoreDriver;
  private readonly delegate: WordSubmissionService;
  private readonly adminUid: string;

  constructor(
    firestore: FirestoreDriver,
    delegate: WordSubmissionService,
    adminUid: string = ENV_CONFIG.adminUid,
  ) {
    this.firestore = firestore;
    this.delegate = delegate;
    this.adminUid = adminUid;
  }

  async submitWordPair(
    categoryId: CategoryId | null,
    villagerWord: string,
    spyWord: string,
    submittedBy: string,
  ): Promise<WordSubmissionResult> {
    const res = await this.delegate.submitWordPair(
      categoryId,
      villagerWord,
      spyWord,
      submittedBy,
    );
    if (!res.ok || !res.submission) {
      return res;
    }

    await this.firestore.setDoc(`submitted_words/${res.submission.id}`, {
      categoryId: res.submission.categoryId,
      villagerWord: res.submission.villagerWord,
      spyWord: res.submission.spyWord,
      submittedBy: res.submission.submittedBy,
      status: 'pending_review',
      submittedAt: res.submission.submittedAt,
    });
    return res;
  }

  getPendingSubmissions(requesterUid: string): CustomWordSubmission[] {
    return this.delegate.getPendingSubmissions(requesterUid);
  }

  getUserSubmissions(userUid: string): CustomWordSubmission[] {
    return this.delegate.getUserSubmissions(userUid);
  }

  getLiveApprovedWords(): WordPair[] {
    return this.delegate.getLiveApprovedWords();
  }

  async approveSubmittedWord(
    submissionId: string,
    requesterUid: string,
  ): Promise<WordSubmissionResult> {
    if (!requesterUid || requesterUid !== this.adminUid) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Only ADMIN_UID can approve submitted words.',
      };
    }

    const res = await this.delegate.approveSubmittedWord(submissionId, requesterUid);
    if (!res.ok || !res.submission) {
      return res;
    }

    await Promise.all([
      this.firestore.setDoc(
        `submitted_words/${submissionId}`,
        { status: 'approved', reviewedBy: requesterUid, reviewedAt: res.submission.reviewedAt },
        true,
      ),
      this.firestore.setDoc(`live_words/live-${submissionId}`, {
        categoryId: res.submission.categoryId,
        civilianWord: res.submission.villagerWord,
        spyWord: res.submission.spyWord,
        approvedBy: requesterUid,
        approvedAt: res.submission.reviewedAt,
      }),
    ]);

    return res;
  }

  async rejectSubmittedWord(
    submissionId: string,
    requesterUid: string,
  ): Promise<WordSubmissionResult> {
    if (!requesterUid || requesterUid !== this.adminUid) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Only ADMIN_UID can reject submitted words.',
      };
    }

    const res = await this.delegate.rejectSubmittedWord(submissionId, requesterUid);
    if (!res.ok || !res.submission) {
      return res;
    }

    await this.firestore.setDoc(
      `submitted_words/${submissionId}`,
      { status: 'rejected', reviewedBy: requesterUid, reviewedAt: res.submission.reviewedAt },
      true,
    );
    return res;
  }

  subscribe(listener: (submissions: CustomWordSubmission[]) => void): () => void {
    return this.delegate.subscribe(listener);
  }
}
