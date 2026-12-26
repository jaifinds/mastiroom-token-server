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
  private cachedSubmissions: CustomWordSubmission[] = [];
  private cachedLiveWords: WordPair[] = [];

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
    if (this.cachedSubmissions.length > 0 && requesterUid === this.adminUid) {
      return this.cachedSubmissions
        .filter((s) => s.status === 'pending_review')
        .map((s) => ({ ...s }));
    }
    return this.delegate.getPendingSubmissions(requesterUid);
  }

  getUserSubmissions(userUid: string): CustomWordSubmission[] {
    if (this.cachedSubmissions.length > 0) {
      return this.cachedSubmissions
        .filter((s) => s.submittedBy === userUid)
        .map((s) => ({ ...s }));
    }
    return this.delegate.getUserSubmissions(userUid);
  }

  getLiveApprovedWords(): WordPair[] {
    if (this.cachedLiveWords.length > 0) {
      return this.cachedLiveWords.map((w) => ({ ...w }));
    }
    return this.delegate.getLiveApprovedWords();
  }

  async hydrateLiveWords(): Promise<WordPair[]> {
    try {
      const docs = await this.firestore.queryCollection<Record<string, unknown>>('live_words');
      this.cachedLiveWords = docs
        .filter(
          (d) =>
            typeof d.data.categoryId === 'string' &&
            typeof d.data.civilianWord === 'string' &&
            typeof d.data.spyWord === 'string',
        )
        .map((d) => ({
          id: d.id,
          categoryId: d.data.categoryId as CategoryId,
          civilianWord: String(d.data.civilianWord),
          spyWord: String(d.data.spyWord),
        }));
    } catch {
      // Keep cached live words on transient read failure
    }
    return this.getLiveApprovedWords();
  }

  async hydrateSubmissions(
    requesterUid: string,
    isAdmin = false,
  ): Promise<CustomWordSubmission[]> {
    try {
      const docs = isAdmin
        ? await this.firestore.queryCollection<Record<string, unknown>>('submitted_words')
        : await this.firestore.queryCollection<Record<string, unknown>>('submitted_words', [
            { field: 'submittedBy', op: '==', value: requesterUid },
          ]);
      this.cachedSubmissions = docs
        .map((d) => ({
          id: d.id,
          categoryId: (typeof d.data.categoryId === 'string'
            ? d.data.categoryId
            : 'life') as CategoryId,
          villagerWord: String(d.data.villagerWord ?? ''),
          spyWord: String(d.data.spyWord ?? ''),
          submittedBy: String(d.data.submittedBy ?? ''),
          status: (typeof d.data.status === 'string'
            ? d.data.status
            : 'pending_review') as CustomWordSubmission['status'],
          submittedAt: typeof d.data.submittedAt === 'number' ? d.data.submittedAt : Date.now(),
          reviewedBy: typeof d.data.reviewedBy === 'string' ? d.data.reviewedBy : undefined,
          reviewedAt: typeof d.data.reviewedAt === 'number' ? d.data.reviewedAt : undefined,
        }))
        .sort((a, b) => b.submittedAt - a.submittedAt);
    } catch {
      // Keep cached submissions on transient read failure
    }
    return this.cachedSubmissions.map((s) => ({ ...s }));
  }

  async approveSubmittedWord(
    submissionId: string,
    requesterUid: string,
    isAdminOverride = false,
  ): Promise<WordSubmissionResult> {
    if (!isAdminOverride && (!requesterUid || requesterUid !== this.adminUid)) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Only an authorized admin can approve submitted words.',
      };
    }

    const res = await this.delegate.approveSubmittedWord(
      submissionId,
      requesterUid,
      isAdminOverride,
    );
    const remoteMatch = !res.ok
      ? this.cachedSubmissions.find((s) => s.id === submissionId && s.status === 'pending_review')
      : undefined;
    const target = res.submission ?? remoteMatch;
    if (!target) {
      return res;
    }

    const reviewedAt = target.reviewedAt ?? Date.now();
    const updated: CustomWordSubmission = {
      ...target,
      status: 'approved',
      reviewedBy: requesterUid,
      reviewedAt,
    };

    this.cachedSubmissions = this.cachedSubmissions.map((s) =>
      s.id === submissionId ? updated : s,
    );
    const liveEntry: WordPair = {
      id: `live-${submissionId}`,
      categoryId: updated.categoryId,
      civilianWord: updated.villagerWord,
      spyWord: updated.spyWord,
    };
    if (!this.cachedLiveWords.some((w) => w.id === liveEntry.id)) {
      this.cachedLiveWords = [...this.cachedLiveWords, liveEntry];
    }

    await Promise.all([
      this.firestore.setDoc(
        `submitted_words/${submissionId}`,
        { status: 'approved', reviewedBy: requesterUid, reviewedAt },
        true,
      ),
      this.firestore.setDoc(`live_words/live-${submissionId}`, {
        categoryId: updated.categoryId,
        civilianWord: updated.villagerWord,
        spyWord: updated.spyWord,
        approvedBy: requesterUid,
        approvedAt: reviewedAt,
      }),
    ]);

    return { ok: true, submission: updated };
  }

  async rejectSubmittedWord(
    submissionId: string,
    requesterUid: string,
    isAdminOverride = false,
  ): Promise<WordSubmissionResult> {
    if (!isAdminOverride && (!requesterUid || requesterUid !== this.adminUid)) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Only an authorized admin can reject submitted words.',
      };
    }

    const res = await this.delegate.rejectSubmittedWord(
      submissionId,
      requesterUid,
      isAdminOverride,
    );
    const remoteMatch = !res.ok
      ? this.cachedSubmissions.find((s) => s.id === submissionId && s.status === 'pending_review')
      : undefined;
    const target = res.submission ?? remoteMatch;
    if (!target) {
      return res;
    }

    const reviewedAt = target.reviewedAt ?? Date.now();
    const updated: CustomWordSubmission = {
      ...target,
      status: 'rejected',
      reviewedBy: requesterUid,
      reviewedAt,
    };
    this.cachedSubmissions = this.cachedSubmissions.map((s) =>
      s.id === submissionId ? updated : s,
    );

    await this.firestore.setDoc(
      `submitted_words/${submissionId}`,
      { status: 'rejected', reviewedBy: requesterUid, reviewedAt },
      true,
    );
    return { ok: true, submission: updated };
  }

  async deleteSubmittedWord(
    submissionId: string,
    requesterUid: string,
    isAdminOverride = false,
  ): Promise<WordSubmissionResult> {
    if (!isAdminOverride && (!requesterUid || requesterUid !== this.adminUid)) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Only an authorized admin can delete submitted words.',
      };
    }
    const target = this.cachedSubmissions.find((s) => s.id === submissionId);
    this.cachedSubmissions = this.cachedSubmissions.filter((s) => s.id !== submissionId);
    await this.delegate.deleteSubmittedWord?.(submissionId, requesterUid, isAdminOverride);
    await this.firestore.deleteDoc(`submitted_words/${submissionId}`);
    return { ok: true, submission: target };
  }

  subscribe(listener: (submissions: CustomWordSubmission[]) => void): () => void {
    return this.delegate.subscribe(listener);
  }
}
