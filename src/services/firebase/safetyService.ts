import { sanitizePlainText, stripDangerousKeys } from '@/security';
import type { FirestoreDriver } from './firebaseTypes';

export interface SafetyReportInput {
  reporterId: string;
  targetId: string;
  targetName: string;
  context: 'game_room' | 'hangout_room' | 'profile';
  roomCode?: string | null;
  reason: string;
}

const blockedUsersMemory = new Set<string>();
let activeFirestore: FirestoreDriver | null = null;
const reportLogMemory: Array<SafetyReportInput & { id: string; createdAt: number }> = [];

export function attachSafetyFirestore(firestore: FirestoreDriver | null): void {
  activeFirestore = firestore;
}

export function getBlockedUserIds(): string[] {
  return Array.from(blockedUsersMemory);
}

export function isUserBlocked(uid: string): boolean {
  return blockedUsersMemory.has(uid);
}

export async function blockUser(ownerUid: string, targetUid: string): Promise<void> {
  if (!targetUid || ownerUid === targetUid) return;
  blockedUsersMemory.add(targetUid);
  if (activeFirestore) {
    await activeFirestore
      .setDoc(`users_private/${ownerUid}/blocked/${targetUid}`, {
        blockedUid: targetUid,
        createdAt: Date.now(),
      })
      .catch(() => undefined);
  }
}

export async function unblockUser(ownerUid: string, targetUid: string): Promise<void> {
  blockedUsersMemory.delete(targetUid);
  if (activeFirestore) {
    await activeFirestore
      .deleteDoc(`users_private/${ownerUid}/blocked/${targetUid}`)
      .catch(() => undefined);
  }
}

export async function submitSafetyReport(
  input: SafetyReportInput,
): Promise<{ ok: boolean; message: string }> {
  const cleanReason = sanitizePlainText(input.reason, 240);
  if (cleanReason.length < 3) {
    return { ok: false, message: 'Please provide a brief reason (3+ characters).' };
  }
  const reportId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const record = stripDangerousKeys({
    reporterId: input.reporterId,
    targetId: input.targetId,
    targetName: sanitizePlainText(input.targetName, 32),
    context: input.context,
    roomCode: input.roomCode ?? null,
    reason: cleanReason,
    createdAt: Date.now(),
  });
  reportLogMemory.unshift({ ...input, id: reportId, createdAt: Date.now(), reason: cleanReason });

  if (activeFirestore) {
    await activeFirestore.setDoc(`reports/${reportId}`, record, false).catch(() => undefined);
  }
  return { ok: true, message: 'Report submitted. Our moderation team will review it.' };
}

export function clearSafetyStateForTests(): void {
  blockedUsersMemory.clear();
  reportLogMemory.length = 0;
  activeFirestore = null;
}

export function getLocalReportCount(): number {
  return reportLogMemory.length;
}
