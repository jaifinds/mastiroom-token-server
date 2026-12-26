import { sanitizePlainText, stripDangerousKeys } from '@/security';
import { reportAppError } from '@/services/telemetry/errorReporter';
import type { FirestoreDriver } from './firebaseTypes';

export interface SafetyReportInput {
  reporterId: string;
  targetId: string;
  targetName: string;
  context: 'game_room' | 'hangout_room' | 'profile';
  roomCode?: string | null;
  reason: string;
}

export interface ModerationReport extends SafetyReportInput {
  id: string;
  createdAt: number;
}

const blockedUsersMemory = new Set<string>();
let activeFirestore: FirestoreDriver | null = null;
const reportLogMemory: ModerationReport[] = [];

export function attachSafetyFirestore(firestore: FirestoreDriver | null): void {
  activeFirestore = firestore;
}

export async function hydrateBlockedUsers(ownerUid: string): Promise<string[]> {
  if (!activeFirestore || !ownerUid) return getBlockedUserIds();
  try {
    const docs = await activeFirestore.queryCollection<Record<string, unknown>>(
      `users_private/${ownerUid}/blocked`,
    );
    blockedUsersMemory.clear();
    for (const d of docs) {
      blockedUsersMemory.add(typeof d.data.blockedUid === 'string' ? d.data.blockedUid : d.id);
    }
  } catch (err) {
    reportAppError('safety.hydrateBlockedUsers', err);
  }
  return getBlockedUserIds();
}

export function clearBlockedUsersMemory(): void {
  blockedUsersMemory.clear();
}

export function getBlockedUserIds(): string[] {
  return Array.from(blockedUsersMemory);
}

export function isUserBlocked(uid: string): boolean {
  return blockedUsersMemory.has(uid);
}

export async function blockUser(
  ownerUid: string,
  targetUid: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!targetUid || ownerUid === targetUid) {
    return { ok: false, error: 'Cannot block this user.' };
  }
  if (activeFirestore) {
    try {
      await activeFirestore.setDoc(`users_private/${ownerUid}/blocked/${targetUid}`, {
        blockedUid: targetUid,
        createdAt: Date.now(),
      });
    } catch (err) {
      reportAppError('safety.blockUser', err);
      return { ok: false, error: 'Could not save block right now. Check your connection.' };
    }
  }
  blockedUsersMemory.add(targetUid);
  return { ok: true };
}

export async function unblockUser(
  ownerUid: string,
  targetUid: string,
): Promise<{ ok: boolean; error?: string }> {
  if (activeFirestore) {
    try {
      await activeFirestore.deleteDoc(`users_private/${ownerUid}/blocked/${targetUid}`);
    } catch (err) {
      reportAppError('safety.unblockUser', err);
      return { ok: false, error: 'Could not unblock right now. Check your connection.' };
    }
  }
  blockedUsersMemory.delete(targetUid);
  return { ok: true };
}

export async function submitSafetyReport(
  input: SafetyReportInput,
): Promise<{ ok: boolean; message: string }> {
  const cleanReason = sanitizePlainText(input.reason, 240);
  if (cleanReason.length < 3) {
    return { ok: false, message: 'Please provide a brief reason (3+ characters).' };
  }
  const reportId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = Date.now();
  const cleanTargetName = sanitizePlainText(input.targetName, 32);
  const record = stripDangerousKeys({
    reporterId: input.reporterId,
    targetId: input.targetId,
    targetName: cleanTargetName,
    context: input.context,
    roomCode: input.roomCode ?? null,
    reason: cleanReason,
    createdAt,
  });

  if (activeFirestore) {
    try {
      await activeFirestore.setDoc(`reports/${reportId}`, record, false);
    } catch (err) {
      reportAppError('safety.submitSafetyReport', err);
      return {
        ok: false,
        message: 'Could not submit report right now. Please check your connection and try again.',
      };
    }
  }

  reportLogMemory.unshift({
    ...input,
    id: reportId,
    targetName: cleanTargetName,
    createdAt,
    reason: cleanReason,
  });

  return { ok: true, message: 'Report submitted. Our moderation team will review it.' };
}

/** Strictly admin-only read of submitted UGC reports (returns [] for regular users). */
export async function fetchModerationReports(isAdmin: boolean): Promise<ModerationReport[]> {
  if (!isAdmin) return [];
  if (!activeFirestore) {
    return reportLogMemory.map((r) => ({ ...r }));
  }
  try {
    const docs = await activeFirestore.queryCollection<Record<string, unknown>>('reports');
    return docs
      .map((d) => ({
        id: d.id,
        reporterId: typeof d.data.reporterId === 'string' ? d.data.reporterId : '',
        targetId: typeof d.data.targetId === 'string' ? d.data.targetId : '',
        targetName: typeof d.data.targetName === 'string' ? d.data.targetName : 'Player',
        context: (typeof d.data.context === 'string'
          ? d.data.context
          : 'game_room') as SafetyReportInput['context'],
        roomCode: typeof d.data.roomCode === 'string' ? d.data.roomCode : null,
        reason: typeof d.data.reason === 'string' ? d.data.reason : '',
        createdAt: typeof d.data.createdAt === 'number' ? d.data.createdAt : Date.now(),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (err) {
    reportAppError('safety.fetchModerationReports', err);
    return [];
  }
}

/** Strictly admin-only deletion/resolution of a reviewed moderation report. */
export async function resolveModerationReport(
  reportId: string,
  isAdmin: boolean,
): Promise<{ ok: boolean }> {
  if (!isAdmin || !reportId) return { ok: false };
  if (activeFirestore) {
    try {
      await activeFirestore.deleteDoc(`reports/${reportId}`);
    } catch (err) {
      reportAppError('safety.resolveModerationReport', err);
      return { ok: false };
    }
  }
  const idx = reportLogMemory.findIndex((r) => r.id === reportId);
  if (idx >= 0) {
    reportLogMemory.splice(idx, 1);
  }
  return { ok: true };
}

export function clearSafetyStateForTests(): void {
  blockedUsersMemory.clear();
  reportLogMemory.length = 0;
  activeFirestore = null;
}

export function getLocalReportCount(): number {
  return reportLogMemory.length;
}
