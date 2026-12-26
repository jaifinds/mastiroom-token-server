import { ENV_CONFIG } from '@/config';
import { validateWordPairSubmission } from '@/domain';
import { RATE_LIMIT_POLICIES, rateLimiter } from '@/security';
import type { WordSubmissionResult, WordSubmissionService } from '@/services/interfaces';
import type { CategoryId, CustomWordSubmission, WordPair } from '@/types';

/**
 * Mock WordSubmissionService enforcing:
 * - Validation & sanitization (2–30 chars, plain text, Villager !== Spy)
 * - Rate limiting
 * - Submissions strictly land in `pending_review`
 * - Only ADMIN_UID can approve/reject and promote words into the live pool
 */
export class MockWordSubmissionService implements WordSubmissionService {
  private submissions: CustomWordSubmission[] = [];
  private liveApprovedWords: WordPair[] = [];
  private listeners = new Set<(submissions: CustomWordSubmission[]) => void>();
  private readonly adminUid: string;

  constructor(adminUid: string = ENV_CONFIG.adminUid) {
    this.adminUid = adminUid;
  }

  private emit(): void {
    const snap = this.submissions.map((s) => ({ ...s }));
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private isAdmin(uid: string): boolean {
    return uid.trim().length > 0 && uid === this.adminUid;
  }

  async submitWordPair(
    categoryId: CategoryId | null,
    rawVillagerWord: string,
    rawSpyWord: string,
    submittedBy: string,
  ): Promise<WordSubmissionResult> {
    const rl = rateLimiter.check(`word_submit:${submittedBy}`, RATE_LIMIT_POLICIES.wordSubmission);
    if (!rl.allowed) {
      return {
        ok: false,
        errorCode: 'RATE_LIMITED',
        errorMessage: `Too many submissions. Try again in ${Math.ceil(rl.retryAfterMs / 1000)}s.`,
      };
    }

    const validation = validateWordPairSubmission(categoryId, rawVillagerWord, rawSpyWord);
    if (!validation.ok || !categoryId) {
      return {
        ok: false,
        errorCode: 'INVALID_INPUT',
        errorMessage: validation.errorMessage ?? 'Invalid word pair.',
      };
    }

    const entry: CustomWordSubmission = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      categoryId,
      villagerWord: validation.villagerWord,
      spyWord: validation.spyWord,
      submittedBy,
      status: 'pending_review',
      submittedAt: Date.now(),
    };

    this.submissions = [entry, ...this.submissions];
    this.emit();
    return { ok: true, submission: { ...entry } };
  }

  getPendingSubmissions(requesterUid: string): CustomWordSubmission[] {
    if (!this.isAdmin(requesterUid)) return [];
    return this.submissions
      .filter((s) => s.status === 'pending_review')
      .map((s) => ({ ...s }));
  }

  getUserSubmissions(userUid: string): CustomWordSubmission[] {
    return this.submissions
      .filter((s) => s.submittedBy === userUid)
      .map((s) => ({ ...s }));
  }

  getLiveApprovedWords(): WordPair[] {
    return this.liveApprovedWords.map((w) => ({ ...w }));
  }

  async approveSubmittedWord(
    submissionId: string,
    requesterUid: string,
    isAdminOverride = false,
  ): Promise<WordSubmissionResult> {
    if (!isAdminOverride && !this.isAdmin(requesterUid)) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Only an authorized admin can approve submitted words.',
      };
    }

    const target = this.submissions.find((s) => s.id === submissionId);
    if (!target) {
      return { ok: false, errorCode: 'NOT_FOUND', errorMessage: 'Submission not found.' };
    }
    if (target.status !== 'pending_review') {
      return {
        ok: false,
        errorCode: 'ALREADY_REVIEWED',
        errorMessage: `Submission is already ${target.status}.`,
      };
    }

    const updated: CustomWordSubmission = {
      ...target,
      status: 'approved',
      reviewedBy: requesterUid,
      reviewedAt: Date.now(),
    };
    this.submissions = this.submissions.map((s) => (s.id === submissionId ? updated : s));
    this.liveApprovedWords = [
      ...this.liveApprovedWords,
      {
        id: `live-${updated.id}`,
        categoryId: updated.categoryId,
        civilianWord: updated.villagerWord,
        spyWord: updated.spyWord,
      },
    ];
    this.emit();
    return { ok: true, submission: { ...updated } };
  }

  async rejectSubmittedWord(
    submissionId: string,
    requesterUid: string,
    isAdminOverride = false,
  ): Promise<WordSubmissionResult> {
    if (!isAdminOverride && !this.isAdmin(requesterUid)) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Only an authorized admin can reject submitted words.',
      };
    }

    const target = this.submissions.find((s) => s.id === submissionId);
    if (!target) {
      return { ok: false, errorCode: 'NOT_FOUND', errorMessage: 'Submission not found.' };
    }
    if (target.status !== 'pending_review') {
      return {
        ok: false,
        errorCode: 'ALREADY_REVIEWED',
        errorMessage: `Submission is already ${target.status}.`,
      };
    }

    const updated: CustomWordSubmission = {
      ...target,
      status: 'rejected',
      reviewedBy: requesterUid,
      reviewedAt: Date.now(),
    };
    this.submissions = this.submissions.map((s) => (s.id === submissionId ? updated : s));
    this.emit();
    return { ok: true, submission: { ...updated } };
  }

  async deleteSubmittedWord(
    submissionId: string,
    requesterUid: string,
    isAdminOverride = false,
  ): Promise<WordSubmissionResult> {
    if (!isAdminOverride && !this.isAdmin(requesterUid)) {
      return {
        ok: false,
        errorCode: 'UNAUTHORIZED_ADMIN',
        errorMessage: 'Only an authorized admin can delete submitted words.',
      };
    }
    const target = this.submissions.find((s) => s.id === submissionId);
    if (!target) {
      return { ok: false, errorCode: 'NOT_FOUND', errorMessage: 'Submission not found.' };
    }
    this.submissions = this.submissions.filter((s) => s.id !== submissionId);
    this.emit();
    return { ok: true, submission: { ...target } };
  }

  subscribe(listener: (submissions: CustomWordSubmission[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.submissions.map((s) => ({ ...s })));
    return () => {
      this.listeners.delete(listener);
    };
  }
}
