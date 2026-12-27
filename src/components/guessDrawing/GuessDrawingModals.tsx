import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge } from '@/components/ui';
import { GD_CONSTANTS, GD_FEEDBACK_REASONS } from '@/domain/guessDrawing';
import { DrawingCanvas } from './DrawingCanvas';
import type {
  GuessDrawingFeedbackReason,
  GuessDrawingRankingRow,
  GuessDrawingRoundSummary,
  GuessDrawingWordEntry,
} from '@/types/guessDrawing';

export function WordChoiceModal({
  visible,
  choices,
  secondsLeft,
  onSelect,
  onRefresh,
}: {
  visible: boolean;
  choices: GuessDrawingWordEntry[];
  secondsLeft: number;
  onSelect: (w: GuessDrawingWordEntry) => void;
  onRefresh: () => void;
}) {
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Choose a word to draw</Text>
          <Text style={styles.sub}>{secondsLeft}s remaining</Text>
          <View style={styles.wordGrid}>
            {choices.map((entry) => (
              <Pressable
                key={entry.word}
                onPress={() => onSelect(entry)}
                style={styles.wordTile}
              >
                <Text style={styles.wordTxt}>{entry.word}</Text>
                <Text style={styles.wordCat}>{entry.category}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={onRefresh} style={styles.refreshBtn}>
            <Ionicons name="refresh" size={16} color="#FFFFFF" />
            <Text style={styles.refreshTxt}>Refresh (free)</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function RoundEndSummaryModal({
  visible,
  summary,
  onLike,
  onGift,
  onSaveNotice,
  onOpenFeedback,
}: {
  visible: boolean;
  summary: GuessDrawingRoundSummary | null;
  onLike: () => void;
  onGift: (coins: number) => void;
  onSaveNotice: () => void;
  onOpenFeedback: () => void;
}) {
  if (!visible || !summary) return null;
  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.summaryTopRow}>
            <View>
              <Text style={styles.wordReveal}>Word: {summary.word}</Text>
              <Text style={styles.sub}>
                {summary.guessedCount} player{summary.guessedCount === 1 ? '' : 's'} got it
              </Text>
            </View>
            <Pressable onPress={onSaveNotice} style={styles.dlBtn} accessibilityLabel="Save drawing">
              <Ionicons name="download-outline" size={18} color="#475569" />
            </Pressable>
          </View>

          <DrawingCanvas strokes={summary.strokes} editable={false} compact />

          <View style={styles.giftRow}>
            <Pressable onPress={onLike} style={styles.likePill}>
              <Ionicons name="thumbs-up" size={16} color="#16A34A" />
              <Text style={styles.likeTxt}>Like ({summary.likesCount})</Text>
            </Pressable>
            <Pressable
              onPress={() => onGift(GD_CONSTANTS.giftSmallCoins)}
              style={styles.goldGiftBtn}
            >
              <Ionicons name="star" size={14} color="#78350F" />
              <Text style={styles.goldGiftTxt}>{GD_CONSTANTS.giftSmallCoins} Gold</Text>
            </Pressable>
            <Pressable
              onPress={() => onGift(GD_CONSTANTS.giftLargeCoins)}
              style={styles.goldGiftBtn}
            >
              <Ionicons name="trophy" size={14} color="#78350F" />
              <Text style={styles.goldGiftTxt}>{GD_CONSTANTS.giftLargeCoins} Gold</Text>
            </Pressable>
          </View>

          <Pressable onPress={onOpenFeedback} style={styles.wrongLink}>
            <Text style={styles.wrongLinkTxt}>Something Wrong?</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function FeedbackModal({
  visible,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (reasons: GuessDrawingFeedbackReason[]) => void;
}) {
  const [selected, setSelected] = useState<GuessDrawingFeedbackReason[]>([]);
  if (!visible) return null;

  const toggle = (reason: GuessDrawingFeedbackReason) => {
    setSelected((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason],
    );
  };

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Reasons for Improvements</Text>
          <View style={{ width: '100%', gap: 8 }}>
            {GD_FEEDBACK_REASONS.map((r) => {
              const active = selected.includes(r);
              return (
                <Pressable
                  key={r}
                  onPress={() => toggle(r)}
                  style={[styles.reasonRow, active && styles.reasonRowActive]}
                >
                  <Ionicons
                    name={active ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={active ? '#5BB040' : '#94A3B8'}
                  />
                  <Text style={styles.reasonTxt}>{r}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.btnPair}>
            <Pressable onPress={onClose} style={styles.cancelBtn}>
              <Text style={styles.cancelTxt}>Cancel</Text>
            </Pressable>
            <Pressable
              disabled={selected.length === 0}
              onPress={() => {
                onSubmit(selected);
                setSelected([]);
                onClose();
              }}
              style={[styles.submitBtn, selected.length === 0 && { opacity: 0.5 }]}
            >
              <Text style={styles.submitTxt}>SUBMIT</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function GameOverPodiumModal({
  visible,
  rankings,
  onGotIt,
}: {
  visible: boolean;
  rankings: GuessDrawingRankingRow[];
  onGotIt: () => void;
}) {
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <LinearGradient colors={['#FDE047', '#F59E0B']} style={styles.ribbon}>
            <Ionicons name="trophy" size={18} color="#78350F" />
            <Text style={styles.ribbonTxt}>Game Over</Text>
          </LinearGradient>

          <ScrollView style={{ maxHeight: 240, width: '100%' }}>
            {rankings.map((row) => (
              <View key={row.playerId} style={styles.rankRow}>
                <Text style={styles.placeTxt}>#{row.place}</Text>
                <AvatarBadge avatarId={row.avatarId} dpUri={row.dpUri} size={32} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rankName} numberOfLines={1}>{row.displayName}</Text>
                  <Text style={styles.rankXp}>EXP +{row.xpEarned}</Text>
                </View>
                <Text style={styles.rankScore}>{row.score} pts</Text>
              </View>
            ))}
          </ScrollView>

          <Pressable onPress={onGotIt} style={styles.gotItBtn}>
            <Text style={styles.gotItTxt}>Got It</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function GuessDrawingRulesModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  if (!visible) return null;
  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Guess My Drawing Rules</Text>
          <ScrollView style={{ maxHeight: 260, width: '100%' }}>
            <Text style={styles.ruleHeading}>1. Players</Text>
            <Text style={styles.ruleBody}>2–6 real players per room.</Text>
            <Text style={styles.ruleHeading}>2. Rules</Text>
            <Text style={styles.ruleBody}>
              Players take turns drawing the secret word using pens, markers, brushes, highlighters, colors, and eraser tools. No writing the exact answer on the board or leaking it in chat! Guessers type their answers in text chat (no voice clutter).
            </Text>
            <Text style={styles.ruleHeading}>3. Settlement Rules</Text>
            <Text style={styles.ruleBody}>
              Earlier correct guesses earn more points (+8, +6, +4, +3). The drawer earns +2 points for each correct guesser. When only 1 guesser remains, the countdown drops to 10s! Rankings and EXP are awarded at Game Over.
            </Text>
          </ScrollView>
          <Pressable onPress={onClose} style={styles.gotItBtn}>
            <Text style={styles.gotItTxt}>Got It</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    gap: 12,
    borderWidth: 2,
    borderColor: '#66BB4B',
  },
  title: { color: '#1E293B', fontSize: 18, fontWeight: '900' },
  wordReveal: { color: '#16A34A', fontSize: 19, fontWeight: '900' },
  sub: { color: '#64748B', fontSize: 12.5, fontWeight: '700' },
  wordGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%' },
  wordTile: {
    width: '47%',
    backgroundColor: '#FFF3CC',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderBottomWidth: 4,
    borderBottomColor: '#D97706',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  wordTxt: { color: '#451A03', fontSize: 15, fontWeight: '900' },
  wordCat: { color: '#92400E', fontSize: 10.5, fontWeight: '700', marginTop: 2 },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#66BB4B',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
  },
  refreshTxt: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
  summaryTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dlBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftRow: { flexDirection: 'row', gap: 8, width: '100%', justifyContent: 'center' },
  likePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  likeTxt: { color: '#15803D', fontSize: 12, fontWeight: '900' },
  goldGiftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF08A',
    borderWidth: 1,
    borderColor: '#EAB308',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  goldGiftTxt: { color: '#78350F', fontSize: 12, fontWeight: '900' },
  wrongLink: { paddingVertical: 2 },
  wrongLinkTxt: { color: '#EF4444', fontSize: 12.5, fontWeight: '800', textDecorationLine: 'underline' },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  reasonRowActive: { backgroundColor: '#F0FDF4', borderColor: '#66BB4B' },
  reasonTxt: { color: '#1E293B', fontSize: 13, fontWeight: '700' },
  btnPair: { flexDirection: 'row', gap: 10, width: '100%' },
  cancelBtn: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTxt: { color: '#475569', fontWeight: '800' },
  submitBtn: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    backgroundColor: '#66BB4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitTxt: { color: '#FFFFFF', fontWeight: '900' },
  ribbon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 26,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFBEB',
    elevation: 3,
  },
  ribbonTxt: { color: '#78350F', fontSize: 18, fontWeight: '900' },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  placeTxt: { width: 28, color: '#D97706', fontSize: 14, fontWeight: '900' },
  rankName: { color: '#1E293B', fontSize: 13.5, fontWeight: '800' },
  rankXp: { color: '#16A34A', fontSize: 11, fontWeight: '700' },
  rankScore: { color: '#0F172A', fontSize: 14, fontWeight: '900' },
  gotItBtn: {
    width: '100%',
    height: 44,
    borderRadius: 999,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gotItTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  ruleHeading: { color: '#15803D', fontSize: 14, fontWeight: '900', marginTop: 8, marginBottom: 2 },
  ruleBody: { color: '#334155', fontSize: 12.5, fontWeight: '600', lineHeight: 18 },
});
