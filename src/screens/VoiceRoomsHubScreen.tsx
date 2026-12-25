import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AppButton, BannerAdSlot } from '@/components/ui';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import { HANGOUT_TOPICS, type HangoutTopic, type HangoutVoiceRoom } from '@/types';

interface VoiceRoomsHubScreenProps {
  rooms: HangoutVoiceRoom[];
  isBusy: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onBackHome: () => void;
  onCreateRoom: (title: string, topic: HangoutTopic) => Promise<{ ok: boolean; error?: string }>;
  onQuickJoin: () => Promise<{ ok: boolean; error?: string }>;
  onJoinRoom: (roomId: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenFriends: () => void;
  onOpenProfile: () => void;
}

function topicMeta(id: HangoutTopic) {
  return HANGOUT_TOPICS.find((t) => t.id === id) ?? HANGOUT_TOPICS[0];
}

/**
 * Dedicated Voice Rooms Hub tab (non-game hangout rooms — zero spy/word/vote UI).
 * Includes Create Room (title + topic), Quick Join, topic filters, and a live
 * scrollable Available Rooms list.
 */
export function VoiceRoomsHubScreen({
  rooms,
  isBusy,
  errorMessage,
  onClearError,
  onBackHome,
  onCreateRoom,
  onQuickJoin,
  onJoinRoom,
  onOpenFriends,
  onOpenProfile,
}: VoiceRoomsHubScreenProps) {
  const [filterTopic, setFilterTopic] = useState<'all' | HangoutTopic>('all');
  const [createVisible, setCreateVisible] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftTopic, setDraftTopic] = useState<HangoutTopic>('chill');
  const [localError, setLocalError] = useState<string | null>(null);

  const adConfig = services.ads.getAdUnitConfig();

  const visibleRooms = useMemo(
    () =>
      filterTopic === 'all'
        ? rooms
        : rooms.filter((r) => r.topic === filterTopic),
    [filterTopic, rooms],
  );

