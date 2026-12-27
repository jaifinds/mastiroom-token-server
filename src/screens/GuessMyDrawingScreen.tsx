import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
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
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { AvatarBadge } from '@/components/ui';
import { DrawingCanvas } from '@/components/guessDrawing/DrawingCanvas';
import {
  FeedbackModal,
  GameOverPodiumModal,
  GuessDrawingRulesModal,
  RoundEndSummaryModal,
  WordChoiceModal,
} from '@/components/guessDrawing/GuessDrawingModals';
import {
  resolveChatBubbleStyle,
  resolveNameStyleColor,
  resolveTitleTag,
  resolveUnlockedEmojis,
} from '@/domain/cosmeticStyles';
import { sanitizePublicCosmetics } from '@/domain/publicCosmetics';
import {
  GD_CONSTANTS,
  GD_PALETTE_COLORS,
  GD_THICKNESS_OPTIONS,
  GD_TOOL_OPTIONS,
  computeGameOverRankings,
  resolveStrokeAppearance,
} from '@/domain/guessDrawing';
import { useGuessDrawing } from '@/hooks/useGuessDrawing';
import { services } from '@/services/ServiceContainer';
import { guessDrawingAudio } from '@/services/guessDrawing/guessDrawingAudio';
import { restorePortraitOrientation } from '@/services/tricksters/trickstersOrientation';
import type { PlayerProfile } from '@/types';

interface GuessMyDrawingScreenProps {
  player: PlayerProfile;
  equippedAvatarId: string;
  rejoinRoomId?: string | null;
  onRejoinHandled?: () => void;
  onExitToHome: () => void;
}

/**
 * Portrait **Guess My Drawing** (`Draw & Guess`) screen matching `00:00`–`08:48`:
 * - Fresh vibrant green (`#66BB4B`) theme, pure white canvas, warm cream lobby emblem card
 * - ZERO voice mic/speaker clutter — pure text-chat guessing & multi-tool freehand drawing
 *   (Pen, Marker, Brush, Highlighter, Eraser + 10 colors + S/M/L/XL thickness)
 * - Top-left hamburger dropdown (`Spectate`, `Rules`, `Sound Effect: On/Off`, `Exit`)
 * - KeyboardAvoidingView + Android 3-button nav safe-area insets
 */
