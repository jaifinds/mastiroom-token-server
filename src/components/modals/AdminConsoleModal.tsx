import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { ENV_CONFIG } from '@/config';
import {
  fetchModerationReports,
  resolveModerationReport,
  type ModerationReport,
} from '@/services/firebase';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { CustomWordSubmission, PlayerProfile } from '@/types';

interface AdminConsoleModalProps {
  visible: boolean;
  player: PlayerProfile;
  isAdmin: boolean;
  onClose: () => void;
  onLiveWordsChanged?: () => void;
}

interface HealthSnapshot {
  status: string;
  envConfigured?: boolean;
  urlValid?: boolean;
  keyFormatValid?: boolean;
  missingEnv?: string[];
}

/**
 * Exclusive MastiRoom Admin Console.
 * Strictly guarded by `isAdmin` (`ajjubhaifree4@gmail.com` or configured ADMIN_UID).
 * Renders null immediately if a non-admin ever passes visible=true.
 */
export function AdminConsoleModal({
  visible,
  player,
  isAdmin,
  onClose,
  onLiveWordsChanged,
}: AdminConsoleModalProps) {
  const [tab, setTab] = useState<'words' | 'reports' | 'health'>('words');
  const [pendingWords, setPendingWords] = useState<CustomWordSubmission[]>([]);
  const [liveCount, setLiveCount] = useState(0);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setFeedback(null);
    try {
      const [subs, liveWords, reps] = await Promise.all([
        services.submissions.hydrateSubmissions
          ? services.submissions.hydrateSubmissions(player.id, true)
          : Promise.resolve(services.submissions.getPendingSubmissions(player.id)),
        services.submissions.hydrateLiveWords
          ? services.submissions.hydrateLiveWords()
          : Promise.resolve(services.submissions.getLiveApprovedWords()),
        fetchModerationReports(true),
      ]);
      setPendingWords(subs.filter((s) => s.status === 'pending_review'));
      setLiveCount(liveWords.length);
      setReports(reps);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, player.id]);

  const checkTokenHealth = useCallback(async () => {
    if (!isAdmin) return;
    const endpoint = ENV_CONFIG.livekit.tokenEndpoint;
    if (!endpoint) {
      setHealth({ status: 'Missing EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT' });
      return;
    }
    const healthUrl = endpoint.replace(/\/api\/livekit-token\/?$/, '/api/health');
    try {
      const res = await fetch(healthUrl, { method: 'GET' });
      const data = (await res.json()) as Partial<HealthSnapshot>;
      setHealth({
        status: `HTTP ${res.status}`,
        envConfigured: Boolean(data.envConfigured),
        urlValid: Boolean(data.urlValid),
        keyFormatValid: Boolean(data.keyFormatValid),
        missingEnv: Array.isArray(data.missingEnv) ? data.missingEnv : [],
      });
    } catch {
      setHealth({ status: 'Unreachable / Network Error' });
    }
  }, [isAdmin]);

  useEffect(() => {
    if (visible && isAdmin) {
      void loadData();
      void checkTokenHealth();
    }
  }, [checkTokenHealth, isAdmin, loadData, visible]);

  if (!isAdmin) return null;

  const handleWordDecision = async (id: string, approve: boolean) => {
    const res = approve
      ? await services.submissions.approveSubmittedWord(id, player.id, true)
      : await services.submissions.rejectSubmittedWord(id, player.id, true);
    if (res.ok) {
      setFeedback(approve ? 'Word pair approved & promoted to live_words!' : 'Word pair rejected.');
      await loadData();
      if (approve) onLiveWordsChanged?.();
    } else {
      setFeedback(res.errorMessage ?? 'Action failed.');
    }
  };

  const handleResolveReport = async (reportId: string) => {
    await resolveModerationReport(reportId, true);
    setReports((prev) => prev.filter((r) => r.id !== reportId));
    setFeedback('Report marked resolved and removed.');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, Shadows.hero]}>
          <LinearGradient colors={['#78350F', '#B45309', '#D97706']} style={styles.headerBanner}>
            <View style={styles.headerCopy}>
              <View style={styles.crownRow}>
                <Ionicons name="shield-checkmark" size={18} color="#FEF08A" />
                <Text style={styles.headerTitle}>Admin Console</Text>
              </View>
              <Text style={styles.headerSub} numberOfLines={1}>
                Welcome Admin • {player.email ?? player.id}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close Admin Console"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color="#FFFFFF" />
            </Pressable>
          </LinearGradient>

          <View style={styles.tabs}>
            <TabBtn label={`Words (${pendingWords.length})`} active={tab === 'words'} onPress={() => setTab('words')} />
            <TabBtn label={`Reports (${reports.length})`} active={tab === 'reports'} onPress={() => setTab('reports')} />
            <TabBtn label="Health" active={tab === 'health'} onPress={() => setTab('health')} />
          </View>

          {feedback ? (
            <View style={styles.feedbackBox}>
              <Text style={[Typography.caption, styles.feedbackText]}>{feedback}</Text>
            </View>
          ) : null}

          {loading ? (
            <ActivityIndicator size="small" color={Colors.primaryDark} style={{ marginVertical: 16 }} />
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
              {tab === 'words' ? (
                <>
                  <Text style={styles.metaLine}>Live Approved Words: {liveCount}</Text>
                  {pendingWords.length === 0 ? (
                    <Text style={styles.emptyText}>No pending word submissions right now.</Text>
                  ) : (
                    pendingWords.map((item) => (
                      <View key={item.id} style={styles.itemCard}>
                        <Text style={styles.itemTitle}>
                          {item.villagerWord} / {item.spyWord}
                        </Text>
                        <Text style={styles.itemMeta}>
                          Category: {item.categoryId} • By: {item.submittedBy.slice(0, 12)}
                        </Text>
                        <View style={styles.actionRow}>
                          <Pressable
                            onPress={() => { void handleWordDecision(item.id, true); }}
                            style={[styles.actBtn, styles.approveBtn]}
                          >
                            <Text style={styles.actText}>Approve</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => { void handleWordDecision(item.id, false); }}
                            style={[styles.actBtn, styles.rejectBtn]}
                          >
                            <Text style={styles.actText}>Reject</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))
                  )}
                </>
              ) : tab === 'reports' ? (
                reports.length === 0 ? (
                  <Text style={styles.emptyText}>No open safety reports.</Text>
                ) : (
                  reports.map((rep) => (
                    <View key={rep.id} style={styles.itemCard}>
                      <Text style={styles.itemTitle}>Reported: {rep.targetName}</Text>
                      <Text style={styles.itemMeta}>
                        {rep.context}{rep.roomCode ? ` • ${rep.roomCode}` : ''}
                      </Text>
                      <Text style={styles.itemReason}>{rep.reason}</Text>
                      <Pressable
                        onPress={() => { void handleResolveReport(rep.id); }}
                        style={[styles.actBtn, styles.resolveBtn]}
                      >
                        <Text style={styles.actText}>Mark Resolved</Text>
                      </Pressable>
                    </View>
                  ))
                )
              ) : (
                <View style={styles.diagCard}>
                  <DiagRow label="Firebase Project" value={ENV_CONFIG.firebase.projectId} />
                  <DiagRow label="Token Server" value={health?.status ?? 'Checking...'} />
                  <DiagRow label="LiveKit Env OK" value={String(health?.envConfigured ?? false)} />
                  <DiagRow label="LiveKit URL OK" value={String(health?.urlValid ?? false)} />
                  <DiagRow label="Key Format OK" value={String(health?.keyFormatValid ?? false)} />
                  <DiagRow label="Voice State" value={services.voice.getState().connectionState} />
                  <DiagRow label="AdMob Consent" value={services.ads.getConsentState().status} />
                  <DiagRow label="AdMob App ID" value={ENV_CONFIG.admob.androidAppId} />
                  <DiagRow label="Mock Mode" value={String(ENV_CONFIG.useMockServices)} />
                  <Pressable onPress={() => { void checkTokenHealth(); }} style={styles.refreshBtn}>
                    <Ionicons name="refresh" size={16} color="#FFFFFF" />
                    <Text style={styles.actText}>Re-check Token Health</Text>
                  </Pressable>
                </View>
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function TabBtn({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tabBtn, active && styles.tabBtnActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]}>{label}</Text>
    </Pressable>
  );
}

function DiagRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.diagRow}>
      <Text style={styles.diagLabel}>{label}</Text>
      <Text style={styles.diagValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: Colors.backdrop, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    maxHeight: '88%',
    overflow: 'hidden',
    paddingBottom: Spacing.xl,
  },
  headerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  headerCopy: { flex: 1, gap: 2 },
  crownRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  headerSub: { color: '#FEF3C7', fontSize: 11.5, fontWeight: '700' },
  closeBtn: {
    width: TouchTarget.min - 8,
    height: TouchTarget.min - 8,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { flexDirection: 'row', padding: Spacing.sm, gap: 6, backgroundColor: Colors.surfaceMuted },
  tabBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: { backgroundColor: '#FFFFFF' },
  tabText: { color: Colors.textSecondary, fontSize: 12, fontWeight: '800' },
  tabTextActive: { color: Colors.goldDark },
  feedbackBox: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.xs,
    backgroundColor: Colors.successSoft,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
  feedbackText: { color: Colors.successDark },
  body: { padding: Spacing.md, gap: Spacing.sm },
  metaLine: { color: Colors.primaryDark, fontSize: 12.5, fontWeight: '800' },
  emptyText: { color: Colors.textMuted, textAlign: 'center', paddingVertical: Spacing.lg },
  itemCard: {
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    gap: 5,
  },
  itemTitle: { color: Colors.textPrimary, fontSize: 14.5, fontWeight: '900' },
  itemMeta: { color: Colors.textSecondary, fontSize: 11.5, fontWeight: '600' },
  itemReason: { color: Colors.textPrimary, fontSize: 12.5 },
  actionRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: 4 },
  actBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  approveBtn: { backgroundColor: Colors.successDark },
  rejectBtn: { backgroundColor: Colors.danger },
  resolveBtn: { backgroundColor: Colors.primaryDark },
  refreshBtn: {
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: Spacing.sm,
  },
  actText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },
  diagCard: { gap: 6 },
  diagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
  },
  diagLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: '700' },
  diagValue: { color: Colors.textPrimary, fontSize: 12, fontWeight: '900', maxWidth: '58%' },
});
