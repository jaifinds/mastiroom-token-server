import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge, BannerAdSlot } from '@/components/ui';
import { PlayerPreviewModal, RoomSidebarDrawer } from '@/components/modals';
import {
  resolveChatBubbleStyle,
  resolveNameStyleColor,
  resolveTitleTag,
} from '@/domain/cosmeticStyles';
import { sanitizePublicCosmetics } from '@/domain/publicCosmetics';
import { useKeyboardHeight } from '@/hooks';
import { INPUT_LIMITS } from '@/security';
import { isUserBlocked } from '@/services/firebase';
import { services } from '@/services/ServiceContainer';
import { Radii, Spacing } from '@/theme';
import {
  HANGOUT_TOPICS,
  type HangoutParticipant,
  type HangoutVoiceRoom,
  type PlayerProfile,
  type RoomPlayer,
  type VoiceRoomState,
} from '@/types';

interface HangoutRoomScreenProps {
  player: PlayerProfile;
  room: HangoutVoiceRoom;
  voice: VoiceRoomState;
  isVoiceReconnecting?: boolean;
  errorMessage: string | null;
  onClearError: () => void;
  onLeave: () => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onSendMessage: (text: string) => Promise<{ ok: boolean; error?: string }>;
}

function toPreviewPlayer(p: HangoutParticipant): RoomPlayer {
  return {
    id: p.id,
    playerTag: p.playerTag,
    displayName: p.displayName,
    avatarId: p.avatarId,
    dpUri: p.dpUri ?? null,
    badgeId: p.badgeId,
    rank: p.rank,
    level: p.level,
    age: p.age ?? null,
    gender: p.gender ?? null,
    equippedCosmetics: sanitizePublicCosmetics(p.equippedCosmetics),
    seatIndex: p.seatIndex,
    isHost: p.isHost,
    isReady: false,
    isSpeaking: p.isSpeaking,
    isMuted: p.isMuted,
    isConnected: true,
    hasVotedCategory: false,
    hasVotedPlayer: false,
    isBot: false,
  };
}

/**
 * Non-game live voice hangout room.
 * Includes LiveKit audio seats (8 seats), mic mute/unmute, speaker toggle,
 * DP tap public-profile preview, and non-overlapping scrollable chat.
 * ZERO spy / word / category / voting game UI.
 */
