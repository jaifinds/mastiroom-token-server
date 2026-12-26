import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ENV_CONFIG } from '@/config';
import type { OtaUpdateState } from '@/hooks/useOtaUpdates';
import { getProductionBootstrapStatus } from '@/services/bootstrapProduction';
import {
  fetchModerationReports,
  resolveModerationReport,
  type ModerationReport,
} from '@/services/firebase';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type {
  AdDiagnosticsSnapshot,
  CustomWordSubmission,
  PlayerProfile,
  RankTier,
  VoiceRoomState,
} from '@/types';

interface AdminConsoleModalProps {
  visible: boolean;
  player: PlayerProfile;
  walletBalance: number;
  isAdmin: boolean;
  ota?: OtaUpdateState;
  onClose: () => void;
  onLiveWordsChanged?: () => void;
  onTestAdRewards?: () => void;
}

interface HealthSnapshot {
  status: string;
  latencyMs?: number;
  envConfigured?: boolean;
  urlValid?: boolean;
  keyFormatValid?: boolean;
  missingEnv?: string[];
}

interface VoiceSelfTestResult {
  ranAt: number;
  healthStatus: string;
  healthLatencyMs: number | null;
  tokenEndpointStatus: string;
  authHeaderIncluded: boolean;
  livekitValidateStatus: string;
  detail: string;
}

const RANK_TIERS: readonly RankTier[] = [
  'Bronze',
  'Silver',
  'Gold',
  'Platinum',
  'Diamond',
  'Legend',
];

function formatVoiceStatusLabel(voiceState: VoiceRoomState): { label: string; tone: 'muted' | 'warn' | 'ok' | 'err' } {
  switch (voiceState.connectionState) {
    case 'idle':
      return { label: 'Voice Idle (not in a room)', tone: 'muted' };
    case 'disconnected':
      return { label: 'Voice Idle / Disconnected', tone: 'muted' };
    case 'connecting':
      return { label: 'Connecting...', tone: 'warn' };
    case 'reconnecting':
      return { label: 'Reconnecting...', tone: 'warn' };
    case 'connected':
      return { label: 'Connected (Live)', tone: 'ok' };
    case 'error':
      return {
        label: `Connection Error${voiceState.errorMessage ? `: ${voiceState.errorMessage}` : ''}`,
        tone: 'err',
      };
  }
}

