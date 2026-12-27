import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import {
  EmptyPlayerSlot,
  EventLog,
  FloatingStatusBanner,
  HonorEntryToast,
  MicPermissionBanner,
  PlayerSlot,
  TurnBanner,
} from '@/components/room';
import {
  CategoryVoteModal,
  FriendsModal,
  PlayerPreviewModal,
  ResultsModal,
  RoomSidebarDrawer,
  RulesModal,
  SubmitWordsModal,
  WordRevealOverlay,
} from '@/components/modals';
import { BannerAdSlot, TurnReactionOverlay } from '@/components/ui';
import { ECONOMY_CONFIG } from '@/constants';
import { resolveUnlockedEmojis } from '@/domain/cosmeticStyles';
import {
  TURN_REACTION_COSTS,
  TURN_REACTION_TTL_MS,
  createTurnReactionEvent,
  type TurnReactionEvent,
  type TurnReactionKind,
} from '@/domain/turnReactions';
import { computeExitPenalty, isActiveMidGamePhase } from '@/domain/voiceRecovery';
import { useCountdown, useKeyboardHeight, type LevelUpFeedback } from '@/hooks';
import { INPUT_LIMITS } from '@/security';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Shadows, Spacing, Typography } from '@/theme';
import type {
  CategoryId,
  CustomWordSubmission,
  FriendEntry,
  HonorAnnouncement,
  PlayerProfile,
  PrivatePlayerState,
  RoomPlayer,
  RoomPublicState,
  VoiceRoomState,
} from '@/types';

interface VoiceRoomScreenProps {
  player: PlayerProfile;
  room: RoomPublicState;
  privateState: PrivatePlayerState | null;
  voice: VoiceRoomState;
  coinBalance: number;
  equippedFrameId?: string;
  entryEffectId?: string;
  chatBubbleId?: string;
  emojiPackIds?: string[];
  nameStyleId?: string;
  bannerId?: string;
  titleId?: string;
  honorToast: HonorAnnouncement | null;
  friends: FriendEntry[];
  suggestedFriends: FriendEntry[];
  friendsFeedback: { kind: 'success' | 'error'; message: string } | null;
  levelUpFeedback: LevelUpFeedback | null;
  selectedCategory: CategoryId | null;
  selectedVoteTargetId: string | null;
  isTransitioning: boolean;
  isInterstitialShowing: boolean;
  autoStartCountdown?: number | null;
  isVoiceReconnecting?: boolean;
  wordSubmissions?: CustomWordSubmission[];
  onSubmitWordPair?: (
    categoryId: CategoryId | null,
    villagerWord: string,
    spyWord: string,
  ) => Promise<{ ok: boolean; errorMessage?: string }>;
  errorMessage: string | null;
  onClearError: () => void;
  onClearFriendsFeedback: () => void;
  onLeaveRoom: (applyExitPenalty?: boolean) => void;
  onReadyToggle: () => void;
  onVoteCategory: (categoryId: CategoryId) => void;
  onContinueFromWordReveal: () => void;
  onDoneSpeakingNextTurn: () => void;
  onSelectVoteTarget: (targetId: string) => void;
  onConfirmVote: () => void;
  onPlayNextRound: () => void;
  onJoinAnotherRoom: () => void;
  onEarnCoinsFromResults: () => void;
  onReturnToLobby: () => void;
  onRetryMicPermission: () => void;
  onAddFriend: (tagOrId: string) => void;
  onRemoveFriend: (friendId: string) => void;
  onInviteFriend: (friendId: string, roomCode: string) => void;
  onJoinFriendRoom: (roomCode: string) => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onSendChat: (text: string) => { ok: boolean; errorMessage?: string };
}

/**
 * Graphic-rich In-Game Voice Room matching UI reference 3:
 * - Clean royal-blue cityscape stage with subtle gear/skyline silhouettes.
 * - Top riveted metallic plaque (`ID`, `Category`, `My word`).
 * - Top-left glowing cyan timer pill.
 * - Bare circular DPs (zero oversized white blocks!) with compact seat badges & speaking mic bubble.
 * - Centered open-stage `"Player X is speaking"` / `"Your turn"` + tapered cyan waveform (NO manual Vote Now button).
 * - Always-visible, readable, scrollable dark translucent chat log + quick chatbox + emoji toggle.
 */