export function HangoutRoomScreen({
  player,
  room,
  voice,
  isVoiceReconnecting = false,
  errorMessage,
  onClearError,
  onLeave,
  onToggleMic,
  onToggleSpeaker,
  onSendMessage,
}: HangoutRoomScreenProps) {
  const [chatDraft, setChatDraft] = useState('');
  const [previewUser, setPreviewUser] = useState<HangoutParticipant | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [safetyPickerVisible, setSafetyPickerVisible] = useState(false);
  const chatScrollRef = useRef<ScrollView>(null);
  const keyboardHeight = useKeyboardHeight();
  const isKeyboardOpen = keyboardHeight > 0;
  const adConfig = services.ads.getAdUnitConfig();
  const topic = HANGOUT_TOPICS.find((t) => t.id === room.topic) ?? HANGOUT_TOPICS[0];

  useEffect(() => {
    chatScrollRef.current?.scrollToEnd({ animated: true });
  }, [room.messages.length]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (safetyPickerVisible) {
        setSafetyPickerVisible(false);
        return true;
      }
      if (menuVisible) {
        setMenuVisible(false);
        return true;
      }
      if (previewUser) {
        setPreviewUser(null);
        return true;
      }
      if (leaveConfirmVisible) {
        setLeaveConfirmVisible(false);
        return true;
      }
      setLeaveConfirmVisible(true);
      return true;
    });
    return () => sub.remove();
  }, [leaveConfirmVisible, menuVisible, previewUser, safetyPickerVisible]);

  const seats = Array.from({ length: room.maxSeats }, (_, idx) =>
    room.participants.find((p) => p.seatIndex === idx) ?? null,
  );

  const handleSend = async () => {
    if (!chatDraft.trim()) return;
    const res = await onSendMessage(chatDraft);
    if (res.ok) setChatDraft('');
  };

  return (
    <LinearGradient colors={['#1B4FB8', '#103582', '#0A225A']} style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={[
            styles.flex,
            Platform.OS === 'android' && keyboardHeight > 0
              ? { paddingBottom: keyboardHeight }
              : null,
          ]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          {/* Header */}
          <View style={styles.header}>
            <Pressable
              onPress={() => setMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Open room menu"
              style={styles.iconBtn}
            >
              <Ionicons name="menu" size={22} color="#FFFFFF" />
            </Pressable>

            <View style={styles.headerCopy}>
              <Text style={styles.roomTitle} numberOfLines={1}>
                {room.title}
              </Text>
              <View style={styles.metaRow}>
                <Text style={styles.topicText}>
                  {topic.emoji} {topic.label}
                </Text>
                <Text style={styles.dot}>•</Text>
                <Text style={styles.countText}>
                  {room.participants.length}/{room.maxSeats} listening
                </Text>
              </View>
            </View>

            <View style={styles.liveChip}>
              <View
                style={[
                  styles.liveDot,
                  (isVoiceReconnecting || voice.connectionState === 'reconnecting') && {
                    backgroundColor: '#FACC15',
                  },
                ]}
              />
              <Text style={styles.liveLabel}>
                {isVoiceReconnecting || voice.connectionState === 'reconnecting'
                  ? 'Reconnecting...'
                  : voice.connectionState === 'connected'
                    ? 'LIVE'
                    : 'AUDIO'}
              </Text>
            </View>
          </View>

          {errorMessage ? (
            <View style={styles.errorBar}>
              <Text style={styles.errorText} numberOfLines={2}>
                {errorMessage}
              </Text>
              <Text onPress={onClearError} style={styles.dismissText}>
                OK
              </Text>
            </View>
          ) : null}

          {/* 8 Live Audio Seats (Bare circular DPs, tap any DP to preview profile) */}
          <View style={styles.seatsArea}>
            <View style={styles.seatsGrid}>
              {seats.map((seat, idx) => {
                if (!seat) {
                  return (
                    <View key={`empty-${idx}`} style={styles.seat}>
                      <View style={styles.emptyCircle}>
                        <Ionicons name="mic-outline" size={20} color="rgba(255,255,255,0.45)" />
                      </View>
                      <Text style={styles.emptyLabel}>Seat {idx + 1}</Text>
                    </View>
                  );
                }
                const speaking = seat.isSpeaking && !seat.isMuted;
                const seatCos = sanitizePublicCosmetics(seat.equippedCosmetics);
                const seatNameColor = seatCos.equippedNameStyleId
                  ? resolveNameStyleColor(seatCos.equippedNameStyleId)
                  : '#FFFFFF';
                const seatTitle = resolveTitleTag(seatCos.equippedTitleId);
                return (
                  <Pressable
                    key={seat.id}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setPreviewUser(seat);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${seat.displayName}'s profile`}
                    style={styles.seat}
                  >
                    <View style={[styles.avatarRing, speaking && styles.avatarSpeaking]}>
                      <AvatarBadge
                        avatarId={seatCos.equippedAvatarStyleId ?? seat.avatarId}
                        dpUri={seat.dpUri}
                        badgeId={seat.badgeId}
                        frameId={seatCos.equippedFrameId}
                        size={54}
                        showBadge={false}
                        ringColor={speaking ? '#7DD3FC' : 'rgba(255,255,255,0.85)'}
                      />
                      <View style={styles.seatNum}>
                        <Text style={styles.seatNumText}>{idx + 1}</Text>
                      </View>
                      {seat.isMuted ? (
                        <View style={styles.mutePin}>
                          <Ionicons name="mic-off" size={10} color="#FFFFFF" />
                        </View>
                      ) : speaking ? (
                        <View style={styles.liveMicPin}>
                          <Ionicons name="mic" size={10} color="#FFFFFF" />
                        </View>
                      ) : null}
                    </View>
                    <Text
                      style={[styles.seatName, { color: seatNameColor }]}
                      numberOfLines={1}
                    >
                      {seat.isHost ? '👑 ' : ''}
                      {seat.displayName}
                      {seat.id === player.id ? ' (You)' : ''}
                    </Text>
                    {seatTitle ? (
                      <View
                        style={{
                          backgroundColor: seatTitle.bg,
                          borderRadius: 5,
                          paddingHorizontal: 4,
                          paddingVertical: 1,
                        }}
                      >
                        <Text style={{ color: seatTitle.fg, fontSize: 7.5, fontWeight: '900' }}>
                          {seatTitle.text}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Non-overlapping Scrollable Hangout Chat */}
          <View style={styles.chatLog}>
            <ScrollView
              ref={chatScrollRef}
              nestedScrollEnabled
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator
              contentContainerStyle={styles.chatLogContent}
            >
              {room.messages.length === 0 ? (
                <Text style={styles.chatEmpty}>Say hi to start chatting!</Text>
              ) : (
                room.messages
                  .filter((m) => !isUserBlocked(m.senderId))
                  .map((m) => {
                    const sender = room.participants.find((p) => p.id === m.senderId);
                    const senderCos = sanitizePublicCosmetics(sender?.equippedCosmetics);
                    const bubble = resolveChatBubbleStyle(senderCos.equippedChatBubbleId);
                    const nameClr = senderCos.equippedNameStyleId
                      ? resolveNameStyleColor(senderCos.equippedNameStyleId)
                      : null;
                    const title = resolveTitleTag(senderCos.equippedTitleId);
                    return (
                      <View
                        key={m.id}
                        style={
                          bubble
                            ? {
                                backgroundColor: bubble.bg,
                                borderWidth: 1,
                                borderColor: bubble.border,
                                borderRadius: 9,
                                paddingHorizontal: 7,
                                paddingVertical: 2,
                              }
                            : undefined
                        }
                      >
                        <Text
                          style={[
                            styles.chatLine,
                            bubble ? { color: bubble.textColor } : undefined,
                          ]}
                        >
                          <Text
                            style={[
                              styles.chatSender,
                              nameClr && nameClr !== '#FFFFFF' ? { color: nameClr } : undefined,
                            ]}
                          >
                            {title ? `[${title.text}] ` : ''}
                            {m.senderName}:{' '}
                          </Text>
                          {m.text}
                        </Text>
                      </View>
                    );
                  })
              )}
            </ScrollView>
          </View>

          {/* Chat Input + Audio Controls */}
          <View style={styles.chatBar}>
            <TextInput
              value={chatDraft}
              onChangeText={(t) => setChatDraft(t.slice(0, INPUT_LIMITS.chatMaxLength))}
              placeholder="Send a chat message..."
              placeholderTextColor="rgba(226,232,240,0.65)"
              maxLength={INPUT_LIMITS.chatMaxLength}
              onSubmitEditing={() => {
                void handleSend();
              }}
              returnKeyType="send"
              style={styles.chatInput}
            />
            <Pressable
              onPress={() => {
                void handleSend();
              }}
              accessibilityRole="button"
              accessibilityLabel="Send chat message"
              style={styles.sendBtn}
            >
              <Ionicons name="send" size={16} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.audioBar}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                onToggleMic();
              }}
              accessibilityRole="button"
              accessibilityLabel={voice.isMicEnabled ? 'Mute microphone' : 'Unmute microphone'}
              style={[
                styles.controlBtn,
                voice.isMicEnabled ? styles.micOn : styles.micOff,
              ]}
            >
              <Ionicons
                name={voice.isMicEnabled ? 'mic' : 'mic-off'}
                size={20}
                color="#FFFFFF"
              />
              <Text style={styles.controlText}>
                {voice.isMicEnabled ? 'Mic On' : 'Muted'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                onToggleSpeaker();
              }}
              accessibilityRole="button"
              accessibilityLabel={voice.isSpeakerEnabled ? 'Mute speaker' : 'Unmute speaker'}
              style={[
                styles.controlBtn,
                voice.isSpeakerEnabled ? styles.speakerOn : styles.micOff,
              ]}
            >
              <Ionicons
                name={voice.isSpeakerEnabled ? 'volume-high' : 'volume-mute'}
                size={20}
                color="#FFFFFF"
              />
              <Text style={styles.controlText}>
                {voice.isSpeakerEnabled ? 'Speaker' : 'Deafened'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setLeaveConfirmVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Leave hangout room"
              style={[styles.controlBtn, styles.leaveBtn]}
            >
              <Ionicons name="exit-outline" size={20} color="#FECACA" />
              <Text style={[styles.controlText, { color: '#FECACA' }]}>Leave</Text>
            </Pressable>
          </View>

          {!isKeyboardOpen ? (
            <View style={styles.adWrap}>
              <BannerAdSlot unitId={adConfig.bannerUnitId} isTestMode={adConfig.isTestMode} />
            </View>
          ) : null}
        </KeyboardAvoidingView>

        <PlayerPreviewModal
          visible={previewUser !== null}
          player={previewUser ? toPreviewPlayer(previewUser) : null}
          viewerUid={player.id}
          reportContext="hangout_room"
          roomCode={room.roomId}
          localXp={previewUser?.id === player.id ? player.xp : undefined}
          bannerId={previewUser?.equippedCosmetics?.equippedBannerId}
          frameId={previewUser?.equippedCosmetics?.equippedFrameId}
          nameStyleId={previewUser?.equippedCosmetics?.equippedNameStyleId}
          titleId={previewUser?.equippedCosmetics?.equippedTitleId}
          onClose={() => setPreviewUser(null)}
        />

        <RoomSidebarDrawer
          visible={menuVisible}
          title={room.title}
          subtitle={`${topic.emoji} ${topic.label} • ${room.participants.length}/${room.maxSeats} listening`}
          isMicEnabled={voice.isMicEnabled}
          isSpeakerEnabled={voice.isSpeakerEnabled}
          leaveLabel="Leave Room"
          onClose={() => setMenuVisible(false)}
          onToggleMic={onToggleMic}
          onToggleSpeaker={onToggleSpeaker}
          onOpenSafetyReport={() => setSafetyPickerVisible(true)}
          onRequestLeave={() => setLeaveConfirmVisible(true)}
        />

        <Modal visible={safetyPickerVisible} transparent animationType="fade" statusBarTranslucent>
          <Pressable style={styles.overlayBackdrop} onPress={() => setSafetyPickerVisible(false)}>
            <Pressable style={styles.overlayCard} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.overlayTitle}>Safety &amp; Report</Text>
              <Text style={styles.overlayBody}>Tap a member to report or block them.</Text>
              {room.participants.filter((p) => p.id !== player.id).length === 0 ? (
                <Text style={styles.overlayBody}>No other members in this room right now.</Text>
              ) : (
                room.participants
                  .filter((p) => p.id !== player.id)
                  .map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setSafetyPickerVisible(false);
                        setPreviewUser(p);
                      }}
                      style={styles.safetyRowBtn}
                    >
                      <Text style={styles.safetyRowText}>{p.displayName}</Text>
                      <Ionicons name="shield-outline" size={16} color="#FCA5A5" />
                    </Pressable>
                  ))
              )}
              <Pressable onPress={() => setSafetyPickerVisible(false)} style={styles.stayBtn}>
                <Text style={styles.stayText}>Close</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>

        <Modal visible={leaveConfirmVisible} transparent animationType="fade" statusBarTranslucent>
          <View style={styles.overlayBackdrop}>
            <View style={styles.overlayCard}>
              <Text style={styles.overlayTitle}>Leave this room?</Text>
              <Text style={styles.overlayBody}>
                You can rejoin anytime from the Voice Rooms hub. No coins are deducted.
              </Text>
              <View style={styles.overlayActions}>
                <Pressable onPress={() => setLeaveConfirmVisible(false)} style={styles.stayBtn}>
                  <Text style={styles.stayText}>Stay</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setLeaveConfirmVisible(false);
                    onLeave();
                  }}
                  style={styles.leaveConfirmBtn}
                >
                  <Text style={styles.stayText}>Leave Room</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: { flex: 1 },
  flex: { flex: 1, gap: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.xs,
    gap: Spacing.sm,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: { flex: 1 },
  roomTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  topicText: { color: '#BAE6FD', fontSize: 12, fontWeight: '700' },
  dot: { color: 'rgba(255,255,255,0.45)' },
  countText: { color: '#E0F2FE', fontSize: 11.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.45)',
    borderRadius: Radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' },
  liveLabel: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  overlayBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4,12,38,0.78)',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  overlayCard: {
    backgroundColor: '#103582',
    borderRadius: Radii.xl,
    borderWidth: 1.5,
    borderColor: 'rgba(147,197,253,0.45)',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  overlayTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', textAlign: 'center' },
  overlayBody: { color: '#E0F2FE', fontSize: 13, textAlign: 'center', lineHeight: 18 },
  overlayActions: { flexDirection: 'row', gap: Spacing.sm, marginTop: 6 },
  stayBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveConfirmBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.pill,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stayText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
  safetyRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 42,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: Spacing.md,
  },
  safetyRowText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  errorBar: {
    marginHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    gap: 8,
  },
  errorText: { flex: 1, color: '#991B1B', fontSize: 12, fontWeight: '700' },
  dismissText: { color: '#991B1B', fontSize: 11, fontWeight: '900' },
  seatsArea: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.sm },
  seatsGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  seat: { width: '25%', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  avatarRing: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarSpeaking: {
    backgroundColor: 'rgba(56,189,248,0.3)',
    borderWidth: 2,
    borderColor: '#7DD3FC',
  },
  seatNum: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#2563EB',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatNumText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900', fontVariant: ['tabular-nums'] },
  mutePin: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveMicPin: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#22C55E',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatName: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', maxWidth: '100%' },
  emptyCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 10.5, fontWeight: '700' },
  chatLog: {
    marginHorizontal: Spacing.md,
    height: 132,
    flexShrink: 0,
    backgroundColor: 'rgba(6,24,72,0.58)',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,0.22)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
  },
  chatLogContent: { gap: 5, paddingBottom: 4 },
  chatEmpty: { color: 'rgba(226,232,240,0.6)', fontSize: 12 },
  chatLine: { color: '#F1F5F9', fontSize: 12.5, lineHeight: 17, fontWeight: '600' },
  chatSender: { color: '#7DD3FC', fontWeight: '900' },
  chatBar: {
    marginHorizontal: Spacing.md,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,38,94,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,0.32)',
    borderRadius: Radii.pill,
    paddingLeft: Spacing.md,
    paddingRight: 5,
    paddingVertical: 4,
  },
  chatInput: { flex: 1, minHeight: 36, color: '#FFFFFF', fontSize: 13.5 },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioBar: {
    flexShrink: 0,
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    gap: 8,
  },
  controlBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: Radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  micOn: { backgroundColor: '#16A34A' },
  speakerOn: { backgroundColor: '#0284C7' },
  micOff: { backgroundColor: '#DC2626' },
  leaveBtn: { backgroundColor: 'rgba(239,68,68,0.2)', borderWidth: 1, borderColor: '#FCA5A5' },
  controlText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  adWrap: { flexShrink: 0, paddingHorizontal: Spacing.md, paddingBottom: 4 },
});