function parseNonNegInt(raw: string, fallback: number): number {
  const cleaned = raw.replace(/[^0-9]/g, '');
  if (!cleaned) return fallback;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function formatTimestamp(ts: number | null | undefined): string {
  if (!ts) return 'Never';
  const d = new Date(ts);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Exclusive MastiRoom Admin Console.
 * Strictly guarded by `isAdmin` (`ajjubhaifree4@gmail.com` or UID `8pgbu7dmhJcAZV8EIskTK9Sgvin2`).
 * Renders null immediately if a non-admin ever passes visible=true.
 */
export function AdminConsoleModal({
  visible,
  player,
  walletBalance,
  isAdmin,
  ota,
  onClose,
  onLiveWordsChanged,
  onTestAdRewards,
}: AdminConsoleModalProps) {
  const [tab, setTab] = useState<'override' | 'words' | 'reports' | 'health'>('override');
  const [pendingWords, setPendingWords] = useState<CustomWordSubmission[]>([]);
  const [liveCount, setLiveCount] = useState(0);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [health, setHealth] = useState<HealthSnapshot | null>(null);
  const [adDiag, setAdDiag] = useState<AdDiagnosticsSnapshot | null>(null);
  const [voiceSelfTest, setVoiceSelfTest] = useState<VoiceSelfTestResult | null>(null);
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [isTestingAd, setIsTestingAd] = useState(false);
  const [isSavingOverride, setIsSavingOverride] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  // Admin God Mode editable fields
  const [coinsInput, setCoinsInput] = useState(String(walletBalance));
  const [levelInput, setLevelInput] = useState(String(player.level));
  const [xpInput, setXpInput] = useState(String(player.xp));
  const [rankPointsInput, setRankPointsInput] = useState(String(player.rankPoints));
  const [winsInput, setWinsInput] = useState(String(player.wins ?? 0));
  const [matchesInput, setMatchesInput] = useState(String(player.matchesPlayed ?? 0));
  const [selectedRank, setSelectedRank] = useState<RankTier>(player.rank);

  useEffect(() => {
    if (!visible) return;
    setCoinsInput(String(walletBalance));
    setLevelInput(String(player.level));
    setXpInput(String(player.xp));
    setRankPointsInput(String(player.rankPoints));
    setWinsInput(String(player.wins ?? 0));
    setMatchesInput(String(player.matchesPlayed ?? 0));
    setSelectedRank(player.rank);
  }, [player.level, player.matchesPlayed, player.rank, player.rankPoints, player.wins, player.xp, visible, walletBalance]);

  const refreshAdDiagnostics = useCallback(() => {
    if (services.ads.getDiagnostics) {
      setAdDiag(services.ads.getDiagnostics());
      return;
    }
    const consent = services.ads.getConsentState();
    const cfg = services.ads.getAdUnitConfig();
    const boot = getProductionBootstrapStatus();
    const reason = ENV_CONFIG.useMockServices
      ? 'Mock mode active (EXPO_PUBLIC_USE_MOCK_SERVICES=true) — real AdMob disabled.'
      : boot.driverErrors.admob
        ? `AdMob init failed: ${boot.driverErrors.admob}`
        : 'Native AdMob diagnostics unavailable.';
    setAdDiag({
      sdkInitialized: false,
      consentStatus: consent.status,
      usingNonPersonalizedFallback: !consent.canRequestPersonalizedAds,
      rewardedState: ENV_CONFIG.useMockServices ? 'idle' : 'error',
      rewardedLastError: reason,
      bannerState: ENV_CONFIG.useMockServices ? 'idle' : 'error',
      bannerLastError: reason,
      lastAttemptAt: null,
      androidAppId: ENV_CONFIG.admob.androidAppId,
      bannerUnitId: cfg.bannerUnitId,
      rewardedUnitId: cfg.rewardedUnitId,
    });
  }, []);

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
      refreshAdDiagnostics();
    } finally {
      setLoading(false);
    }
  }, [isAdmin, player.id, refreshAdDiagnostics]);

  const checkTokenHealth = useCallback(async () => {
    if (!isAdmin) return;
    const endpoint = ENV_CONFIG.livekit.tokenEndpoint;
    if (!endpoint) {
      setHealth({ status: 'Missing EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT' });
      return;
    }
    const healthUrl = endpoint.replace(/\/api\/livekit-token\/?$/, '/api/health');
    const host = healthUrl.replace(/^https?:\/\//i, '').split('/')[0] || healthUrl;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
    const started = Date.now();
    try {
      const res = await fetch(healthUrl, {
        method: 'GET',
        ...(controller ? { signal: controller.signal } : {}),
      });
      const latencyMs = Date.now() - started;
      const data = (await res.json().catch(() => ({}))) as Partial<HealthSnapshot>;
      setHealth({
        status: `HTTP ${res.status}`,
        latencyMs,
        envConfigured: Boolean(data.envConfigured),
        urlValid: Boolean(data.urlValid),
        keyFormatValid: Boolean(data.keyFormatValid),
        missingEnv: Array.isArray(data.missingEnv) ? data.missingEnv : [],
      });
    } catch (err) {
      const isTimeout =
        err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError';
      const detail = isTimeout
        ? 'Timed out after 8s'
        : err instanceof Error
          ? err.message
          : 'Network error';
      setHealth({ status: `Unreachable (${host}): ${detail}` });
    } finally {
      if (timer) clearTimeout(timer);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (visible && isAdmin) {
      void loadData();
      void checkTokenHealth();
      refreshAdDiagnostics();
    }
  }, [checkTokenHealth, isAdmin, loadData, refreshAdDiagnostics, visible]);

  if (!isAdmin) return null;

  const applyGodModeOverride = async (
    nextBalance: number,
    profilePatch: {
      level?: number;
      xp?: number;
      rank?: RankTier;
      rankPoints?: number;
      wins?: number;
      matchesPlayed?: number;
    },
    label: string,
  ) => {
    setIsSavingOverride(true);
    setFeedback(null);
    try {
      const [econRes, profRes] = await Promise.all([
        services.economy.adminSetBalance
          ? services.economy.adminSetBalance(nextBalance, true, `Admin: ${label}`)
          : Promise.resolve({ ok: false as const, errorMessage: 'Economy override unavailable.' }),
        services.auth.adminOverrideProfile
          ? services.auth.adminOverrideProfile(profilePatch, true)
          : Promise.resolve({ ok: false as const, errorMessage: 'Profile override unavailable.' }),
      ]);

      if (econRes.ok && profRes.ok) {
        setFeedback(`Applied: ${label}. Synced to Firestore & live session.`);
      } else {
        setFeedback(
          [econRes.ok ? null : econRes.errorMessage, profRes.ok ? null : profRes.errorMessage]
            .filter(Boolean)
            .join(' | ') || 'Override failed.',
        );
      }
    } finally {
      setIsSavingOverride(false);
    }
  };

  const handleSaveCustomOverrides = () => {
    void applyGodModeOverride(
      parseNonNegInt(coinsInput, walletBalance),
      {
        level: Math.max(1, parseNonNegInt(levelInput, player.level)),
        xp: parseNonNegInt(xpInput, player.xp),
        rank: selectedRank,
        rankPoints: parseNonNegInt(rankPointsInput, player.rankPoints),
        wins: parseNonNegInt(winsInput, player.wins ?? 0),
        matchesPlayed: parseNonNegInt(matchesInput, player.matchesPlayed ?? 0),
      },
      'Custom Admin Override',
    );
  };

  const handleWordDecision = async (id: string, decision: 'approve' | 'reject' | 'delete') => {
    const res =
      decision === 'approve'
        ? await services.submissions.approveSubmittedWord(id, player.id, true)
        : decision === 'reject'
          ? await services.submissions.rejectSubmittedWord(id, player.id, true)
          : services.submissions.deleteSubmittedWord
            ? await services.submissions.deleteSubmittedWord(id, player.id, true)
            : { ok: false, errorMessage: 'Delete not supported.' };

    if (res.ok) {
      setFeedback(
        decision === 'approve'
          ? 'Word pair approved & promoted to live_words!'
          : decision === 'reject'
            ? 'Word pair rejected.'
            : 'Submission permanently deleted.',
      );
      await loadData();
      if (decision === 'approve') onLiveWordsChanged?.();
    } else {
      setFeedback(res.errorMessage ?? 'Action failed.');
    }
  };

  const handleResolveReport = async (reportId: string) => {
    await resolveModerationReport(reportId, true);
    setReports((prev) => prev.filter((r) => r.id !== reportId));
    setFeedback('Report marked resolved and deleted.');
  };

  const handleTestAdLoadNow = async () => {
    setIsTestingAd(true);
    setFeedback(null);
    try {
      if (!services.ads.preloadRewardedAd || !services.ads.getDiagnostics) {
        refreshAdDiagnostics();
        setFeedback(
          ENV_CONFIG.useMockServices
            ? 'Mock mode is active — rebuild/OTA with EXPO_PUBLIC_USE_MOCK_SERVICES=false to load real AdMob ads.'
            : 'Native AdMob preload driver is unavailable in this build.',
        );
        return;
      }
      await services.ads.preloadRewardedAd();
      refreshAdDiagnostics();
      const snap = services.ads.getDiagnostics();
      setFeedback(
        snap.rewardedState === 'ready'
          ? 'Rewarded ad loaded & ready!'
          : `Ad load state: ${snap.rewardedState}${snap.rewardedLastError ? ` (${snap.rewardedLastError})` : ''}`,
      );
    } finally {
      setIsTestingAd(false);
    }
  };

  const handleRunVoiceSelfTest = async () => {
    setIsTestingVoice(true);
    setFeedback(null);
    const endpoint = ENV_CONFIG.livekit.tokenEndpoint;
    if (!endpoint) {
      setVoiceSelfTest({
        ranAt: Date.now(),
        healthStatus: 'Missing endpoint',
        healthLatencyMs: null,
        tokenEndpointStatus: 'Skipped',
        authHeaderIncluded: false,
        livekitValidateStatus: 'Skipped',
        detail: 'EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT is empty.',
      });
      setIsTestingVoice(false);
      return;
    }

    const healthUrl = endpoint.replace(/\/api\/livekit-token\/?$/, '/api/health');
    const host = endpoint.replace(/^https?:\/\//i, '').split('/')[0] || endpoint;
    let healthStatus = 'Error';
    let healthLatencyMs: number | null = null;
    let tokenEndpointStatus = 'Error';
    let livekitValidateStatus = 'Skipped';
    let authHeaderIncluded = false;
    let detail = '';

    const fetchWithTimeout = async (url: string, init: RequestInit, ms = 8000): Promise<Response> => {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), ms) : null;
      try {
        return await fetch(url, {
          ...init,
          ...(controller ? { signal: controller.signal } : {}),
        });
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    try {
      const t0 = Date.now();
      const hRes = await fetchWithTimeout(healthUrl, { method: 'GET' });
      healthLatencyMs = Date.now() - t0;
      healthStatus = `HTTP ${hRes.status} (${healthLatencyMs}ms)`;
      const hJson = (await hRes.json().catch(() => ({}))) as Partial<HealthSnapshot>;
      setHealth({
        status: `HTTP ${hRes.status}`,
        latencyMs: healthLatencyMs,
        envConfigured: Boolean(hJson.envConfigured),
        urlValid: Boolean(hJson.urlValid),
        keyFormatValid: Boolean(hJson.keyFormatValid),
        missingEnv: Array.isArray(hJson.missingEnv) ? hJson.missingEnv : [],
      });
    } catch (err) {
      const isTimeout =
        err && typeof err === 'object' && 'name' in err && (err as { name?: unknown }).name === 'AbortError';
      healthStatus = isTimeout
        ? `Timed out (${host})`
        : `Unreachable (${host})`;
    }

    try {
      const idToken = (await services.auth.getIdToken?.()) ?? null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
        authHeaderIncluded = true;
      }

      const tkRes = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          roomName: 'SELFTEST',
          identity: `diag-${player.id.slice(0, 8)}`,
          participantIdentity: `diag-${player.id.slice(0, 8)}`,
          canPublish: false,
        }),
      });
      tokenEndpointStatus = `HTTP ${tkRes.status}`;

      if (!tkRes.ok) {
        const errBody = (await tkRes.json().catch(() => ({}))) as { error?: unknown; code?: unknown };
        detail = String(errBody.error ?? errBody.code ?? 'Token request failed').slice(0, 120);
        if (tkRes.status === 401 && !authHeaderIncluded) {
          detail += ' (No Firebase session token — sign out and sign in again.)';
        }
      } else {
        const data = (await tkRes.json()) as { token?: string; url?: string; serverUrl?: string };
        const token = typeof data.token === 'string' ? data.token.trim() : '';
        const wsUrl = (data.url || data.serverUrl || ENV_CONFIG.livekit.url).trim();
        if (!token || !wsUrl) {
          livekitValidateStatus = 'Missing token/url in response';
        } else {
          const validateBase = wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:').replace(/\/$/, '');
          const vRes = await fetch(
            `${validateBase}/rtc/validate?access_token=${encodeURIComponent(token)}`,
            { method: 'GET' },
          );
          livekitValidateStatus = `HTTP ${vRes.status}`;
          detail =
            vRes.status === 200
              ? 'LiveKit Cloud accepted the token signature!'
              : vRes.status === 401
                ? 'LiveKit rejected key/secret (401). Update LIVEKIT_API_KEY & SECRET in Vercel.'
                : `LiveKit responded with HTTP ${vRes.status}.`;
        }
      }
    } catch {
      detail = 'Network or CORS error calling token server / LiveKit.';
    }

    setVoiceSelfTest({
      ranAt: Date.now(),
      healthStatus,
      healthLatencyMs,
      tokenEndpointStatus,
      authHeaderIncluded,
      livekitValidateStatus,
      detail,
    });
    setIsTestingVoice(false);
  };

  const voiceSnapshot = services.voice.getState();
  const voiceBadge = formatVoiceStatusLabel(voiceSnapshot);

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            Shadows.hero,
            { paddingBottom: Math.max(Spacing.xl, insets.bottom + Spacing.md) },
          ]}
        >
          <LinearGradient colors={['#78350F', '#B45309', '#D97706']} style={styles.headerBanner}>
            <View style={styles.headerCopy}>
              <View style={styles.crownRow}>
                <Ionicons name="shield-checkmark" size={18} color="#FEF08A" />
                <Text style={styles.headerTitle}>Admin Console</Text>
              </View>
              <Text style={styles.headerSub} numberOfLines={1}>
                God Mode • {player.email ?? player.id}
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
            <TabBtn label="Override" active={tab === 'override'} onPress={() => setTab('override')} />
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
              {tab === 'override' ? (
                <>
                  <View style={styles.statsGrid}>
                    <StatChip label="Coins" value={walletBalance.toLocaleString()} />
                    <StatChip label="Level" value={`Lv.${player.level}`} />
                    <StatChip label="EXP" value={player.xp.toLocaleString()} />
                    <StatChip label="Rank" value={player.rank} />
                    <StatChip label="RP" value={player.rankPoints.toLocaleString()} />
                    <StatChip label="W / M" value={`${player.wins ?? 0} / ${player.matchesPlayed ?? 0}`} />
                  </View>

                  <Text style={styles.sectionLabel}>Quick Presets</Text>
                  <View style={styles.presetGrid}>
                    <PresetBtn
                      label="+1,000 Coins"
                      disabled={isSavingOverride}
                      onPress={() => {
                        void applyGodModeOverride(walletBalance + 1000, {}, '+1,000 Coins');
                      }}
                    />
                    <PresetBtn
                      label="+10,000 Coins"
                      disabled={isSavingOverride}
                      onPress={() => {
                        void applyGodModeOverride(walletBalance + 10000, {}, '+10,000 Coins');
                      }}
                    />
                    <PresetBtn
                      label="Set 999,999 Coins"
                      disabled={isSavingOverride}
                      onPress={() => {
                        void applyGodModeOverride(999999, {}, 'Set 999,999 Coins');
                      }}
                    />
                    <PresetBtn
                      label="Max Level / Legend"
                      disabled={isSavingOverride}
                      onPress={() => {
                        void applyGodModeOverride(
                          walletBalance,
                          {
                            level: 100,
                            xp: 250000,
                            rank: 'Legend',
                            rankPoints: 10000,
                          },
                          'Max Level / Legend Rank',
                        );
                      }}
                    />
                    <PresetBtn
                      label="Reset to 0"
                      tone="danger"
                      disabled={isSavingOverride}
                      onPress={() => {
                        void applyGodModeOverride(
                          0,
                          {
                            level: 1,
                            xp: 0,
                            rank: 'Bronze',
                            rankPoints: 0,
                            wins: 0,
                            matchesPlayed: 0,
                          },
                          'Reset to 0',
                        );
                      }}
                    />
                    <PresetBtn
                      label="Test Ad Rewards"
                      tone="info"
                      disabled={isSavingOverride}
                      onPress={() => {
                        onClose();
                        onTestAdRewards?.();
                      }}
                    />
                  </View>

                  <Text style={styles.sectionLabel}>Custom Values</Text>
                  <View style={styles.formCard}>
                    <NumField label="Coins" value={coinsInput} onChange={setCoinsInput} />
                    <NumField label="Level" value={levelInput} onChange={setLevelInput} />
                    <NumField label="EXP" value={xpInput} onChange={setXpInput} />
                    <NumField label="Rank Points" value={rankPointsInput} onChange={setRankPointsInput} />
                    <NumField label="Wins" value={winsInput} onChange={setWinsInput} />
                    <NumField label="Matches Played" value={matchesInput} onChange={setMatchesInput} />

                    <Text style={styles.inputLabel}>Rank Tier</Text>
                    <View style={styles.rankRow}>
                      {RANK_TIERS.map((r) => (
                        <Pressable
                          key={r}
                          onPress={() => setSelectedRank(r)}
                          style={[styles.rankChip, selectedRank === r && styles.rankChipActive]}
                        >
                          <Text style={[styles.rankChipText, selectedRank === r && styles.rankChipTextActive]}>
                            {r}
                          </Text>
                        </Pressable>
                      ))}
                    </View>

                    <Pressable
                      disabled={isSavingOverride}
                      onPress={handleSaveCustomOverrides}
                      style={[styles.saveBtn, isSavingOverride && { opacity: 0.65 }]}
                    >
                      {isSavingOverride ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons name="save-outline" size={16} color="#FFFFFF" />
                          <Text style={styles.actText}>Save Overrides to Firestore</Text>
                        </>
                      )}
                    </Pressable>

                    <Text style={styles.auditText}>
                      Last Override: {formatTimestamp(player.lastAdminOverrideAt)}
                    </Text>
                  </View>
                </>
              ) : tab === 'words' ? (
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
                            onPress={() => { void handleWordDecision(item.id, 'approve'); }}
                            style={[styles.actBtn, styles.approveBtn]}
                          >
                            <Text style={styles.actText}>Approve</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => { void handleWordDecision(item.id, 'reject'); }}
                            style={[styles.actBtn, styles.rejectBtn]}
                          >
                            <Text style={styles.actText}>Reject</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => { void handleWordDecision(item.id, 'delete'); }}
                            style={[styles.actBtn, styles.deleteBtn]}
                          >
                            <Ionicons name="trash-outline" size={15} color="#FFFFFF" />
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
                        Target ID: {rep.targetId} • Reporter: {rep.reporterId}
                      </Text>
                      <Text style={styles.itemMeta}>
                        {rep.context}{rep.roomCode ? ` • Room: ${rep.roomCode}` : ''}
                      </Text>
                      <Text style={styles.itemReason}>{rep.reason}</Text>
                      <Pressable
                        onPress={() => { void handleResolveReport(rep.id); }}
                        style={[styles.actBtn, styles.resolveBtn]}
                      >
                        <Text style={styles.actText}>Resolve & Delete Report</Text>
                      </Pressable>
                    </View>
                  ))
                )
              ) : (
                <View style={styles.diagCard}>
                  <Text style={styles.sectionLabel}>Voice & LiveKit</Text>
                  <View
                    style={[
                      styles.voicePill,
                      voiceBadge.tone === 'ok'
                        ? styles.voiceOk
                        : voiceBadge.tone === 'err'
                          ? styles.voiceErr
                          : voiceBadge.tone === 'warn'
                            ? styles.voiceWarn
                            : styles.voiceMuted,
                    ]}
                  >
                    <Ionicons
                      name={voiceBadge.tone === 'ok' ? 'mic' : voiceBadge.tone === 'err' ? 'alert-circle' : 'mic-off-outline'}
                      size={15}
                      color={voiceBadge.tone === 'ok' ? '#166534' : voiceBadge.tone === 'err' ? '#991B1B' : '#334155'}
                    />
                    <Text style={styles.voicePillText}>{voiceBadge.label}</Text>
                  </View>

                  <DiagRow label="Firebase Project" value={ENV_CONFIG.firebase.projectId} />
                  <DiagRow
                    label="Token Server"
                    value={
                      health
                        ? `${health.status}${health.latencyMs !== undefined ? ` (${health.latencyMs}ms)` : ''}`
                        : 'Checking...'
                    }
                  />
                  <DiagRow label="LiveKit Env OK" value={String(health?.envConfigured ?? false)} />
                  <DiagRow label="LiveKit URL OK" value={String(health?.urlValid ?? false)} />
                  <DiagRow label="Key Format OK" value={String(health?.keyFormatValid ?? false)} />
                  <DiagRow label="Mock Mode" value={String(ENV_CONFIG.useMockServices)} />
                  <DiagRow
                    label="Token Endpoint Host"
                    value={
                      ENV_CONFIG.livekit.tokenEndpoint
                        ? ENV_CONFIG.livekit.tokenEndpoint.replace(/^https?:\/\//i, '').split('/')[0]
                        : 'Missing'
                    }
                  />
                  {Object.entries(getProductionBootstrapStatus().driverErrors).map(([k, v]) => (
                    <DiagRow key={k} label={`${k} init err`} value={v} />
                  ))}

                  <Pressable
                    disabled={isTestingVoice}
                    onPress={() => { void handleRunVoiceSelfTest(); }}
                    style={styles.refreshBtn}
                  >
                    {isTestingVoice ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="pulse-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.actText}>Run Voice Server Self-Test</Text>
                      </>
                    )}
                  </Pressable>

                  {voiceSelfTest ? (
                    <View style={styles.selfTestBox}>
                      <DiagRow label="GET /api/health" value={voiceSelfTest.healthStatus} />
                      <DiagRow label="POST /api/livekit-token" value={voiceSelfTest.tokenEndpointStatus} />
                      <DiagRow label="Auth Header Sent" value={String(voiceSelfTest.authHeaderIncluded)} />
                      <DiagRow label="LiveKit /rtc/validate" value={voiceSelfTest.livekitValidateStatus} />
                      <Text style={styles.selfTestDetail}>{voiceSelfTest.detail}</Text>
                    </View>
                  ) : null}

                  <Text style={styles.sectionLabel}>AdMob & UMP Diagnostics</Text>
                  <DiagRow label="UMP Status" value={adDiag?.consentStatus ?? 'unknown'} />
                  <DiagRow
                    label="Non-Personalized Fallback"
                    value={String(adDiag?.usingNonPersonalizedFallback ?? true)}
                  />
                  <DiagRow label="SDK Initialized" value={String(adDiag?.sdkInitialized ?? false)} />
                  <DiagRow label="Rewarded State" value={adDiag?.rewardedState ?? 'idle'} />
                  <DiagRow label="Rewarded Error" value={adDiag?.rewardedLastError ?? 'None'} />
                  <DiagRow label="Banner State" value={adDiag?.bannerState ?? 'idle'} />
                  <DiagRow label="Banner Error" value={adDiag?.bannerLastError ?? 'None'} />
                  <DiagRow label="Last Attempt" value={formatTimestamp(adDiag?.lastAttemptAt)} />
                  <DiagRow label="Android App ID" value={adDiag?.androidAppId ?? ENV_CONFIG.admob.androidAppId} />
                  <DiagRow label="Banner Unit ID" value={adDiag?.bannerUnitId ?? ENV_CONFIG.admob.bannerUnitId} />
                  <DiagRow label="Rewarded Unit ID" value={adDiag?.rewardedUnitId ?? ENV_CONFIG.admob.rewardedUnitId} />

                  <Pressable
                    disabled={isTestingAd}
                    onPress={() => { void handleTestAdLoadNow(); }}
                    style={[styles.refreshBtn, { backgroundColor: Colors.goldDark }]}
                  >
                    {isTestingAd ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="videocam-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.actText}>Test Ad Load Now</Text>
                      </>
                    )}
                  </Pressable>

                  <Text style={styles.sectionLabel}>Expo EAS OTA Updates</Text>
                  <DiagRow label="App Version" value={ota?.appVersion ?? '1.0.0'} />
                  <DiagRow label="Runtime Version" value={ota?.runtimeVersion ?? '1.0.0'} />
                  <DiagRow label="Update Channel" value={ota?.channel ?? 'preview'} />
                  <DiagRow label="OTA Status" value={ota?.statusMessage ?? (ota?.isEnabled ? 'Ready' : 'Disabled in dev')} />

                  <Pressable
                    disabled={ota?.checking}
                    onPress={() => {
                      if (ota?.updateReady) {
                        void ota.applyUpdate();
                      } else {
                        void ota?.checkNow();
                      }
                    }}
                    style={[styles.refreshBtn, { backgroundColor: Colors.successDark }]}
                  >
                    {ota?.checking ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="cloud-download-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.actText}>
                          {ota?.updateReady ? 'Restart to Apply Update' : 'Check for Updates Now'}
                        </Text>
                      </>
                    )}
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
      <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statChip}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function PresetBtn({
  label,
  tone,
  disabled,
  onPress,
}: {
  label: string;
  tone?: 'danger' | 'info';
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.presetBtn,
        tone === 'danger' && styles.presetDanger,
        tone === 'info' && styles.presetInfo,
        disabled && { opacity: 0.55 },
      ]}
    >
      <Text
        style={[
          styles.presetText,
          tone === 'danger' && { color: Colors.dangerDark },
          tone === 'info' && { color: Colors.primaryDark },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <View style={styles.inputRow}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="number-pad"
        style={styles.numInput}
        placeholderTextColor={Colors.textMuted}
      />
    </View>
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
    maxHeight: '90%',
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
  tabs: { flexDirection: 'row', padding: Spacing.xs + 2, gap: 4, backgroundColor: Colors.surfaceMuted },
  tabBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabBtnActive: { backgroundColor: '#FFFFFF' },
  tabText: { color: Colors.textSecondary, fontSize: 11, fontWeight: '800' },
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
  body: { padding: Spacing.md, gap: Spacing.sm, paddingBottom: Spacing.xl },
  sectionLabel: { color: Colors.textPrimary, fontSize: 12.5, fontWeight: '900', marginTop: 4 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statChip: {
    width: '31.8%',
    backgroundColor: Colors.goldSoft,
    borderRadius: Radii.md,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: Colors.goldLight,
  },
  statLabel: { color: Colors.goldDark, fontSize: 10, fontWeight: '700' },
  statValue: { color: Colors.textPrimary, fontSize: 13.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetBtn: {
    width: '48.8%',
    minHeight: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.goldSoft,
    borderWidth: 1,
    borderColor: Colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  presetDanger: { backgroundColor: Colors.dangerSoft, borderColor: Colors.danger },
  presetInfo: { backgroundColor: Colors.homeBackgroundAlt, borderColor: Colors.primary },
  presetText: { color: Colors.goldDark, fontSize: 12, fontWeight: '900' },
  formCard: {
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    padding: Spacing.md,
    gap: 8,
  },
  inputRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inputLabel: { color: Colors.textSecondary, fontSize: 12, fontWeight: '800' },
  numInput: {
    width: 135,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  rankRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rankChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rankChipActive: { backgroundColor: Colors.goldDark, borderColor: Colors.goldDark },
  rankChipText: { color: Colors.textSecondary, fontSize: 11, fontWeight: '800' },
  rankChipTextActive: { color: '#FFFFFF' },
  saveBtn: {
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.goldDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  auditText: { color: Colors.textMuted, fontSize: 10.5, textAlign: 'center', fontVariant: ['tabular-nums'] },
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
  itemMeta: { color: Colors.textSecondary, fontSize: 11, fontWeight: '600' },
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
  deleteBtn: { flex: 0, width: 42, backgroundColor: '#475569' },
  resolveBtn: { backgroundColor: Colors.primaryDark },
  refreshBtn: {
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  actText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '900' },
  diagCard: { gap: 6 },
  voicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
  },
  voiceMuted: { backgroundColor: '#F1F5F9' },
  voiceWarn: { backgroundColor: Colors.goldSoft },
  voiceOk: { backgroundColor: Colors.successSoft },
  voiceErr: { backgroundColor: Colors.dangerSoft },
  voicePillText: { fontSize: 12, fontWeight: '800', color: Colors.textPrimary, flex: 1 },
  selfTestBox: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    padding: Spacing.xs + 2,
    gap: 4,
    backgroundColor: '#FFFFFF',
  },
  selfTestDetail: { fontSize: 11.5, fontWeight: '700', color: Colors.primaryDark, paddingHorizontal: 6, paddingVertical: 4 },
  diagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
  },
  diagLabel: { color: Colors.textSecondary, fontSize: 11.5, fontWeight: '700' },
  diagValue: {
    color: Colors.textPrimary,
    fontSize: 11.5,
    fontWeight: '900',
    maxWidth: '58%',
    fontVariant: ['tabular-nums'],
  },
});