export function VoiceRoomScreen({
  player,
  room,
  privateState,
  voice,
  coinBalance,
  equippedFrameId,
  entryEffectId,
  chatBubbleId,
  emojiPackIds,
  nameStyleId,
  bannerId,
  titleId,
  honorToast,
  friends,
  suggestedFriends,
  friendsFeedback,
  levelUpFeedback,
  selectedCategory,
  selectedVoteTargetId,
  isTransitioning,
  isInterstitialShowing,
  autoStartCountdown = null,
  isVoiceReconnecting = false,
  wordSubmissions = [],
  onSubmitWordPair,
  errorMessage,
  onClearError,
  onClearFriendsFeedback,
  onLeaveRoom,
  onReadyToggle,
  onVoteCategory,
  onContinueFromWordReveal,
  onDoneSpeakingNextTurn,
  onSelectVoteTarget,
  onConfirmVote,
  onPlayNextRound,
  onJoinAnotherRoom,
  onEarnCoinsFromResults,
  onReturnToLobby,
  onRetryMicPermission,
  onAddFriend,
  onRemoveFriend,
  onInviteFriend,
  onJoinFriendRoom,
  onToggleMic,
  onToggleSpeaker,
  onSendChat,
}: VoiceRoomScreenProps) {
  const [rulesVisible, setRulesVisible] = useState(false);
  const [friendsVisible, setFriendsVisible] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [submitWordsVisible, setSubmitWordsVisible] = useState(false);
  const [safetyPickerVisible, setSafetyPickerVisible] = useState(false);
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [previewPlayer, setPreviewPlayer] = useState<RoomPlayer | null>(null);
  const [copied, setCopied] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [floatingEmoji, setFloatingEmoji] = useState<string | null>(null);
  const [activeTurnReaction, setActiveTurnReaction] = useState<TurnReactionEvent | null>(null);
  const [reactionToastError, setReactionToastError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeTurnReaction) return;
    const waitMs = Math.max(0, activeTurnReaction.expiresAtMs - Date.now());
    const t = setTimeout(() => setActiveTurnReaction(null), waitMs + 20);
    return () => clearTimeout(t);
  }, [activeTurnReaction]);

  const handleSendTurnReaction = async (kind: TurnReactionKind, target: RoomPlayer) => {
    const cost = TURN_REACTION_COSTS[kind];
    if (coinBalance < cost) {
      setReactionToastError(`Need ${cost} Gold to send ${kind}. Watch a rewarded ad!`);
      setTimeout(() => setReactionToastError(null), 2400);
      return;
    }
    if (!services.economy.spendGoldAction) {
      setReactionToastError('Gold action service unavailable.');
      setTimeout(() => setReactionToastError(null), 2400);
      return;
    }
    const debit = await services.economy.spendGoldAction(
      `spy_rx:${room.roomId}:${kind}:${target.id}:${Date.now()}`,
      cost,
      'social_gift',
      `${kind === 'egg' ? 'Egg' : 'Rose'} on ${target.displayName} (-${cost} Gold)`,
    );
    if (!debit.ok) {
      setReactionToastError(debit.errorMessage ?? 'Could not spend Gold right now.');
      setTimeout(() => setReactionToastError(null), 2400);
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const ev = createTurnReactionEvent(
      kind,
      { id: player.id, displayName: player.displayName },
      { id: target.id, displayName: target.displayName },
    );
    setActiveTurnReaction({ ...ev, expiresAtMs: Date.now() + TURN_REACTION_TTL_MS });
  };

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emojiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const secondsLeft = useCountdown(room.phaseDeadlineMs);
  const keyboardHeight = useKeyboardHeight();
  const isKeyboardOpen = keyboardHeight > 0;
  const adConfig = services.ads.getAdUnitConfig();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (emojiTimerRef.current) clearTimeout(emojiTimerRef.current);
    };
  }, []);

  const handleCopyCode = async () => {
    try {
      await Clipboard.setStringAsync(room.roomCode);
      void Haptics.selectionAsync();
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in headless tests/simulators
    }
  };

  const triggerEmoji = (emoji: string) => {
    void Haptics.selectionAsync();
    setFloatingEmoji(emoji);
    setEmojiPickerOpen(false);
    if (emojiTimerRef.current) clearTimeout(emojiTimerRef.current);
    emojiTimerRef.current = setTimeout(() => setFloatingEmoji(null), 2400);
  };

  const handleSendChat = () => {
    if (!chatDraft.trim()) return;
    const res = onSendChat(chatDraft);
    if (res.ok) {
      setChatDraft('');
    }
  };

  const isMidGameActive = isActiveMidGamePhase(room.phase);
  const exitInfo = computeExitPenalty(room.phase, coinBalance, ECONOMY_CONFIG.earlyExitPenaltyCoins);
  const actualExitPenalty = exitInfo.deduction;

  const handleMenuExitPress = () => {
    setMenuVisible(false);
    setLeaveConfirmVisible(true);
  };

  const handleShareInvite = async () => {
    setMenuVisible(false);
    try {
      await Share.share({
        message: `Join my Jokoo voice game! Room code: ${room.roomCode} (${room.isWordlessSpy ? 'Wordless Spy' : "Who's the Spy"}) — Dimag Lagao, Games Khelo!`,
      });
    } catch {
      void handleCopyCode();
    }
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (safetyPickerVisible) {
        setSafetyPickerVisible(false);
        return true;
      }
      if (submitWordsVisible) {
        setSubmitWordsVisible(false);
        return true;
      }
      if (previewPlayer) {
        setPreviewPlayer(null);
        return true;
      }
      if (menuVisible) {
        setMenuVisible(false);
        return true;
      }
      if (rulesVisible) {
        setRulesVisible(false);
        return true;
      }
      if (friendsVisible) {
        setFriendsVisible(false);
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
  }, [
    friendsVisible,
    leaveConfirmVisible,
    menuVisible,
    previewPlayer,
    rulesVisible,
    safetyPickerVisible,
    submitWordsVisible,
  ]);

  const localPlayer = room.players.find((p) => p.id === player.id);
  const canVoteOthers = room.phase === 'PLAYER_VOTE' && !(localPlayer?.hasVotedPlayer ?? false);

  const seatSlots = Array.from({ length: 6 }, (_, idx) => room.players[idx] ?? null);
  const leftSlots = seatSlots.slice(0, 3);
  const rightSlots = seatSlots.slice(3, 6);

  const renderSeat = (
    seatPlayer: RoomPublicState['players'][number] | null,
    seatIdx: number,
    side: 'left' | 'right',
  ) => {
    if (!seatPlayer) {
      return <EmptyPlayerSlot key={`empty-${seatIdx}`} seatNumber={seatIdx + 1} />;
    }

    const isCurrentTurnSpeaker =
      room.phase === 'DISCUSSION' && room.turnState?.activeSpeakerPlayerId === seatPlayer.id;
    const hasFinishedTurn =
      room.phase === 'DISCUSSION' &&
      (room.turnState?.completedTurnPlayerIds.includes(seatPlayer.id) ?? false);

    const seatCosmetics = seatPlayer.equippedCosmetics;
    const isSelf = seatPlayer.id === player.id;
    return (
      <PlayerSlot
        key={seatPlayer.id}
        player={seatPlayer}
        isLocal={isSelf}
        phase={room.phase}
        columnSide={side}
        isVoteTarget={selectedVoteTargetId === seatPlayer.id}
        canSelectToVote={canVoteOthers && !isSelf}
        isCurrentTurnSpeaker={isCurrentTurnSpeaker}
        hasFinishedTurn={hasFinishedTurn}
        floatingEmoji={isSelf ? floatingEmoji : null}
        frameId={isSelf ? equippedFrameId : seatCosmetics?.equippedFrameId}
        nameStyleId={isSelf ? nameStyleId : seatCosmetics?.equippedNameStyleId}
        titleId={isSelf ? titleId : seatCosmetics?.equippedTitleId}
        reactionBadge={
          activeTurnReaction?.targetId === seatPlayer.id ? activeTurnReaction.kind : null
        }
        onPress={() => {
          void Haptics.selectionAsync();
          onSelectVoteTarget(seatPlayer.id);
        }}
        onAvatarPress={() => {
          void Haptics.selectionAsync();
          setPreviewPlayer(seatPlayer);
        }}
      />
    );
  };

  return (
    <LinearGradient
      colors={['#1E54BF', '#113A92', '#0B286D']}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={styles.gradient}
    >
      {/* Subtle decorative gear circles & skyline silhouette */}
      <View style={styles.gearLeft} pointerEvents="none" />
      <View style={styles.gearRight} pointerEvents="none" />
      <View style={styles.skyline} pointerEvents="none">
        <View style={[styles.block, { width: 38, height: 74, left: 6 }]} />
        <View style={[styles.block, { width: 32, height: 112, left: 48 }]} />
        <View style={[styles.block, { width: 48, height: 64, left: 84 }]} />
        <View style={[styles.block, { width: 36, height: 126, left: 136 }]} />
        <View style={[styles.block, { width: 52, height: 84, right: 114 }]} />
        <View style={[styles.block, { width: 40, height: 108, right: 66 }]} />
        <View style={[styles.block, { width: 48, height: 68, right: 14 }]} />
      </View>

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
          <HonorEntryToast
            announcement={honorToast}
            entryEffectId={honorToast?.entryEffectId ?? entryEffectId}
          />
          <TurnReactionOverlay activeEvent={activeTurnReaction} />

          {/* Top Bar: Menu | Hanging Screwed Plaque | Help & Players */}
          <View style={styles.topHeader}>
            <Pressable
              onPress={() => setMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Room menu"
              style={styles.headerIconBtn}
            >
              <Ionicons name="menu" size={24} color="#E0F2FE" />
            </Pressable>

            <View style={styles.plaqueSlot}>
              <FloatingStatusBanner
                roomCode={room.roomCode}
                roundNumber={room.roundNumber}
                phase={room.phase}
                activeCategory={room.activeCategory}
                privateState={privateState}
                isRanked={room.mode === 'ranked'}
                prizePool={room.prizePool}
                copied={copied}
                onCopyCode={() => {
                  void handleCopyCode();
                }}
              />
            </View>

            <View style={styles.headerRight}>
              <Pressable
                onPress={() => setRulesVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Open rules"
                style={styles.headerIconBtn}
              >
                <Ionicons name="help-circle-outline" size={23} color="#E0F2FE" />
              </Pressable>
              <Pressable
                onPress={() => {
                  onClearFriendsFeedback();
                  setFriendsVisible(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Invite players"
                style={styles.headerIconBtn}
              >
                <Ionicons name="people-outline" size={22} color="#E0F2FE" />
              </Pressable>
            </View>
          </View>

          {/* Top-Left Glowing Cyan Timer Pill */}
          <View style={styles.timerRow}>
            <View style={[styles.timerPill, secondsLeft > 0 && secondsLeft <= 5 && styles.timerPillUrgent]}>
              <Ionicons
                name="time-outline"
                size={15}
                color={secondsLeft > 0 && secondsLeft <= 5 ? '#FECACA' : '#7DD3FC'}
              />
              <Text style={styles.timerText}>
                {secondsLeft > 0 ? `${secondsLeft}s` : room.phase.replace('_', ' ')}
              </Text>
            </View>
            <Text style={styles.modeLabel}>
              {room.isWordlessSpy ? 'Wordless Spy' : "Who's the Spy"} • {room.entryFee} Coins
            </Text>
          </View>

          <MicPermissionBanner
            permission={voice.micPermission}
            errorMessage={voice.errorMessage}
            onRetry={onRetryMicPermission}
          />

          {isVoiceReconnecting || voice.connectionState === 'reconnecting' ? (
            <View style={styles.reconnectPill}>
              <Ionicons name="sync" size={14} color="#FEF08A" />
              <Text style={styles.reconnectText}>Reconnecting voice...</Text>
            </View>
          ) : null}

          {errorMessage ? (
            <View style={styles.errorPill}>
              <Text style={[Typography.caption, styles.errorText]} numberOfLines={2}>
                {errorMessage}
              </Text>
              <Text onPress={onClearError} style={[Typography.micro, styles.errorDismiss]}>
                OK
              </Text>
            </View>
          ) : null}

          {/* Clean Bare-Avatar 6-Player Stage (3 Left | Open Center | 3 Right) */}
          <View style={styles.stage}>
            <View style={styles.sideCol}>
              {leftSlots.map((p, idx) => renderSeat(p, idx, 'left'))}
            </View>

            <View style={styles.centerStage}>
              {room.phase === 'LOBBY' ? (
                <View style={styles.centerActions}>
                  {room.players.length < room.minPlayers ? (
                    <Text style={styles.waitingHint}>
                      Waiting for {room.minPlayers - room.players.length} more ({room.players.length}/{room.minPlayers} min)
                    </Text>
                  ) : null}

                  <Pressable
                    onPress={() => {
                      void handleShareInvite();
                    }}
                    style={[styles.centerInviteBtn, Shadows.button]}
                  >
                    <Ionicons name="share-social" size={16} color="#FFFFFF" />
                    <Text style={styles.centerBtnText}>Share Invite</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      onReadyToggle();
                    }}
                    disabled={isTransitioning}
                    style={[styles.readyWrap, Shadows.button, isTransitioning && { opacity: 0.65 }]}
                  >
                    <LinearGradient
                      colors={
                        localPlayer?.isReady
                          ? ['#22C55E', '#15803D']
                          : ['#FFD54F', '#F59E0B', '#D97706']
                      }
                      style={styles.centerReadyBtn}
                    >
                      <Text style={styles.centerReadyText}>
                        {autoStartCountdown !== null
                          ? `Start in ${autoStartCountdown}s`
                          : localPlayer?.isReady
                            ? 'Ready ✓'
                            : 'Ready'}
                      </Text>
                      <Text style={styles.centerReadySub}>
                        {room.players.filter((p) => p.isReady).length}/{room.players.length} Ready
                      </Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              ) : room.phase === 'DISCUSSION' && room.turnState ? (
                <View style={{ alignItems: 'center', gap: 6 }}>
                  <TurnBanner
                    turnState={room.turnState}
                    players={room.players}
                    localPlayerId={player.id}
                    secondsLeft={secondsLeft}
                    voiceAudioLevel={voice.audioLevel ?? 0}
                    isBusy={isTransitioning}
                    onDoneSpeaking={() => {
                      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      onDoneSpeakingNextTurn();
                    }}
                  />
                  {(() => {
                    const activeTarget =
                      room.players.find(
                        (p) =>
                          p.id === room.turnState?.activeSpeakerPlayerId && p.id !== player.id,
                      ) ?? room.players.find((p) => p.id !== player.id);
                    if (!activeTarget) return null;
                    return (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Pressable
                          onPress={() => {
                            void handleSendTurnReaction('egg', activeTarget);
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: 'rgba(120,53,15,0.72)',
                            borderWidth: 1,
                            borderColor: '#FDE047',
                            borderRadius: 999,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Throw egg on ${activeTarget.displayName} for 1 Gold`}
                        >
                          <Text style={{ fontSize: 13 }}>🥚</Text>
                          <Text style={{ color: '#FEF08A', fontSize: 11, fontWeight: '900' }}>
                            Egg • 1
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            void handleSendTurnReaction('rose', activeTarget);
                          }}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            backgroundColor: 'rgba(136,19,55,0.72)',
                            borderWidth: 1,
                            borderColor: '#FDA4AF',
                            borderRadius: 999,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Send rose to ${activeTarget.displayName} for 1 Gold`}
                        >
                          <Text style={{ fontSize: 13 }}>🌹</Text>
                          <Text style={{ color: '#FFE4E6', fontSize: 11, fontWeight: '900' }}>
                            Rose • 1
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })()}
                  {reactionToastError ? (
                    <Text style={{ color: '#FECACA', fontSize: 11, fontWeight: '800' }}>
                      {reactionToastError}
                    </Text>
                  ) : null}
                </View>
              ) : room.phase === 'PLAYER_VOTE' ? (
                <View style={styles.centerActions}>
                  <Text style={styles.voteHint}>Tap a suspect to vote</Text>
                  <Pressable
                    onPress={() => {
                      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      onConfirmVote();
                    }}
                    disabled={
                      !selectedVoteTargetId ||
                      (localPlayer?.hasVotedPlayer ?? false) ||
                      isTransitioning
                    }
                    style={[
                      styles.centerVoteBtn,
                      Shadows.button,
                      (!selectedVoteTargetId || (localPlayer?.hasVotedPlayer ?? false)) && {
                        opacity: 0.5,
                      },
                    ]}
                  >
                    <Ionicons name="checkmark-done" size={20} color="#FFFFFF" />
                    <Text style={styles.centerBtnText}>
                      {localPlayer?.hasVotedPlayer ? 'Vote Locked' : 'Confirm Vote'}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            <View style={styles.sideCol}>
              {rightSlots.map((p, idx) => renderSeat(p, idx + 3, 'right'))}
            </View>
          </View>

          {/* Always-visible, readable, scrollable translucent chat log */}
          <EventLog
            entries={room.eventLog}
            players={room.players}
            localPlayerId={player.id}
            chatBubbleId={chatBubbleId}
            nameStyleId={nameStyleId}
            titleId={titleId}
          />

          {/* Unlocked Quick Emoji Reactions Bar (expands with Gold Emoji Packs!) */}
          {emojiPickerOpen ? (
            <View style={styles.emojiBar}>
              {resolveUnlockedEmojis(emojiPackIds).map((em) => (
                <Pressable key={em} onPress={() => triggerEmoji(em)} style={styles.emojiBtn}>
                  <Text style={styles.emojiText}>{em}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Bottom Quick Chatbox + Mic/Speaker & Emoji Toggles */}
          <View style={styles.chatBar}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                onToggleMic();
              }}
              accessibilityRole="button"
              accessibilityLabel={voice.isMicEnabled ? 'Mute microphone' : 'Unmute microphone'}
              style={[
                styles.miniAudioBtn,
                { backgroundColor: voice.isMicEnabled ? '#16A34A' : '#DC2626' },
              ]}
            >
              <Ionicons
                name={voice.isMicEnabled ? 'mic' : 'mic-off'}
                size={16}
                color="#FFFFFF"
              />
            </Pressable>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                onToggleSpeaker();
              }}
              accessibilityRole="button"
              accessibilityLabel={voice.isSpeakerEnabled ? 'Mute speaker' : 'Unmute speaker'}
              style={[
                styles.miniAudioBtn,
                {
                  backgroundColor: voice.isSpeakerEnabled
                    ? 'rgba(14,165,233,0.72)'
                    : '#DC2626',
                },
              ]}
            >
              <Ionicons
                name={voice.isSpeakerEnabled ? 'volume-high' : 'volume-mute'}
                size={16}
                color="#FFFFFF"
              />
            </Pressable>
            <Pressable
              onPress={() => setEmojiPickerOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel="Toggle emoji reactions"
              style={styles.emojiTrigger}
            >
              <Ionicons
                name={emojiPickerOpen ? 'close' : 'happy-outline'}
                size={21}
                color="#E0F2FE"
              />
            </Pressable>
            <TextInput
              value={chatDraft}
              onChangeText={(t) => setChatDraft(t.slice(0, INPUT_LIMITS.chatMaxLength))}
              placeholder="Say something..."
              placeholderTextColor="rgba(226,232,240,0.65)"
              maxLength={INPUT_LIMITS.chatMaxLength}
              style={styles.chatInput}
              onSubmitEditing={handleSendChat}
              returnKeyType="send"
            />
            <Pressable
              onPress={handleSendChat}
              accessibilityRole="button"
              accessibilityLabel="Send chat message"
              style={styles.chatSendBtn}
            >
              <Ionicons name="send" size={16} color="#FFFFFF" />
            </Pressable>
          </View>

          {/* Persistent Banner Ad Slot (temporarily yields only while soft keyboard is open) */}
          {!isKeyboardOpen ? (
            <View style={styles.adWrap}>
              <BannerAdSlot unitId={adConfig.bannerUnitId} isTestMode={adConfig.isTestMode} />
            </View>
          ) : null}
        </KeyboardAvoidingView>

        <CategoryVoteModal
          visible={room.phase === 'CATEGORY_VOTE'}
          secondsLeft={secondsLeft}
          counts={room.categoryVoteCounts}
          selectedCategory={selectedCategory}
          onSelectCategory={onVoteCategory}
        />

        <WordRevealOverlay
          visible={room.phase === 'WORD_REVEAL'}
          activeCategory={room.activeCategory}
          privateState={privateState}
          secondsLeft={secondsLeft}
          onContinue={onContinueFromWordReveal}
        />

        <ResultsModal
          visible={room.phase === 'RESULTS'}
          results={room.results}
          localPlayerId={player.id}
          entryFee={room.entryFee}
          coinBalance={coinBalance}
          statusMessage={errorMessage}
          levelUpFeedback={levelUpFeedback}
          isBusy={isTransitioning}
          isInterstitialShowing={isInterstitialShowing}
          onPlayNextRound={onPlayNextRound}
          onJoinAnotherRoom={onJoinAnotherRoom}
          onEarnCoins={onEarnCoinsFromResults}
          onReturnToLobby={onReturnToLobby}
        />

        <RulesModal visible={rulesVisible} onClose={() => setRulesVisible(false)} />

        {/* Exit Confirmation & Gold Penalty Popup (mid-game = -10c, LOBBY/RESULTS = simple confirm) */}
        <Modal
          visible={leaveConfirmVisible}
          transparent
          animationType="fade"
          statusBarTranslucent
        >
          <View style={styles.exitBackdrop}>
            <LinearGradient
              colors={['#1E54BF', '#113A92', '#0B245E']}
              style={[styles.exitCard, Shadows.hero]}
            >
              <View style={[styles.exitIconCircle, !isMidGameActive && { backgroundColor: 'rgba(56,189,248,0.22)', borderColor: '#7DD3FC' }]}>
                <Ionicons
                  name={isMidGameActive ? 'warning' : 'exit-outline'}
                  size={28}
                  color={isMidGameActive ? '#FDE047' : '#BAE6FD'}
                />
              </View>
              <Text style={styles.exitTitle}>
                {isMidGameActive ? 'Leave Active Match?' : 'Leave this room?'}
              </Text>
              <Text style={styles.exitBody}>
                {isMidGameActive
                  ? actualExitPenalty > 0
                    ? `Leaving mid-game deducts ${actualExitPenalty} Coins. Your balance will drop from ${coinBalance} Coins to ${exitInfo.balanceAfter} Coins.`
                    : 'Leaving mid-game normally deducts 10 Coins. Your balance is already 0 Coins.'
                  : 'You can rejoin or enter another room anytime. No coins will be deducted.'}
              </Text>
              <View style={styles.exitActions}>
                <Pressable
                  onPress={() => setLeaveConfirmVisible(false)}
                  accessibilityRole="button"
                  style={styles.exitStayBtn}
                >
                  <Text style={styles.exitStayText}>
                    {isMidGameActive ? 'Stay in Game' : 'Stay'}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setLeaveConfirmVisible(false);
                    onLeaveRoom(isMidGameActive);
                  }}
                  accessibilityRole="button"
                  style={styles.exitConfirmBtn}
                >
                  <Text style={styles.exitConfirmText}>
                    {isMidGameActive && actualExitPenalty > 0
                      ? `Leave (-${actualExitPenalty} Coins)`
                      : 'Leave Room'}
                  </Text>
                </Pressable>
              </View>
            </LinearGradient>
          </View>
        </Modal>

        <PlayerPreviewModal
          visible={previewPlayer !== null}
          player={previewPlayer}
          viewerUid={player.id}
          reportContext="game_room"
          roomCode={room.roomCode}
          localXp={previewPlayer?.id === player.id ? player.xp : undefined}
          bannerId={
            previewPlayer?.id === player.id
              ? bannerId
              : previewPlayer?.equippedCosmetics?.equippedBannerId
          }
          frameId={
            previewPlayer?.id === player.id
              ? equippedFrameId
              : previewPlayer?.equippedCosmetics?.equippedFrameId
          }
          nameStyleId={
            previewPlayer?.id === player.id
              ? nameStyleId
              : previewPlayer?.equippedCosmetics?.equippedNameStyleId
          }
          titleId={
            previewPlayer?.id === player.id
              ? titleId
              : previewPlayer?.equippedCosmetics?.equippedTitleId
          }
          onClose={() => setPreviewPlayer(null)}
        />

        {/* Animated Left-Edge Side Drawer (never exits directly) */}
        <RoomSidebarDrawer
          visible={menuVisible}
          title={`Room ${room.roomCode}`}
          subtitle={`${room.isWordlessSpy ? 'Wordless Spy' : "Who's the Spy"} • ${room.players.length}/${room.maxPlayers} players`}
          isMicEnabled={voice.isMicEnabled}
          isSpeakerEnabled={voice.isSpeakerEnabled}
          leaveLabel={
            isMidGameActive && actualExitPenalty > 0
              ? `Leave Room (-${actualExitPenalty} Coins)`
              : 'Leave Room'
          }
          onClose={() => setMenuVisible(false)}
          onToggleMic={onToggleMic}
          onToggleSpeaker={onToggleSpeaker}
          onOpenRules={() => setRulesVisible(true)}
          onShareInvite={() => {
            void handleShareInvite();
          }}
          onCopyCode={() => {
            void handleCopyCode();
          }}
          onOpenSubmitWords={onSubmitWordPair ? () => setSubmitWordsVisible(true) : undefined}
          onOpenSafetyReport={() => setSafetyPickerVisible(true)}
          onRequestLeave={handleMenuExitPress}
        />

        {onSubmitWordPair ? (
          <SubmitWordsModal
            visible={submitWordsVisible}
            submissions={wordSubmissions}
            onClose={() => setSubmitWordsVisible(false)}
            onSubmit={onSubmitWordPair}
          />
        ) : null}

        <Modal visible={safetyPickerVisible} transparent animationType="fade" statusBarTranslucent>
          <Pressable style={styles.exitBackdrop} onPress={() => setSafetyPickerVisible(false)}>
            <Pressable style={[styles.menuCard, Shadows.hero]} onPress={(e) => e.stopPropagation()}>
              <Text style={styles.menuTitle}>Safety &amp; Report</Text>
              <Text style={styles.exitBody}>Tap a player to report or block them.</Text>
              {room.players.filter((p) => p.id !== player.id).length === 0 ? (
                <Text style={styles.exitBody}>No other players in this room yet.</Text>
              ) : (
                room.players
                  .filter((p) => p.id !== player.id)
                  .map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setSafetyPickerVisible(false);
                        setPreviewPlayer(p);
                      }}
                      style={styles.menuItem}
                    >
                      <Ionicons name="shield-outline" size={18} color="#FCA5A5" />
                      <Text style={styles.menuItemText}>{p.displayName}</Text>
                    </Pressable>
                  ))
              )}
              <Pressable onPress={() => setSafetyPickerVisible(false)} style={styles.exitStayBtn}>
                <Text style={styles.exitStayText}>Close</Text>
              </Pressable>
            </Pressable>
          </Pressable>
        </Modal>

        <FriendsModal
          visible={friendsVisible}
          friends={friends}
          suggested={suggestedFriends}
          currentRoomCode={room.roomCode}
          feedback={friendsFeedback}
          onClearFeedback={onClearFriendsFeedback}
          onClose={() => setFriendsVisible(false)}
          onAddFriend={onAddFriend}
          onRemoveFriend={onRemoveFriend}
          onInviteFriend={onInviteFriend}
          onJoinFriendRoom={(code) => {
            setFriendsVisible(false);
            onJoinFriendRoom(code);
          }}
        />
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  flex: { flex: 1, gap: 6 },
  safeArea: { flex: 1 },
  gearLeft: {
    position: 'absolute',
    top: 40,
    left: -34,
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 16,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  gearRight: {
    position: 'absolute',
    top: 24,
    right: -32,
    width: 118,
    height: 118,
    borderRadius: 59,
    borderWidth: 18,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  skyline: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 120,
    height: 140,
    opacity: 0.14,
  },
  block: {
    position: 'absolute',
    bottom: 0,
    backgroundColor: '#BAE6FD',
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingTop: 2,
    gap: 2,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  plaqueSlot: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 2,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    marginTop: -2,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(14,165,233,0.28)',
    borderWidth: 1.5,
    borderColor: '#7DD3FC',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  timerPillUrgent: {
    backgroundColor: 'rgba(239,68,68,0.3)',
    borderColor: '#FCA5A5',
  },
  timerText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  modeLabel: {
    color: 'rgba(224,242,254,0.85)',
    fontSize: 11,
    fontWeight: '700',
  },
  errorPill: {
    marginHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    gap: Spacing.sm,
  },
  reconnectPill: {
    marginHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.5)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
  },
  reconnectText: { color: '#FEF08A', fontSize: 11.5, fontWeight: '800' },
  errorText: { flex: 1, color: Colors.dangerDark },
  errorDismiss: { color: Colors.dangerDark },
  stage: {
    flex: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: Spacing.xs + 2,
    gap: 2,
  },
  sideCol: {
    width: 82,
    justifyContent: 'space-evenly',
    alignItems: 'center',
  },
  centerStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  centerActions: {
    width: '100%',
    maxWidth: 150,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  centerInviteBtn: {
    width: '100%',
    minHeight: 42,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(99,102,241,0.9)',
    borderWidth: 1.5,
    borderColor: '#C7D2FE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  readyWrap: {
    width: '100%',
    borderRadius: Radii.pill,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#FEF9C3',
    borderBottomWidth: 4,
    borderBottomColor: '#92400E',
  },
  centerReadyBtn: {
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  centerReadyText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  centerReadySub: {
    color: '#FEF3C7',
    fontSize: 10,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  voteHint: {
    color: '#BAE6FD',
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  centerVoteBtn: {
    width: '100%',
    minHeight: 56,
    borderRadius: Radii.pill,
    backgroundColor: Colors.danger,
    borderWidth: 2,
    borderColor: '#FECACA',
    borderBottomWidth: 4,
    borderBottomColor: Colors.dangerDark,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  centerBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  emojiBar: {
    marginHorizontal: Spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: Radii.lg,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  emojiBtn: { width: '16.66%', height: 34, alignItems: 'center', justifyContent: 'center' },
  emojiText: { fontSize: 19 },
  chatBar: {
    marginHorizontal: Spacing.md,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,38,94,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,0.34)',
    borderRadius: Radii.pill,
    paddingLeft: 5,
    paddingRight: 5,
    paddingVertical: 4,
  },
  emojiTrigger: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAudioBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitingHint: {
    color: '#FEF08A',
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  menuCard: {
    backgroundColor: '#103582',
    borderRadius: Radii.xl,
    borderWidth: 2,
    borderColor: 'rgba(147,197,253,0.45)',
    padding: Spacing.lg,
    gap: Spacing.xs + 2,
  },
  menuTitle: {
    color: '#FEF08A',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 4,
    fontVariant: ['tabular-nums'],
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 46,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: Spacing.md,
  },
  menuItemDanger: {
    backgroundColor: 'rgba(239,68,68,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(252,165,165,0.4)',
    marginTop: 4,
  },
  menuItemText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  chatInput: {
    flex: 1,
    minHeight: 36,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  chatSendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adWrap: {
    flexShrink: 0,
    paddingHorizontal: Spacing.md,
    paddingBottom: 4,
  },
  exitBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4,12,38,0.8)',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  exitCard: {
    borderRadius: Radii.xl,
    borderWidth: 2,
    borderColor: 'rgba(253,224,71,0.55)',
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.md,
  },
  exitIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(239,68,68,0.28)',
    borderWidth: 2,
    borderColor: '#FCA5A5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    textAlign: 'center',
  },
  exitBody: {
    color: '#E0F2FE',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 19,
  },
  exitActions: {
    flexDirection: 'row',
    width: '100%',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  exitStayBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: Radii.pill,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  exitStayText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  exitConfirmBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: Radii.pill,
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  exitConfirmText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
});