  const handleCreateSubmit = async () => {
    setLocalError(null);
    const trimmed = draftTitle.trim();
    if (trimmed.length < 2) {
      setLocalError('Enter a room title (2–40 characters).');
      return;
    }
    const res = await onCreateRoom(trimmed, draftTopic);
    if (res.ok) {
      setDraftTitle('');
      setCreateVisible(false);
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <LinearGradient
        colors={['#1E54BF', '#133C96', '#0B2666']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.9 }}
        style={styles.header}
      >
        <View style={styles.headerRow}>
          <Pressable
            onPress={onBackHome}
            accessibilityRole="button"
            accessibilityLabel="Back to Home"
            style={styles.backBtn}
          >
            <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={styles.headerTitle}>Voice Rooms</Text>
            <Text style={styles.headerSub}>Chill live audio hangouts — no game required</Text>
          </View>
          <View style={styles.countBadge}>
            <View style={styles.liveDot} />
            <Text style={styles.countText}>{rooms.length} Live</Text>
          </View>
        </View>

        {/* Primary Action Row: Create Room + Quick Join */}
        <View style={styles.ctaRow}>
          <Pressable
            onPress={() => {
              setLocalError(null);
              onClearError();
              setCreateVisible(true);
            }}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel="Create hangout voice room"
            style={[styles.ctaOuter, Shadows.button]}
          >
            <LinearGradient colors={['#FFD54F', '#F59E0B']} style={styles.ctaBtn}>
              <Ionicons name="add-circle" size={20} color="#451A03" />
              <Text style={styles.ctaGoldText}>Create Room</Text>
            </LinearGradient>
          </Pressable>

          <Pressable
            onPress={() => {
              onClearError();
              void onQuickJoin();
            }}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel="Quick join a live voice room"
            style={[styles.ctaOuter, Shadows.button]}
          >
            <LinearGradient colors={['#38BDF8', '#0284C7']} style={styles.ctaBtn}>
              <Ionicons name="flash" size={19} color="#FFFFFF" />
              <Text style={styles.ctaBlueText}>Quick Join</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </LinearGradient>

      {/* Topic Filter Bar */}
      <View style={styles.filterWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            onPress={() => setFilterTopic('all')}
            style={[styles.filterChip, filterTopic === 'all' && styles.filterChipActive]}
          >
            <Text style={[styles.filterText, filterTopic === 'all' && styles.filterTextActive]}>
              All
            </Text>
          </Pressable>
          {HANGOUT_TOPICS.map((t) => {
            const active = filterTopic === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setFilterTopic(t.id)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {t.emoji} {t.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {errorMessage ? (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color={Colors.dangerDark} />
          <Text style={[Typography.caption, styles.errorText]}>{errorMessage}</Text>
          <Text onPress={onClearError} style={[Typography.micro, styles.dismiss]}>
            OK
          </Text>
        </View>
      ) : null}

      {/* Live Scrollable Available Rooms List */}
      <View style={styles.listSection}>
        <Text style={styles.sectionTitle}>Available Rooms</Text>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
        >
          {visibleRooms.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="mic-outline" size={34} color={Colors.primary} />
              <Text style={[Typography.cardTitle, styles.emptyTitle]}>No rooms live right now</Text>
              <Text style={[Typography.caption, styles.emptySub]}>
                Tap Create Room to start the first hangout!
              </Text>
            </View>
          ) : (
            visibleRooms.map((room) => {
              const meta = topicMeta(room.topic);
              const isFull = room.participants.length >= room.maxSeats;
              return (
                <View key={room.roomId} style={[styles.roomCard, Shadows.card]}>
                  <View style={styles.roomTop}>
                    <View style={styles.topicBadge}>
                      <Text style={styles.topicText}>
                        {meta.emoji} {meta.label}
                      </Text>
                    </View>
                    <View style={styles.listenerChip}>
                      <Ionicons name="people" size={13} color="#0369A1" />
                      <Text style={styles.listenerText}>
                        {room.participants.length}/{room.maxSeats}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.roomMain}>
                    <View style={styles.roomCopy}>
                      <Text style={styles.roomTitle} numberOfLines={1}>
                        {room.title}
                      </Text>
                      <Text style={styles.roomHost} numberOfLines={1}>
                        Host: {room.hostName}
                      </Text>
                    </View>

                    <AppButton
                      label={isFull ? 'Full' : 'Join'}
                      variant={isFull ? 'secondary' : 'primary'}
                      compact
                      disabled={isFull || isBusy}
                      onPress={() => {
                        void onJoinRoom(room.roomId);
                      }}
                    />
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>

      <View style={styles.adWrap}>
        <BannerAdSlot unitId={adConfig.bannerUnitId} isTestMode={adConfig.isTestMode} />
      </View>

      {/* Bottom Nav (Voice Room active) */}
      <View style={styles.bottomNav}>
        <NavTab label="Home" icon="home-outline" onPress={onBackHome} />
        <NavTab label="Voice Room" icon="mic" active onPress={() => undefined} />
        <NavTab label="Friends" icon="people-outline" onPress={onOpenFriends} />
        <NavTab label="Profile" icon="person-outline" onPress={onOpenProfile} />
      </View>

      {/* Create Hangout Room Modal (Title + Topic) */}
      <Modal visible={createVisible} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, Shadows.hero]}>
            <View style={styles.modalHeader}>
              <Text style={[Typography.screenTitle, styles.modalTitle]}>Create Voice Room</Text>
              <Pressable
                onPress={() => setCreateVisible(false)}
                accessibilityRole="button"
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={Colors.textSecondary} />
              </Pressable>
            </View>

            {localError ? (
              <Text style={[Typography.caption, styles.modalError]}>{localError}</Text>
            ) : null}

            <Text style={[Typography.caption, styles.inputLabel]}>Room Title</Text>
            <TextInput
              value={draftTitle}
              onChangeText={(t) => {
                setDraftTitle(t.slice(0, 40));
                setLocalError(null);
              }}
              placeholder="e.g. Evening Chai & Music"
              placeholderTextColor={Colors.textMuted}
              maxLength={40}
              style={styles.input}
            />

            <Text style={[Typography.caption, styles.inputLabel]}>Topic</Text>
            <View style={styles.topicGrid}>
              {HANGOUT_TOPICS.map((t) => {
                const selected = draftTopic === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setDraftTopic(t.id)}
                    style={[styles.topicChoice, selected && styles.topicChoiceActive]}
                  >
                    <Text style={[styles.topicChoiceText, selected && { color: '#FFFFFF' }]}>
                      {t.emoji} {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <AppButton
              label="Go Live"
              variant="gold"
              fullWidth
              loading={isBusy}
              onPress={() => {
                void handleCreateSubmit();
              }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function NavTab({
  label,
  icon,
  active = false,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.navItem}>
      <Ionicons name={icon} size={22} color={active ? '#1D4ED8' : '#64748B'} />
      <Text style={[styles.navLabel, active && { color: '#1D4ED8' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F1F5F9' },
  header: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: Spacing.md,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: { flex: 1 },
  headerTitle: { color: '#FFFFFF', fontSize: 21, fontWeight: '900' },
  headerSub: { color: '#BAE6FD', fontSize: 11.5, fontWeight: '600' },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.4)',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' },
  countText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800', fontVariant: ['tabular-nums'] },
  ctaRow: { flexDirection: 'row', gap: Spacing.sm },
  ctaOuter: { flex: 1, borderRadius: Radii.pill, overflow: 'hidden' },
  ctaBtn: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.7)',
  },
  ctaGoldText: { color: '#451A03', fontSize: 14, fontWeight: '900' },
  ctaBlueText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  filterWrap: { paddingTop: Spacing.sm },
  filterRow: { paddingHorizontal: Spacing.md, gap: 6 },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: Radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterChipActive: { backgroundColor: '#1D4ED8', borderColor: '#1E40AF' },
  filterText: { color: '#334155', fontSize: 12, fontWeight: '800' },
  filterTextActive: { color: '#FFFFFF' },
  errorBanner: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
  errorText: { flex: 1, color: Colors.dangerDark },
  dismiss: { color: Colors.dangerDark, fontWeight: '900' },
  listSection: { flex: 1, paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, gap: 6 },
  sectionTitle: { color: '#0F172A', fontSize: 16, fontWeight: '900' },
  listContent: { gap: Spacing.sm, paddingBottom: Spacing.md },
  roomCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: Spacing.md,
    gap: 8,
  },
  roomTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topicBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: Radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  topicText: { color: '#1D4ED8', fontSize: 11, fontWeight: '800' },
  listenerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E0F2FE',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  listenerText: { color: '#0369A1', fontSize: 11.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  roomMain: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  roomCopy: { flex: 1, gap: 2 },
  roomTitle: { color: '#0F172A', fontSize: 15.5, fontWeight: '900' },
  roomHost: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: Spacing.xl,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { color: '#0F172A' },
  emptySub: { color: '#64748B', textAlign: 'center' },
  adWrap: { paddingHorizontal: Spacing.md, paddingTop: 4, paddingBottom: 2 },
  bottomNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingVertical: 6,
    minHeight: TouchTarget.control,
  },
  navItem: { alignItems: 'center', justifyContent: 'center', gap: 2, minWidth: 64 },
  navLabel: { color: '#64748B', fontSize: 10, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: Colors.backdrop,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    gap: Spacing.sm + 2,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { color: '#0F172A' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalError: { color: Colors.dangerDark },
  inputLabel: { color: '#334155', fontWeight: '800' },
  input: {
    minHeight: 44,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    color: '#0F172A',
    fontSize: 14.5,
    fontWeight: '600',
  },
  topicGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  topicChoice: {
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  topicChoiceActive: { backgroundColor: '#1D4ED8', borderColor: '#1E40AF' },
  topicChoiceText: { color: '#334155', fontSize: 12, fontWeight: '800' },
});