export function GuessMyDrawingScreen({
  player,
  equippedAvatarId,
  rejoinRoomId = null,
  onRejoinHandled,
  onExitToHome,
}: GuessMyDrawingScreenProps) {
  const insets = useSafeAreaInsets();
  const gd = useGuessDrawing(player, equippedAvatarId);

  const [menuOpen, setMenuOpen] = useState(false);
  const [rulesVisible, setRulesVisible] = useState(false);
  const [feedbackVisible, setFeedbackVisible] = useState(false);
  const [joinCodeOpen, setJoinCodeOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [answerInput, setAnswerInput] = useState('');
  const [drawerTray, setDrawerTray] = useState<'none' | 'tools' | 'colors' | 'size'>('none');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView | null>(null);
  const initRef = useRef(false);
  const rejoinedRef = useRef<string | null>(null);
  const urgencyPulse = useRef(new Animated.Value(1)).current;
  const burstAnim = useRef(new Animated.Value(0)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    void restorePortraitOrientation();
  }, []);

  useEffect(() => {
    const scrollNow = () => {
      scrollRef.current?.scrollToEnd({ animated: true });
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 110);
    };
    const showSub = Keyboard.addListener('keyboardDidShow', scrollNow);
    const willSub =
      Platform.OS === 'ios' ? Keyboard.addListener('keyboardWillShow', scrollNow) : null;
    return () => {
      showSub.remove();
      willSub?.remove();
    };
  }, []);

  useEffect(() => {
    if (gd.correctBurstKey === 0) return;
    burstAnim.setValue(0);
    Animated.sequence([
      Animated.spring(burstAnim, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.delay(900),
      Animated.timing(burstAnim, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }),
    ]).start();
  }, [burstAnim, gd.correctBurstKey]);

  useEffect(() => {
    if (gd.wrongShakeKey === 0) return;
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -8, duration: 48, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 48, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -5, duration: 44, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 5, duration: 44, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 40, useNativeDriver: true }),
    ]).start();
  }, [gd.wrongShakeKey, shakeAnim]);

  React.useEffect(() => {
    if (rejoinRoomId) {
      if (rejoinedRef.current === rejoinRoomId) return;
      rejoinedRef.current = rejoinRoomId;
      void gd.rejoinRoom(rejoinRoomId).finally(() => onRejoinHandled?.());
      return;
    }
    if (initRef.current || gd.room) return;
    initRef.current = true;
    void gd.joinOrCreateLobby();
    // Join/create lobby once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rejoinRoomId]);

  const room = gd.room;
  const phase = room?.phase ?? 'lobby';
  const local = gd.localPlayer;
  const isLobby = phase === 'lobby';
  const isDrawingPhase = phase === 'drawing' || phase === 'choosing_word';
  const isUrgent =
    phase === 'drawing' &&
    gd.secondsLeft > 0 &&
    gd.secondsLeft <= GD_CONSTANTS.lastPlayerUrgencySec;
  const brushPreview = resolveStrokeAppearance(gd.tool, gd.thickness, gd.color);
  const previewDotSize = Math.max(6, Math.min(22, Math.round(brushPreview.width * 0.72)));
  const rankings = useMemo(() => (room ? computeGameOverRankings(room) : []), [room]);
  const wallet = services.economy.getWallet();
  const localBubble = resolveChatBubbleStyle(wallet.equippedChatBubbleId);
  const localNameColor = resolveNameStyleColor(wallet.equippedNameStyleId);
  const localTitle = resolveTitleTag(wallet.equippedTitleId);
  const unlockedEmojis = useMemo(() => {
    const base = resolveUnlockedEmojis(wallet.ownedEmojiPackIds);
    return base.includes('❤️') ? base : ['❤️', ...base];
  }, [wallet.ownedEmojiPackIds]);

  useEffect(() => {
    if (!isUrgent) {
      urgencyPulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(urgencyPulse, {
          toValue: 0.35,
          duration: 380,
          useNativeDriver: true,
        }),
        Animated.timing(urgencyPulse, {
          toValue: 1,
          duration: 380,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isUrgent, urgencyPulse]);

  const headerTitle =
    phase === 'drawing'
      ? gd.isDrawer && (gd.drawerSecretWord || room?.revealedWord)
        ? (gd.drawerSecretWord ?? room?.revealedWord ?? 'Draw & Guess')
        : [room?.wordLengthHint, room?.categoryHint].filter(Boolean).join(' | ') || 'Draw & Guess'
      : phase === 'choosing_word'
        ? 'Choosing word...'
        : 'Draw & Guess';

  const handleInviteCopy = () => {
    guessDrawingAudio.playSfx('click');
    if (room?.roomCode) {
      void Clipboard.setStringAsync(room.roomCode);
      setSaveNotice(`Room code ${room.roomCode} copied!`);
      setTimeout(() => setSaveNotice(null), 2200);
    }
  };

  const handleExitNow = () => {
    setMenuOpen(false);
    guessDrawingAudio.playSfx('click');
    void gd.leaveRoom().finally(onExitToHome);
  };

  const handleSendAnswer = () => {
    const trimmed = answerInput.trim();
    if (!trimmed) return;
    setAnswerInput('');
    void gd.handleSubmitGuess(trimmed);
  };

  const renderSlots = () => {
    const list = room?.players ?? [];
    return (
      <View style={styles.slotsRow}>
        {Array.from({ length: 6 }, (_, idx) => {
          const p = list[idx];
          if (!p) {
            return (
              <Pressable
                key={`empty-${idx}`}
                onPress={() => setJoinCodeOpen(true)}
                style={styles.emptySlot}
                accessibilityLabel="Invite or join code"
              >
                <Ionicons name="add" size={22} color="#FFFFFF" />
              </Pressable>
            );
          }
          const isDrawerSeat = isDrawingPhase && room?.currentDrawerId === p.id;
          return (
            <View key={p.id} style={styles.seatCol}>
              {isDrawerSeat ? (
                <View style={styles.drawingBadge}>
                  <Text style={styles.drawingBadgeTxt}>Drawing</Text>
                </View>
              ) : p.guessedCorrectly ? (
                <View style={styles.correctBadge}>
                  <Text style={styles.correctBadgeTxt}>✓ +{p.roundPoints}</Text>
                </View>
              ) : p.lastWrongGuess ? (
                <View style={styles.wrongBadge}>
                  <Text style={styles.wrongBadgeTxt} numberOfLines={1}>
                    X {p.lastWrongGuess}
                  </Text>
                </View>
              ) : isLobby && p.isReady ? (
                <View style={styles.readyDot}>
                  <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                </View>
              ) : null}

              <View style={[styles.avatarRing, p.id === player.id && styles.avatarRingMe]}>
                <AvatarBadge
                  avatarId={p.equippedCosmetics?.equippedAvatarStyleId ?? p.avatarId}
                  dpUri={p.dpUri}
                  frameId={
                    p.id === player.id
                      ? wallet.equippedFrameId
                      : p.equippedCosmetics?.equippedFrameId
                  }
                  size={36}
                />
              </View>
              {isLobby && p.id === player.id ? (
                <View style={styles.meTag}>
                  <Text style={styles.meTagTxt}>Me</Text>
                </View>
              ) : !isLobby ? (
                <View style={styles.scorePill}>
                  <Text style={styles.scorePillTxt}>{p.score}</Text>
                </View>
              ) : null}
              <Text style={styles.seatName} numberOfLines={1}>
                {p.displayName}
              </Text>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <LinearGradient colors={['#72C454', '#5BB040']} style={styles.root}>
          {/* Top Vibrant Green Header Bar (NO voice mic/speaker clutter!) */}
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Pressable
                onPress={() => {
                  guessDrawingAudio.playSfx('click');
                  setMenuOpen((v) => !v);
                }}
                style={styles.headerIcon}
                accessibilityLabel="Open room menu"
              >
                <Ionicons name="menu" size={24} color="#FFFFFF" />
              </Pressable>
              <Animated.View
                style={[
                  styles.alarmCircle,
                  isUrgent && styles.alarmCircleUrgent,
                  isUrgent && { opacity: urgencyPulse },
                ]}
              >
                <Ionicons
                  name="alarm-outline"
                  size={16}
                  color={isUrgent ? '#FEF08A' : '#FFFFFF'}
                />
                <Text style={styles.alarmNum}>{isDrawingPhase ? gd.secondsLeft : '--'}</Text>
              </Animated.View>
            </View>

            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {headerTitle}
              </Text>
              <Pressable onPress={handleInviteCopy} hitSlop={6} accessibilityLabel="Copy room code">
                <Text style={styles.headerCode}>
                  {room?.roomCode ? `Room: ${room.roomCode}` : 'Connecting...'}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => {
                guessDrawingAudio.playSfx('click');
                setJoinCodeOpen(true);
              }}
              style={styles.headerIcon}
              accessibilityLabel="Join room by code"
            >
              <Ionicons name="people-outline" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          {isUrgent ? (
            <View style={styles.urgencyTrack}>
              <Animated.View
                style={[
                  styles.urgencyFill,
                  {
                    width: `${Math.max(
                      8,
                      (gd.secondsLeft / GD_CONSTANTS.lastPlayerUrgencySec) * 100,
                    )}%`,
                    opacity: urgencyPulse,
                  },
                ]}
              />
            </View>
          ) : null}

          {/* Top-Left Dropdown Menu (Spectate, Rules, Sound Effect: On/Off, Exit) matching g_menu */}
          {menuOpen ? (
            <View style={styles.dropdownCard}>
              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  void gd.handleToggleSpectate();
                }}
                style={styles.dropdownItem}
              >
                <Text style={styles.dropdownTxt}>
                  {local?.isSpectating ? 'Spectate ✓' : 'Spectate'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  setRulesVisible(true);
                }}
                style={styles.dropdownItem}
              >
                <Text style={styles.dropdownTxt}>Rules</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  gd.toggleSound();
                  setMenuOpen(false);
                }}
                style={styles.dropdownItem}
              >
                <Text style={styles.dropdownTxt}>
                  Sound Effect: {gd.soundEnabled ? 'On' : 'Off'}
                </Text>
              </Pressable>
              <Pressable onPress={handleExitNow} style={[styles.dropdownItem, { borderBottomWidth: 0 }]}>
                <Text style={[styles.dropdownTxt, { color: '#DC2626' }]}>Exit</Text>
              </Pressable>
            </View>
          ) : null}

          {/* MAIN CONTENT: LOBBY vs ACTIVE DRAWING BOARD */}
          {isLobby ? (
            <View style={styles.lobbyWrap}>
              {/* Layered Vector Cream / Parchment Emblem Card (copyright-safe rainbow + palette + tilted pencil) */}
              <LinearGradient colors={['#FFF8DC', '#F5D680']} style={styles.emblemCard}>
                {/* Decorative Rainbow Arcs behind title */}
                <View pointerEvents="none" style={styles.rainbowAnchor}>
                  <View style={[styles.rainbowArc, { width: 170, height: 170, borderRadius: 85, borderColor: 'rgba(239,68,68,0.28)' }]} />
                  <View style={[styles.rainbowArc, { width: 146, height: 146, borderRadius: 73, borderColor: 'rgba(245,158,11,0.34)' }]} />
                  <View style={[styles.rainbowArc, { width: 122, height: 122, borderRadius: 61, borderColor: 'rgba(34,197,94,0.32)' }]} />
                  <View style={[styles.rainbowArc, { width: 98, height: 98, borderRadius: 49, borderColor: 'rgba(59,130,246,0.30)' }]} />
                </View>

                <View style={styles.paletteDecor}>
                  <View style={[styles.paintDot, { backgroundColor: '#EF4444' }]} />
                  <View style={[styles.paintDot, { backgroundColor: '#F59E0B' }]} />
                  <View style={[styles.paintDot, { backgroundColor: '#22C55E' }]} />
                  <View style={[styles.paintDot, { backgroundColor: '#3B82F6' }]} />
                  <View style={[styles.paintDot, { backgroundColor: '#EC4899' }]} />
                </View>
                <Text style={styles.emblemBlue}>Guess My</Text>
                <Text style={styles.emblemOrange}>Drawing</Text>
                <View style={styles.emblemIconsRow}>
                  <View style={[styles.emblemToolDisc, { backgroundColor: '#FEE2E2', transform: [{ rotate: '-10deg' }] }]}>
                    <Ionicons name="color-palette" size={30} color="#E86A58" />
                  </View>
                  <View style={[styles.emblemToolDisc, { backgroundColor: '#E0F2FE', transform: [{ scale: 1.08 }] }]}>
                    <Ionicons name="brush" size={28} color="#0284C7" />
                  </View>
                  <View style={[styles.emblemToolDisc, { backgroundColor: '#FEF3C7', transform: [{ rotate: '12deg' }] }]}>
                    <Ionicons name="pencil" size={28} color="#D97706" />
                  </View>
                </View>
                <View style={styles.emblemTagPill}>
                  <Text style={styles.emblemTag}>2–6 players • Text chat guessing</Text>
                </View>
              </LinearGradient>

              <View style={styles.lobbyActions}>
                <Pressable onPress={handleInviteCopy} style={styles.inviteBtn}>
                  <Text style={styles.inviteTxt}>Invite</Text>
                </Pressable>
                <Pressable
                  disabled={gd.isBusy}
                  onPress={() => void gd.handleToggleReady()}
                  style={[styles.readyBtn, local?.isReady && styles.cancelReadyBtn]}
                >
                  <Text style={styles.readyTxt}>
                    {local?.isReady ? 'Cancel' : 'Get Ready'}
                  </Text>
                </Pressable>
              </View>

              {renderSlots()}
            </View>
          ) : (
            <View style={styles.activeTopWrap}>
              {/* Pure White Freehand Drawing Canvas */}
              <View style={styles.boardBox}>
                <DrawingCanvas
                  strokes={room?.strokes ?? []}
                  editable={phase === 'drawing' && gd.isDrawer && !local?.isSpectating}
                  tool={gd.tool}
                  color={gd.color}
                  thickness={gd.thickness}
                  onStrokeComplete={gd.handleStrokeComplete}
                />
                {phase === 'choosing_word' && !gd.isDrawer ? (
                  <View style={styles.waitPill}>
                    <Text style={styles.waitPillTxt}>
                      {room?.players.find((p) => p.id === room.currentDrawerId)?.displayName ?? 'Player'}{' '}
                      is choosing the word...
                    </Text>
                  </View>
                ) : null}

                {gd.canUndoClear && gd.isDrawer ? (
                  <Pressable
                    onPress={gd.handleUndoClear}
                    style={styles.undoClearBanner}
                    accessibilityRole="button"
                    accessibilityLabel="Restore cleared drawing"
                  >
                    <Ionicons name="arrow-undo-circle" size={16} color="#FFFFFF" />
                    <Text style={styles.undoClearTxt}>Canvas cleared — Tap to Undo</Text>
                  </Pressable>
                ) : null}

                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.correctBurstPill,
                    {
                      opacity: burstAnim,
                      transform: [
                        {
                          scale: burstAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.65, 1.05],
                          }),
                        },
                        {
                          translateY: burstAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [12, -8],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                  <Text style={styles.correctBurstTxt}>
                    Correct! +{gd.correctBurstPoints} pts
                  </Text>
                </Animated.View>
              </View>

              {/* Drawer Toolbar (shown cleanly for the active drawer matching g_tools!) */}
              {phase === 'drawing' && gd.isDrawer ? (
                <View style={styles.toolbarWrap}>
                  <View style={styles.toolbarRow}>
                    {/* Live Brush Size & Color Preview Dot */}
                    <View
                      style={styles.brushPreviewWell}
                      accessibilityLabel={`Active brush ${gd.tool} ${gd.thickness}`}
                    >
                      <View
                        style={{
                          width: previewDotSize,
                          height: previewDotSize,
                          borderRadius: previewDotSize / 2,
                          backgroundColor: gd.tool === 'eraser' ? '#FFFFFF' : brushPreview.color,
                          opacity: gd.tool === 'eraser' ? 1 : brushPreview.opacity,
                          borderWidth: gd.tool === 'eraser' || gd.color === '#FFFFFF' ? 1.5 : 0,
                          borderColor: '#64748B',
                        }}
                      />
                    </View>
                    <Pressable
                      onPress={() => setDrawerTray((t) => (t === 'tools' ? 'none' : 'tools'))}
                      style={[styles.tbBtn, drawerTray === 'tools' && styles.tbBtnActive]}
                      accessibilityLabel="Brush and marker tools"
                    >
                      <Ionicons
                        name={gd.tool === 'eraser' ? 'bandage-outline' : 'brush'}
                        size={19}
                        color="#1E293B"
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => setDrawerTray((t) => (t === 'colors' ? 'none' : 'colors'))}
                      style={[styles.tbBtn, drawerTray === 'colors' && styles.tbBtnActive]}
                      accessibilityLabel="Color palette"
                    >
                      <View style={[styles.colorDotPreview, { backgroundColor: gd.color }]} />
                    </Pressable>
                    <Pressable
                      onPress={() => setDrawerTray((t) => (t === 'size' ? 'none' : 'size'))}
                      style={[styles.tbBtn, drawerTray === 'size' && styles.tbBtnActive]}
                      accessibilityLabel="Line thickness"
                    >
                      <Text style={styles.sizeLabelTxt}>
                        {GD_THICKNESS_OPTIONS.find((k) => k.id === gd.thickness)?.label ?? 'M'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => gd.setTool('eraser')}
                      style={[styles.tbBtn, gd.tool === 'eraser' && styles.tbBtnActive]}
                      accessibilityLabel="Eraser"
                    >
                      <Ionicons name="close-circle-outline" size={20} color="#475569" />
                    </Pressable>

                    <View style={{ flex: 1 }} />

                    <Pressable onPress={gd.handleUndo} style={styles.tbBtn} accessibilityLabel="Undo stroke">
                      <Ionicons name="arrow-undo" size={19} color="#334155" />
                    </Pressable>
                    <Pressable onPress={gd.handleClearCanvas} style={styles.tbBtn} accessibilityLabel="Clear canvas">
                      <Ionicons name="trash-outline" size={19} color="#DC2626" />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setSaveNotice('Snapshot saved to round summary!');
                        setTimeout(() => setSaveNotice(null), 2000);
                      }}
                      style={styles.tbBtn}
                      accessibilityLabel="Save drawing"
                    >
                      <Ionicons name="download-outline" size={19} color="#0284C7" />
                    </Pressable>
                  </View>

                  {drawerTray === 'tools' ? (
                    <View style={styles.subTray}>
                      {GD_TOOL_OPTIONS.map((t) => (
                        <Pressable
                          key={t.id}
                          onPress={() => {
                            gd.setTool(t.id);
                            setDrawerTray('none');
                          }}
                          style={[styles.chipBtn, gd.tool === t.id && styles.chipBtnActive]}
                        >
                          <Text style={[styles.chipTxt, gd.tool === t.id && { color: '#FFFFFF' }]}>
                            {t.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : drawerTray === 'colors' ? (
                    <View style={styles.subTray}>
                      {GD_PALETTE_COLORS.map((hex) => (
                        <Pressable
                          key={hex}
                          onPress={() => {
                            gd.setColor(hex);
                            if (gd.tool === 'eraser') gd.setTool('pen');
                            setDrawerTray('none');
                          }}
                          style={[
                            styles.swatch,
                            { backgroundColor: hex },
                            gd.color === hex && styles.swatchActive,
                          ]}
                        />
                      ))}
                    </View>
                  ) : drawerTray === 'size' ? (
                    <View style={styles.subTray}>
                      {GD_THICKNESS_OPTIONS.map((sz) => (
                        <Pressable
                          key={sz.id}
                          onPress={() => {
                            gd.setThickness(sz.id);
                            setDrawerTray('none');
                          }}
                          style={[styles.chipBtn, gd.thickness === sz.id && styles.chipBtnActive]}
                        >
                          <Text
                            style={[styles.chipTxt, gd.thickness === sz.id && { color: '#FFFFFF' }]}
                          >
                            {sz.label} ({sz.baseWidth}px)
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}

              {renderSlots()}
            </View>
          )}

          {/* Crisp White Chat & Guess Feed Card */}
          <View style={styles.chatBox}>
            <ScrollView
              ref={scrollRef}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 5 }}
            >
              {(room?.messages ?? []).map((m) => {
                const isGuess = m.kind === 'guess';
                const isLocalGuess = isGuess && m.senderId === player.id;
                const sender =
                  isGuess && m.senderId
                    ? room?.players.find((p) => p.id === m.senderId)
                    : undefined;
                const senderCos = sanitizePublicCosmetics(sender?.equippedCosmetics);
                const bubble = isLocalGuess
                  ? localBubble ?? resolveChatBubbleStyle(senderCos.equippedChatBubbleId)
                  : isGuess
                    ? resolveChatBubbleStyle(senderCos.equippedChatBubbleId)
                    : null;
                const nameClr = isLocalGuess
                  ? localNameColor
                  : isGuess && senderCos.equippedNameStyleId
                    ? resolveNameStyleColor(senderCos.equippedNameStyleId)
                    : '#FFFFFF';
                const title = isLocalGuess
                  ? localTitle ?? resolveTitleTag(senderCos.equippedTitleId)
                  : isGuess
                    ? resolveTitleTag(senderCos.equippedTitleId)
                    : null;
                const applyBubble = isGuess && Boolean(bubble);
                return (
                  <View
                    key={m.id}
                    style={
                      applyBubble
                        ? {
                            backgroundColor: bubble!.bg,
                            borderWidth: 1,
                            borderColor: bubble!.border,
                            borderRadius: 8,
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                          }
                        : undefined
                    }
                  >
                    <Text
                      style={[
                        styles.chatLine,
                        m.kind === 'system' && styles.chatSystem,
                        m.kind === 'hint' && styles.chatHint,
                        m.kind === 'correct' && styles.chatCorrect,
                      ]}
                    >
                      {m.senderName ? (
                        <Text
                          style={[
                            styles.chatSender,
                            isGuess && nameClr !== '#FFFFFF'
                              ? { color: nameClr === '#FDE047' ? '#B45309' : nameClr }
                              : undefined,
                          ]}
                        >
                          {isGuess && title ? `[${title.text}] ` : ''}
                          {m.senderName}:{' '}
                        </Text>
                      ) : null}
                      {m.text}
                    </Text>
                  </View>
                );
              })}
            </ScrollView>
          </View>

          {(gd.toast || gd.errorMessage || saveNotice) ? (
            <View style={styles.toastBanner}>
              <Text style={styles.toastTxt}>{gd.errorMessage ?? gd.toast ?? saveNotice}</Text>
            </View>
          ) : null}

          {/* Quick Reaction Bar (real Firestore messages, zero fake broadcasts) + Last Wrong Guess Chip */}
          {!isLobby ? (
            <View style={styles.reactionRow}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.reactionPills}
              >
                {unlockedEmojis.slice(0, 10).map((emoji) => (
                  <Pressable
                    key={emoji}
                    onPress={() => void gd.handleSendReaction(emoji)}
                    style={({ pressed }) => [styles.rxChip, { opacity: pressed ? 0.65 : 1 }]}
                    accessibilityLabel={`Send ${emoji} reaction`}
                  >
                    <Text style={styles.rxEmoji}>{emoji}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              {local?.lastWrongGuess && !local.guessedCorrectly && phase === 'drawing' ? (
                <View style={styles.localWrongChip}>
                  <Text style={styles.localWrongTxt} numberOfLines={1}>
                    X {local.lastWrongGuess}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Bottom Safe-Area Protected Answer Input Bar */}
          <Animated.View
            style={[
              styles.inputBar,
              { paddingBottom: Math.max(10, insets.bottom + 8), transform: [{ translateX: shakeAnim }] },
            ]}
          >
            <TextInput
              value={answerInput}
              onChangeText={setAnswerInput}
              placeholder={gd.isDrawer && phase === 'drawing' ? 'Chat (word blocked)' : 'Enter your answer'}
              placeholderTextColor="#94A3B8"
              returnKeyType="send"
              onSubmitEditing={handleSendAnswer}
              style={styles.input}
            />
            <Pressable
              onPress={handleSendAnswer}
              style={styles.sendBtn}
              accessibilityRole="button"
              accessibilityLabel="Send guess"
            >
              <Text style={styles.sendTxt}>Send</Text>
            </Pressable>
          </Animated.View>
        </LinearGradient>
      </KeyboardAvoidingView>

      {/* Modals */}
      <WordChoiceModal
        visible={phase === 'choosing_word' && gd.isDrawer}
        choices={room?.wordChoices ?? []}
        secondsLeft={gd.secondsLeft}
        onSelect={(w) => void gd.handleSelectWord(w)}
        onRefresh={() => void gd.handleRefreshWords()}
      />

      <RoundEndSummaryModal
        visible={phase === 'round_end'}
        summary={room?.roundSummary ?? null}
        onLike={() => void gd.handleLikeDrawing()}
        onGift={(coins) => void gd.handleSendGift(coins)}
        onSaveNotice={() => {
          setSaveNotice('Drawing saved locally in summary preview!');
          setTimeout(() => setSaveNotice(null), 2200);
        }}
        onOpenFeedback={() => setFeedbackVisible(true)}
      />

      <FeedbackModal
        visible={feedbackVisible}
        onClose={() => setFeedbackVisible(false)}
        onSubmit={(reasons) => void gd.handleSubmitFeedback(reasons)}
      />

      <GameOverPodiumModal
        visible={phase === 'game_over'}
        rankings={rankings}
        onGotIt={() => void gd.handleReturnToLobby()}
      />

      <GuessDrawingRulesModal
        visible={rulesVisible}
        onClose={() => setRulesVisible(false)}
      />

      <Modal visible={joinCodeOpen} transparent animationType="fade">
        <View style={styles.codeBackdrop}>
          <View style={styles.codeCard}>
            <Text style={styles.codeTitle}>Join Guess My Drawing Room</Text>
            <TextInput
              value={joinCodeInput}
              onChangeText={setJoinCodeInput}
              placeholder="Enter 4–6 character code"
              placeholderTextColor="#94A3B8"
              autoCapitalize="characters"
              style={styles.codeInput}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={() => setJoinCodeOpen(false)} style={styles.codeCancel}>
                <Text style={{ fontWeight: '800', color: '#475569' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void gd.joinByCode(joinCodeInput).then((res) => {
                    if (res.ok) {
                      setJoinCodeOpen(false);
                      setJoinCodeInput('');
                    }
                  });
                }}
                style={styles.codeJoin}
              >
                <Text style={{ fontWeight: '900', color: '#FFFFFF' }}>Join</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#72C454' },
  root: { flex: 1 },
  header: {
    height: 52,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  alarmCircle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  alarmCircleUrgent: {
    backgroundColor: '#DC2626',
    borderWidth: 1,
    borderColor: '#FEF08A',
  },
  alarmNum: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] },
  urgencyTrack: {
    height: 4,
    width: '100%',
    backgroundColor: 'rgba(15,23,42,0.22)',
  },
  urgencyFill: {
    height: '100%',
    backgroundColor: '#EF4444',
  },
  headerCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  headerTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  headerCode: { color: '#ECFDF5', fontSize: 10.5, fontWeight: '700' },
  dropdownCard: {
    position: 'absolute',
    top: 50,
    left: 10,
    width: 174,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    zIndex: 40,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownTxt: { color: '#1E293B', fontSize: 13.5, fontWeight: '800' },
  lobbyWrap: { alignItems: 'center', paddingHorizontal: 14, gap: 14, marginTop: 8 },
  emblemCard: {
    width: '92%',
    borderRadius: 22,
    borderWidth: 4,
    borderColor: '#E5A93D',
    borderBottomWidth: 7,
    borderBottomColor: '#B45309',
    paddingVertical: 18,
    alignItems: 'center',
    gap: 2,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#451A03',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  rainbowAnchor: {
    position: 'absolute',
    bottom: -66,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rainbowArc: {
    position: 'absolute',
    borderWidth: 8,
  },
  paletteDecor: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  paintDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)' },
  emblemBlue: {
    color: '#0284C7',
    fontSize: 29,
    fontWeight: '900',
    letterSpacing: 0.6,
    textShadowColor: 'rgba(255,255,255,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emblemOrange: {
    color: '#EA580C',
    fontSize: 31,
    fontWeight: '900',
    marginTop: -6,
    textShadowColor: 'rgba(255,255,255,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emblemIconsRow: { flexDirection: 'row', gap: 14, marginTop: 8, alignItems: 'center' },
  emblemToolDisc: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 2,
  },
  emblemTagPill: {
    marginTop: 8,
    backgroundColor: 'rgba(255,255,255,0.78)',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  emblemTag: { color: '#78350F', fontSize: 11, fontWeight: '900' },
  lobbyActions: { flexDirection: 'row', gap: 14 },
  inviteBtn: {
    backgroundColor: '#EB726D',
    paddingHorizontal: 26,
    paddingVertical: 11,
    borderRadius: 999,
    minWidth: 110,
    alignItems: 'center',
  },
  inviteTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  readyBtn: {
    backgroundColor: '#F5A61C',
    paddingHorizontal: 30,
    paddingVertical: 11,
    borderRadius: 999,
    minWidth: 146,
    alignItems: 'center',
  },
  cancelReadyBtn: { backgroundColor: '#D97706' },
  readyTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  activeTopWrap: { flex: 1.5 },
  boardBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#DCFCE7',
    minHeight: 190,
  },
  waitPill: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    backgroundColor: 'rgba(15,23,42,0.78)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  waitPillTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  undoClearBanner: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(220,38,38,0.92)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    elevation: 5,
  },
  undoClearTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  correctBurstPill: {
    position: 'absolute',
    alignSelf: 'center',
    top: '36%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#DCFCE7',
    elevation: 8,
  },
  correctBurstTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  toolbarWrap: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 6,
  },
  toolbarRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  brushPreviewWell: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    borderWidth: 2,
    borderColor: '#66BB4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tbBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tbBtnActive: { borderColor: '#66BB4B', backgroundColor: '#DCFCE7' },
  colorDotPreview: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: '#CBD5E1' },
  sizeLabelTxt: { color: '#1E293B', fontSize: 12, fontWeight: '900' },
  subTray: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  chipBtnActive: { backgroundColor: '#66BB4B' },
  chipTxt: { color: '#334155', fontSize: 11.5, fontWeight: '800' },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: '#CBD5E1' },
  swatchActive: { borderWidth: 3, borderColor: '#66BB4B' },
  slotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 8,
    paddingHorizontal: 6,
    width: '100%',
  },
  emptySlot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.65)',
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatCol: { alignItems: 'center', width: 54 },
  avatarRing: {
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    padding: 1,
    backgroundColor: '#FFFFFF',
  },
  avatarRingMe: { borderColor: '#FDE047' },
  meTag: {
    backgroundColor: '#EF4444',
    borderRadius: 6,
    paddingHorizontal: 5,
    marginTop: -6,
  },
  meTagTxt: { color: '#FFFFFF', fontSize: 8.5, fontWeight: '900' },
  scorePill: {
    backgroundColor: '#F59E0B',
    borderRadius: 8,
    paddingHorizontal: 6,
    marginTop: -6,
  },
  scorePillTxt: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '900', fontVariant: ['tabular-nums'] },
  drawingBadge: {
    backgroundColor: '#15803D',
    borderRadius: 6,
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  drawingBadgeTxt: { color: '#FFFFFF', fontSize: 8.5, fontWeight: '900' },
  correctBadge: {
    backgroundColor: '#22C55E',
    borderRadius: 6,
    paddingHorizontal: 4,
    marginBottom: 2,
  },
  correctBadgeTxt: { color: '#FFFFFF', fontSize: 8.5, fontWeight: '900' },
  wrongBadge: {
    backgroundColor: '#EF4444',
    borderRadius: 6,
    paddingHorizontal: 4,
    marginBottom: 2,
    maxWidth: 52,
  },
  wrongBadgeTxt: { color: '#FFFFFF', fontSize: 8, fontWeight: '800' },
  readyDot: {
    position: 'absolute',
    top: -2,
    right: 6,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  seatName: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '700', marginTop: 1 },
  chatBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    marginHorizontal: 10,
    borderRadius: 14,
    padding: 10,
    minHeight: 112,
  },
  chatLine: { color: '#1E293B', fontSize: 12.5, fontWeight: '600' },
  chatSender: { color: '#2563EB', fontWeight: '900' },
  chatSystem: { color: '#D97706', fontWeight: '800' },
  chatHint: { color: '#EA580C', fontWeight: '900' },
  chatCorrect: { color: '#16A34A', fontWeight: '900' },
  toastBanner: {
    alignSelf: 'center',
    backgroundColor: 'rgba(15,23,42,0.86)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
    marginTop: 4,
  },
  toastTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  reactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingTop: 5,
    gap: 6,
  },
  reactionPills: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rxChip: {
    width: 34,
    height: 30,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rxEmoji: { fontSize: 15 },
  localWrongChip: {
    maxWidth: 116,
    backgroundColor: '#FB7185',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#FFE4E6',
  },
  localWrongTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    borderRadius: 999,
    paddingHorizontal: 14,
    height: 40,
    fontSize: 13.5,
    fontWeight: '600',
  },
  sendBtn: {
    backgroundColor: '#4B9D34',
    paddingHorizontal: 18,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  sendTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  codeBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  codeCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  codeTitle: { color: '#1E293B', fontSize: 15, fontWeight: '900', textAlign: 'center' },
  codeInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#0F172A',
    fontSize: 14,
  },
  codeCancel: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeJoin: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#66BB4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
