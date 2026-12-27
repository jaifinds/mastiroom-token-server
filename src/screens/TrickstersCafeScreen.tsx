import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { TurnReactionOverlay } from '@/components/ui';
import { resolveNameStyleColor, resolveTitleTag } from '@/domain/cosmeticStyles';
import { sanitizePublicCosmetics } from '@/domain/publicCosmetics';
import { Tricksters3DScene, type TrickstersCameraPreset } from '@/components/tricksters/Tricksters3DScene';
import { TrickstersCardView } from '@/components/tricksters/TrickstersCardView';
import { TrickstersDynamiteCard } from '@/components/tricksters/TrickstersDynamiteCard';
import { TrickstersGiftBar } from '@/components/tricksters/TrickstersGiftBar';
import { TrickstersLeaveModal } from '@/components/tricksters/TrickstersLeaveModal';
import { TrickstersRulesModal } from '@/components/tricksters/TrickstersRulesModal';
import { TrickstersSettingsDrawer } from '@/components/tricksters/TrickstersSettingsDrawer';
import { TrickstersShopDrawer } from '@/components/tricksters/TrickstersShopDrawer';
import { TrickstersTableReactions } from '@/components/tricksters/TrickstersTableReactions';
import {
  ZERO_LOOK_ANGLES,
  applyCameraDragDelta,
  type CameraLookAngles,
} from '@/domain/trickstersCamera';
import { TRICKSTERS_CONSTANTS, TRICKSTERS_HATS } from '@/domain/trickstersCafe';
import { useTrickstersCafe } from '@/hooks/useTrickstersCafe';
import { services } from '@/services/ServiceContainer';
import { trickstersAudio } from '@/services/tricksters/trickstersAudio';
import { triggerTrickstersHaptic } from '@/services/tricksters/trickstersHaptics';
import {
  lockTrickstersLandscape,
  restorePortraitOrientation,
} from '@/services/tricksters/trickstersOrientation';
import type { PlayerProfile } from '@/types';
import type { TrickstersPlayerSeat } from '@/types/tricksters';

interface TrickstersCafeScreenProps {
  player: PlayerProfile;
  coinBalance: number;
  equippedAvatarId: string;
  rejoinRoomId?: string | null;
  onRejoinHandled?: () => void;
  onExitToHome: () => void;
  onOpenEarnCoins: () => void;
}

const SEAT_FAN_ANGLES = [-12, -6, 0, 6, 12] as const;

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Landscape-locked **Tricksters Cafe** combining:
 * - Dynamic orientation switch (Portrait Home Hub -> Landscape Tricksters Cafe -> Portrait on exit)
 * - Hardware-accelerated Three.js + `expo-gl` 3D café scene with smooth camera transitions
 *   (`lounge` -> `matchmaking` top-down -> `pov` seated -> `penalty` close-up -> `spectator` elevated)
 * - Real `expo-audio` BGM loop + SFX cues (`deal`, `flip`, `play`, `question`, `wire_cut`, `explosion`, `timer`, `button`)
 * - Real `expo-haptics` vibration feedback strictly honoring `Turn on vibration`
 * - Exact HUD placement matching the screen recording, safe-area insets above Android 3-button nav bar,
 *   zero fake/bot players, and 100% original copyright-safe Jokoo artwork.
 */
export function TrickstersCafeScreen({
  player,
  coinBalance,
  equippedAvatarId,
  rejoinRoomId = null,
  onRejoinHandled,
  onExitToHome,
  onOpenEarnCoins,
}: TrickstersCafeScreenProps) {
  const tc = useTrickstersCafe(player, equippedAvatarId);
  const [isLoadingIntro, setIsLoadingIntro] = useState(true);
  const [subView, setSubView] = useState<'lounge' | 'mode_select'>('lounge');
  const [rulesVisible, setRulesVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [shopVisible, setShopVisible] = useState(false);
  const [leaveConfirmVisible, setLeaveConfirmVisible] = useState(false);
  const [partyModalVisible, setPartyModalVisible] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [partyCodeInput, setPartyCodeInput] = useState('');
  const [bulletInput, setBulletInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState<number>(TRICKSTERS_CONSTANTS.turnDurationSeconds);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);

  const lookAnglesRef = useRef<CameraLookAngles>({ ...ZERO_LOOK_ANGLES });
  const cameraPresetRef = useRef<TrickstersCameraPreset>('loading');
  const flashAnim = useRef(new Animated.Value(0)).current;
  const loadProgressAnim = useRef(new Animated.Value(0)).current;
  const turnPulseAnim = useRef(new Animated.Value(1)).current;
  const lastExplodedStampRef = useRef<number | null>(null);
  const lastTickSecRef = useRef<number | null>(null);

  // Brief atmospheric loading splash ("Getting game resources...") matching u_load.jpg
  useEffect(() => {
    let active = true;
    const anim = Animated.timing(loadProgressAnim, {
      toValue: 1,
      duration: 900,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (active && finished) setIsLoadingIntro(false);
    });
    return () => {
      active = false;
      anim.stop();
    };
  }, [loadProgressAnim]);

  const prevLookDragRef = useRef({ dx: 0, dy: 0 });
  // Smooth incremental drag-to-look-around camera PanResponder over the 3D viewport (zero jumpiness)
  const lookPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
        onPanResponderGrant: () => {
          prevLookDragRef.current = { dx: 0, dy: 0 };
        },
        onPanResponderMove: (_, g) => {
          const ddx = g.dx - prevLookDragRef.current.dx;
          const ddy = g.dy - prevLookDragRef.current.dy;
          prevLookDragRef.current = { dx: g.dx, dy: g.dy };
          lookAnglesRef.current = applyCameraDragDelta(
            lookAnglesRef.current,
            ddx * 0.42,
            ddy * 0.34,
            cameraPresetRef.current,
          );
        },
        onPanResponderRelease: () => {
          prevLookDragRef.current = { dx: 0, dy: 0 };
        },
      }),
    [],
  );

  // Switch smoothly into LANDSCAPE on mount and back to PORTRAIT when leaving Tricksters Cafe
  useEffect(() => {
    void lockTrickstersLandscape();
    return () => {
      void restorePortraitOrientation();
    };
  }, []);

  // Rejoin an active match straight into the live table when opened from RejoinMatchModal
  const rejoinedRef = useRef<string | null>(null);
  const rejoinTableFn = tc.rejoinTable;
  useEffect(() => {
    if (!rejoinRoomId || rejoinedRef.current === rejoinRoomId) return;
    rejoinedRef.current = rejoinRoomId;
    setIsLoadingIntro(false);
    void rejoinTableFn(rejoinRoomId).finally(() => {
      onRejoinHandled?.();
    });
  }, [onRejoinHandled, rejoinRoomId, rejoinTableFn]);

  const mySeat = tc.room?.players.find((p) => p.id === player.id) ?? null;
  const isSpectating = Boolean(
    tc.room && tc.room.phase !== 'MATCHMAKING' && (mySeat?.isEliminated || mySeat?.isSpectating),
  );
  const isMyTurn = Boolean(tc.room && tc.room.activeTurnPlayerId === player.id);

  useEffect(() => {
    if (!isMyTurn || tc.room?.phase !== 'TURN_ACTIVE') {
      turnPulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(turnPulseAnim, { toValue: 0.55, duration: 550, useNativeDriver: true }),
        Animated.timing(turnPulseAnim, { toValue: 1, duration: 550, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isMyTurn, tc.room?.phase, turnPulseAnim]);
  const canQuestion = Boolean(
    tc.room &&
      tc.room.phase === 'TURN_ACTIVE' &&
      isMyTurn &&
      tc.room.lastPlay &&
      tc.room.lastPlay.playerId !== player.id,
  );
  const myFusesRemaining = mySeat
    ? Math.max(0, TRICKSTERS_CONSTANTS.fusesPerPlayer - mySeat.fusesCut)
    : TRICKSTERS_CONSTANTS.fusesPerPlayer;

  const equippedHat =
    TRICKSTERS_HATS.find((h) => h.id === tc.prefs.hatId) ?? TRICKSTERS_HATS[0];

  const cameraPreset: TrickstersCameraPreset = isLoadingIntro
    ? 'loading'
    : !tc.room
      ? 'lounge'
      : tc.room.phase === 'MATCHMAKING'
        ? 'matchmaking'
        : tc.room.phase === 'PENALTY_FUSE'
          ? 'penalty'
          : isSpectating
            ? 'spectator'
            : 'pov';
  cameraPresetRef.current = cameraPreset;

  // Turn timer tick + subtle woodblock audio warning when <= 5s left
  useEffect(() => {
    const deadline = tc.room?.turnDeadlineMs;
    if (!deadline) {
      setSecondsLeft(TRICKSTERS_CONSTANTS.turnDurationSeconds);
      lastTickSecRef.current = null;
      return;
    }
    const tick = () => {
      const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(s);
      if (s > 0 && s <= 5 && s !== lastTickSecRef.current) {
        lastTickSecRef.current = s;
        trickstersAudio.playSfx('timer');
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [tc.room?.turnDeadlineMs]);

  // Explosion flash overlay synchronized with 3D camera shake
  useEffect(() => {
    const exploded = tc.room?.fuseState?.exploded;
    const stamp = tc.room?.updatedAt ?? null;
    if (!exploded || !stamp || lastExplodedStampRef.current === stamp) return;
    lastExplodedStampRef.current = stamp;
    Animated.sequence([
      Animated.timing(flashAnim, { toValue: 0.65, duration: 80, useNativeDriver: true }),
      Animated.timing(flashAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
    ]).start();
  }, [flashAnim, tc.room?.fuseState?.exploded, tc.room?.updatedAt]);

  // Android hardware Back -> "Are you sure to leave?" while seated, else exit cleanly to Portrait Home
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tc.room) {
        setLeaveConfirmVisible(true);
        return true;
      }
      if (subView === 'mode_select') {
        setSubView('lounge');
        return true;
      }
      onExitToHome();
      return true;
    });
    return () => sub.remove();
  }, [onExitToHome, subView, tc.room]);

  const clickButton = () => {
    trickstersAudio.playSfx('button');
    triggerTrickstersHaptic('tap', tc.prefs.vibrationEnabled);
  };

  const handleLeaveAction = () => {
    clickButton();
    if (tc.room) {
      setLeaveConfirmVisible(true);
    } else {
      onExitToHome();
    }
  };

  const confirmLeaveNow = () => {
    clickButton();
    setLeaveConfirmVisible(false);
    void tc.leaveTable();
  };

  const actionFeedText = tc.room
    ? (tc.room.phase === 'REVEAL' || tc.room.phase === 'PENALTY_FUSE') && tc.room.revealResult
      ? `${tc.room.revealResult.penalizedPlayerName}: ${
          tc.room.revealResult.questionSucceeded
            ? 'The lie was revealed, accept penalty'
            : 'Question failed, accept penalty'
        }`
      : tc.room.lastPlay
        ? `${tc.room.lastPlay.playerName} played ${tc.room.lastPlay.count} ${titleCase(tc.room.lastPlay.claimedTheme)} card${tc.room.lastPlay.count > 1 ? 's' : ''}`
        : null
    : null;

  const tipBannerText = tc.room?.themeCard
    ? isSpectating
      ? 'The Magician card is ever-changing and can always be played as a theme card.'
      : tc.room.lastPlay
        ? `In round ${titleCase(tc.room.themeCard)}, all the cards you play will be called ${titleCase(tc.room.themeCard)}`
        : `Waiting for ${tc.room.players.find((p) => p.id === tc.room!.activeTurnPlayerId)?.displayName ?? 'Player'} to lead`
    : null;

  const renderSeatPill = (seat: TrickstersPlayerSeat | undefined, label: string) => {
    if (!seat) {
      return (
        <View style={styles.emptyChip}>
          <Text style={styles.emptyChipTxt}>{label}</Text>
        </View>
      );
    }
    const remaining = Math.max(0, 3 - seat.fusesCut);
    const active = tc.room?.phase === 'TURN_ACTIVE' && tc.room.activeTurnPlayerId === seat.id;
    const genderSymbol =
      seat.gender === 'male' ? '♂' : seat.gender === 'female' ? '♀' : '';
    const seatCos = sanitizePublicCosmetics(seat.equippedCosmetics);
    const seatNameColor = seatCos.equippedNameStyleId
      ? resolveNameStyleColor(seatCos.equippedNameStyleId)
      : '#FFFFFF';
    const seatTitle = resolveTitleTag(seatCos.equippedTitleId);
    return (
      <View style={[styles.playerChip, active && styles.playerChipActive, seat.isEliminated && styles.playerChipOut]}>
        {seat.isOwner ? <Text style={styles.ownerMini}>Owner</Text> : null}
        {seatTitle ? (
          <View
            style={{
              backgroundColor: seatTitle.bg,
              borderRadius: 4,
              paddingHorizontal: 3,
              paddingVertical: 0.5,
            }}
          >
            <Text style={{ color: seatTitle.fg, fontSize: 7, fontWeight: '900' }}>
              {seatTitle.text}
            </Text>
          </View>
        ) : null}
        {genderSymbol ? (
          <Text style={[styles.genderGlyph, seat.gender === 'female' && { color: '#F9A8D4' }]}>
            {genderSymbol}
          </Text>
        ) : null}
        <Text
          style={[styles.playerChipName, { color: seatNameColor }]}
          numberOfLines={1}
        >
          {seat.displayName}
        </Text>
        {tc.activeTurnReaction?.targetId === seat.id ? (
          <Text style={{ fontSize: 12 }}>
            {tc.activeTurnReaction.kind === 'egg' ? '🥚' : '🌹'}
          </Text>
        ) : null}
        <Text style={[styles.playerChipFuse, seat.isEliminated && { color: '#FCA5A5' }]}>
          {seat.isEliminated ? 'OUT' : `${remaining}/3`}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.root} {...lookPanResponder.panHandlers}>
      {/* REAL 3D WebGL Scene (Three.js + expo-gl) with interactive drag-to-look-around */}
      <Tricksters3DScene
        cameraPreset={cameraPreset}
        lookAnglesRef={lookAnglesRef}
        seats={tc.room?.players ?? []}
        localPlayerId={player.id}
        activeTurnPlayerId={tc.room?.activeTurnPlayerId ?? null}
        themeCard={tc.room?.themeCard ?? null}
        localHatId={tc.prefs.hatId}
        questionEffectId={tc.prefs.questionEffectId}
        leadingEffectId={tc.prefs.leadingEffectId}
        questionBurstKey={tc.questionBurstKey}
        playTossBurstKey={tc.playTossBurstKey}
        showDynamite={Boolean(tc.room && (tc.room.phase === 'PENALTY_FUSE' || tc.room.phase === 'ROUND_END'))}
        dynamiteTargetPlayerId={tc.room?.fuseState?.targetPlayerId ?? null}
        dynamiteExploded={Boolean(tc.room?.fuseState?.exploded)}
        dynamiteCutWires={
          tc.room?.fuseState
            ? (tc.room.cutWiresByPlayerId?.[tc.room.fuseState.targetPlayerId] ?? tc.room.fuseState.cutWireIndices)
            : []
        }
        dynamiteFusesCut={
          tc.room?.fuseState
            ? (tc.room.players.find((p) => p.id === tc.room!.fuseState!.targetPlayerId)?.fusesCut ?? 0)
            : 0
        }
        playedCardCount={tc.room?.lastPlay?.count ?? 0}
      />

      {isLoadingIntro ? (
        <View style={styles.loadingOverlay}>
          <Text style={styles.loadingBrand}>Jokoo • Tricksters Cafe</Text>
          <Text style={styles.loadingSub}>Getting game resources...</Text>
          <View style={styles.loadingTrack}>
            <Animated.View
              style={[
                styles.loadingFill,
                {
                  width: loadProgressAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['12%', '100%'],
                  }),
                },
              ]}
            />
          </View>
        </View>
      ) : null}

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        {/* TOP HUD BAR (Landscape Left/Center/Right layout matching recording!) */}
        <View style={styles.topBar}>
          <View style={styles.topLeftGroup}>
            <Pressable
              onPress={() => {
                clickButton();
                if (tc.room) setSettingsVisible(true);
                else onExitToHome();
              }}
              style={styles.hudCircle}
              accessibilityLabel={tc.room ? 'Open menu' : 'Exit to Portrait Home'}
            >
              <Ionicons name={tc.room ? 'menu' : 'chevron-back'} size={18} color="#FFFFFF" />
            </Pressable>

            {/* Theme Card mini badge + speech pill directly top-left during gameplay */}
            {tc.room?.themeCard ? (
              <View style={styles.themeTopRow}>
                <TrickstersCardView kind={tc.room.themeCard} size="xs" />
                <View>
                  <View style={styles.themeSpeech}>
                    <Text style={styles.themeSpeechTxt}>
                      Theme card: {titleCase(tc.room.themeCard)}
                    </Text>
                  </View>
                  {actionFeedText ? (
                    <Text style={styles.feedSubTxt} numberOfLines={1}>
                      {actionFeedText}
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : (
              <Pressable
                onPress={() => {
                  clickButton();
                  onOpenEarnCoins();
                }}
                style={styles.walletPill}
              >
                <Ionicons name="star" size={13} color="#FDE047" />
                <Text style={styles.walletText}>
                  {player.displayName} • {coinBalance.toLocaleString()} Coins
                </Text>
                <View style={styles.walletPlus}>
                  <Ionicons name="add" size={13} color="#451A03" />
                </View>
              </Pressable>
            )}
          </View>

          {/* Center Countdown Timer / Mode Title */}
          <View style={styles.topCenter}>
            {tc.room?.phase === 'TURN_ACTIVE' ? (
              <Animated.View
                style={[
                  styles.timerPill,
                  isMyTurn && { borderColor: '#FDE047', opacity: turnPulseAnim },
                ]}
              >
                <Ionicons name="time-outline" size={14} color={secondsLeft <= 5 ? '#FCA5A5' : isMyTurn ? '#FDE047' : '#FFFFFF'} />
                <Text style={[styles.timerTxt, secondsLeft <= 5 && { color: '#FCA5A5' }]}>
                  {isMyTurn ? `YOUR TURN • ${secondsLeft}s` : `${secondsLeft}s`}
                </Text>
              </Animated.View>
            ) : tc.room?.phase === 'MATCHMAKING' ? (
              <Text style={styles.modeBannerTxt}>
                {tc.room.mode === 'gold' ? 'Gold Mode' : 'Free Mode (Standard)'} Matching • {tc.room.roomCode}
              </Text>
            ) : (
              <Text style={styles.modeBannerTxt}>Jokoo • Tricksters Cafe</Text>
            )}
          </View>

          {/* Top Right Controls (Fuse 3/3, Shop, Rules ?, Settings gear) */}
          <View style={styles.topRightGroup}>
            {tc.room ? (
              <View style={styles.fusePill}>
                <Ionicons name="flame" size={12} color="#4ADE80" />
                <Text style={styles.fuseTxt}>{myFusesRemaining}/3</Text>
              </View>
            ) : (
              <Pressable
                onPress={() => {
                  clickButton();
                  setShopVisible(true);
                }}
                style={styles.hudLabeledBtn}
              >
                <Ionicons name="storefront-outline" size={16} color="#FDE68A" />
                <Text style={styles.hudLabeledTxt}>Shop</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => {
                clickButton();
                setRulesVisible(true);
              }}
              style={styles.hudCircle}
              accessibilityLabel="Rules"
            >
              <Ionicons name="help" size={18} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => {
                clickButton();
                lookAnglesRef.current = { ...ZERO_LOOK_ANGLES };
              }}
              style={styles.hudCircle}
              accessibilityLabel="Reset 3D camera view"
            >
              <Ionicons name="compass-outline" size={18} color="#38BDF8" />
            </Pressable>
            <Pressable
              onPress={() => {
                clickButton();
                const nextMuted = !voiceMuted;
                setVoiceMuted(nextMuted);
                void services.voice.setMicEnabled(!nextMuted);
              }}
              style={styles.hudCircle}
              accessibilityLabel={voiceMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              <Ionicons
                name={voiceMuted ? 'mic-off' : 'mic'}
                size={17}
                color={voiceMuted ? '#FCA5A5' : '#4ADE80'}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                clickButton();
                const nextSpeaker = !speakerOn;
                setSpeakerOn(nextSpeaker);
                void services.voice.setSpeakerEnabled(nextSpeaker);
              }}
              style={styles.hudCircle}
              accessibilityLabel={speakerOn ? 'Mute room audio' : 'Unmute room audio'}
            >
              <Ionicons
                name={speakerOn ? 'volume-high' : 'volume-mute'}
                size={17}
                color={speakerOn ? '#FFFFFF' : '#94A3B8'}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                clickButton();
                setSettingsVisible(true);
              }}
              style={styles.hudCircle}
              accessibilityLabel="Settings"
            >
              <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        {/* CENTER / BOTTOM LANDSCAPE CONTENT */}
        <View style={styles.mainStage}>
          {tc.errorMessage ? (
            <Pressable onPress={tc.clearError} style={styles.errorToast}>
              <Text style={styles.errorTxt}>{tc.errorMessage}</Text>
            </Pressable>
          ) : null}

          {!tc.room && subView === 'mode_select' ? (
            // LANDSCAPE MODE SELECT (matching f_06!)
            <View style={styles.modeSelectRow}>
              <Pressable
                onPress={() => {
                  clickButton();
                  setSubView('lounge');
                }}
                style={styles.modeBackBtn}
              >
                <Ionicons name="arrow-back" size={18} color="#FDE68A" />
                <Text style={styles.modeBackTxt}>Back</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  clickButton();
                  tc.setMode('standard');
                  setSubView('lounge');
                }}
                style={[styles.modeTile, tc.mode === 'standard' && styles.modeTileCyan]}
              >
                <Ionicons name="cafe" size={32} color="#38BDF8" />
                <Text style={styles.modeTileTitle}>Standard Mode</Text>
                <Text style={styles.modeTileSub}>Free • Casual 4-player bluffing</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  clickButton();
                  tc.setMode('gold');
                  setSubView('lounge');
                }}
                style={[styles.modeTile, tc.mode === 'gold' && styles.modeTileAmber]}
              >
                <Ionicons name="trophy" size={32} color="#FDE047" />
                <Text style={styles.modeTileTitle}>Gold Mode</Text>
                <Text style={styles.modeTileSub}>
                  Entry: {TRICKSTERS_CONSTANTS.goldEntryFee} Coins • Base: {TRICKSTERS_CONSTANTS.goldBasePoints}
                </Text>
              </Pressable>
            </View>
          ) : !tc.room ? (
            // LANDSCAPE LOUNGE (matching f_03 & f_29: 3D hero avatar behind oak table, bottom cyan Party + amber Start matching)
            <View style={styles.loungeBottom}>
              <Text style={styles.hatLabelBadge}>{equippedHat.label} • {tc.prefs.questionEffectId}</Text>
              <Pressable
                onPress={() => {
                  clickButton();
                  setSubView('mode_select');
                }}
                style={styles.modeSwitchPill}
              >
                <Text style={styles.modeSwitchTxt}>Mode: {tc.mode === 'gold' ? 'Gold' : 'Free'}</Text>
                <Ionicons name="swap-horizontal" size={15} color="#FDE68A" />
              </Pressable>
              <View style={styles.loungeBtnPair}>
                <Pressable
                  onPress={() => {
                    clickButton();
                    setPartyModalVisible(true);
                  }}
                  style={styles.neonPartyBtn}
                >
                  <Text style={styles.neonPartyTxt}>Party</Text>
                </Pressable>
                <Pressable
                  disabled={tc.isBusy}
                  onPress={() => {
                    clickButton();
                    void tc.startMatching();
                  }}
                  style={[styles.neonMatchBtn, tc.isBusy && { opacity: 0.65 }]}
                >
                  <Text style={styles.neonMatchTxt}>
                    {tc.isBusy ? 'Matching...' : 'Start matching'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : tc.room.phase === 'MATCHMAKING' ? (
            // OVERHEAD MATCHMAKING OVERLAY (matching f_07!)
            <View style={styles.matchmakingOverlay}>
              <View style={styles.matchSeatsRow}>
                {renderSeatPill(tc.room.players[0], 'Seat 1')}
                {renderSeatPill(tc.room.players[1], 'Seat 2')}
                {renderSeatPill(tc.room.players[2], 'Seat 3')}
                {renderSeatPill(tc.room.players[3], 'Seat 4')}
              </View>

              <View style={styles.matchBottomBar}>
                <Pressable onPress={handleLeaveAction} style={styles.leaveMiniBtn}>
                  <Ionicons name="exit-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.leaveMiniTxt}>Leave</Text>
                </Pressable>

                <View style={styles.matchingGlowPill}>
                  <Text style={styles.matchingGlowTxt}>
                    {tc.room.players.length < 4 ? `Matching... (${tc.room.players.length}/4)` : 'Starting!'}
                  </Text>
                </View>

                <View style={styles.strangerWrap}>
                  <Text style={styles.strangerTxt}>No strangers</Text>
                  <Switch
                    value={tc.noStrangers}
                    onValueChange={tc.setNoStrangers}
                    trackColor={{ false: '#334155', true: '#22D3EE' }}
                    thumbColor="#FFFFFF"
                  />
                </View>

                {tc.room.ownerPlayerId === player.id &&
                tc.room.players.length >= TRICKSTERS_CONSTANTS.minPlayersToStart ? (
                  <Pressable onPress={() => void tc.startTableNow()} style={styles.neonMatchBtnCompact}>
                    <Text style={styles.neonMatchTxt}>Start Now</Text>
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.fairPlayTxt}>! Teaming is not allowed with more than 3 players</Text>
            </View>
          ) : (
            // ACTIVE LANDSCAPE GAMEPLAY / REVEAL / PENALTY / SPECTATOR / GAME_OVER
            <View style={styles.gameplayOverlay}>
              {/* Opponents nameplate strip */}
              <View style={styles.opponentsStrip}>
                {tc.room.players
                  .filter((p) => p.id !== player.id)
                  .map((p) => renderSeatPill(p, p.displayName))}
                {isSpectating ? (
                  <View style={styles.spectatorBadge}>
                    <Ionicons name="eye" size={13} color="#BAE6FD" />
                    <Text style={styles.spectatorTxt}>Spectating</Text>
                  </View>
                ) : null}
              </View>

              {/* Right-side compact Gift Bar matching u_reveal.jpg / u_boom.jpg / u_spec.jpg */}
              <View style={styles.rightGiftAnchor}>
                <TrickstersGiftBar
                  opponents={tc.room.players.filter((p) => p.id !== player.id)}
                  coinBalance={coinBalance}
                  onSendGift={(target, giftId, cost) => {
                    void tc.sendTableGift(target, giftId, cost);
                  }}
                />
              </View>

              {/* Center Interactive Phase Modal ONLY when needed (Reveal / Dynamite Cut / Round End / Champion) */}
              {tc.room.phase === 'REVEAL' && tc.room.revealResult ? (
                <View style={styles.centerOverlayPanel}>
                  <Text style={styles.panelTitle}>
                    {tc.room.revealResult.questionSucceeded
                      ? 'The lie was revealed!'
                      : 'Question failed — Honest play!'}
                  </Text>
                  <Text style={styles.revealPenaltySub}>
                    {tc.room.revealResult.penalizedPlayerName} must accept the 3-wire fuse penalty
                  </Text>
                  <View style={styles.revealCardsRow}>
                    {tc.room.revealResult.revealedCards.map((c) => (
                      <TrickstersCardView
                        key={c.id}
                        kind={c.kind}
                        size="sm"
                        revealStatus={c.matchesTheme ? 'match' : 'bluff'}
                      />
                    ))}
                  </View>
                  <Pressable
                    onPress={() => {
                      clickButton();
                      void tc.proceedToFusePenalty();
                    }}
                    style={styles.neonMatchBtnCompact}
                  >
                    <Text style={styles.neonMatchTxt}>Accept Penalty</Text>
                  </Pressable>
                </View>
              ) : tc.room.phase === 'PENALTY_FUSE' && tc.room.fuseState ? (
                <View style={styles.dynamitePanel}>
                  <TrickstersDynamiteCard
                    targetName={tc.room.fuseState.targetPlayerName}
                    isTarget={tc.room.fuseState.targetPlayerId === player.id}
                    fusesCut={
                      tc.room.players.find((p) => p.id === tc.room!.fuseState!.targetPlayerId)?.fusesCut ?? 0
                    }
                    cutWireIndices={
                      tc.room.cutWiresByPlayerId?.[tc.room.fuseState.targetPlayerId] ??
                      tc.room.fuseState.cutWireIndices
                    }
                    exploded={tc.room.fuseState.exploded}
                    isBusy={tc.isBusy}
                    onCutWire={(idx) => void tc.cutFuseWire(idx)}
                  />
                </View>
              ) : tc.room.phase === 'ROUND_END' ? (
                <View style={styles.centerOverlayPanel}>
                  <Text style={styles.panelTitle}>
                    {tc.room.fuseState?.exploded
                      ? `BOOM! ${tc.room.fuseState.targetPlayerName} Eliminated`
                      : 'Safe Wire! Fuse Disarmed'}
                  </Text>
                  <Pressable
                    onPress={() => {
                      clickButton();
                      void tc.dealNextRound();
                    }}
                    style={styles.neonMatchBtnCompact}
                  >
                    <Text style={styles.neonMatchTxt}>Next Round</Text>
                  </Pressable>
                </View>
              ) : tc.room.phase === 'GAME_OVER' ? (
                <View style={styles.centerOverlayPanel}>
                  <Ionicons name="trophy" size={30} color="#FDE047" />
                  <Text style={styles.panelTitle}>
                    Champion: {tc.room.players.find((p) => p.id === tc.room!.winnerPlayerId)?.displayName ?? 'Winner'}
                  </Text>
                  <View style={styles.loungeBtnPair}>
                    <Pressable onPress={() => void tc.matchAgain()} style={styles.cyanBtn}>
                      <Text style={styles.cyanBtnTxt}>Match again</Text>
                    </Pressable>
                    <Pressable onPress={handleLeaveAction} style={styles.neonMatchBtnCompact}>
                      <Text style={styles.neonMatchTxt}>Leave</Text>
                    </Pressable>
                  </View>
                </View>
              ) : tipBannerText ? (
                <View style={styles.tipBanner}>
                  <Text style={styles.tipTxt}>{tipBannerText}</Text>
                </View>
              ) : null}

              {/* BOTTOM LANDSCAPE BAR: Chat Bubble (left) + Fanned 5-Card Hand (center) + Check / Play & Question (right) */}
              <View style={styles.bottomDeckRow}>
                <View style={styles.bottomLeftRail}>
                  <Pressable
                    onPress={() => {
                      clickButton();
                      setChatOpen((v) => !v);
                    }}
                    style={styles.chatBubble}
                    accessibilityLabel="Toggle chat"
                  >
                    <Ionicons name="chatbox-ellipses-outline" size={20} color="#FFFFFF" />
                  </Pressable>
                  {tc.lastSfxLabel && tc.prefs.sfxVolume > 0 ? (
                    <Text style={styles.sfxBadge}>{tc.lastSfxLabel}</Text>
                  ) : null}
                </View>

                {tc.room.phase === 'TURN_ACTIVE' && !isSpectating ? (
                  <View style={styles.handFanCenter}>
                    {tc.myHand.map((card, idx) => (
                      <View key={card.id} style={idx > 0 ? { marginLeft: -10 } : undefined}>
                        <TrickstersCardView
                          kind={card.kind}
                          faceDown={!tc.isCheckingHand}
                          selected={tc.selectedCardIds.includes(card.id)}
                          size="sm"
                          tiltDeg={SEAT_FAN_ANGLES[idx] ?? 0}
                          onPress={() => {
                            trickstersAudio.playSfx('flip');
                            triggerTrickstersHaptic('tap', tc.prefs.vibrationEnabled);
                            if (!tc.isCheckingHand) {
                              tc.setIsCheckingHand(true);
                              return;
                            }
                            tc.toggleCardSelection(card.id);
                          }}
                        />
                      </View>
                    ))}
                  </View>
                ) : (
                  <TrickstersTableReactions
                    onSendReaction={(label) => {
                      clickButton();
                      void tc.sendBulletComment(label);
                    }}
                  />
                )}

                {tc.room.phase === 'TURN_ACTIVE' && !isSpectating ? (
                  !tc.isCheckingHand ? (
                    <Pressable
                      onPress={() => {
                        trickstersAudio.playSfx('flip');
                        triggerTrickstersHaptic('card', tc.prefs.vibrationEnabled);
                        tc.setIsCheckingHand(true);
                      }}
                      style={styles.checkStackBtn}
                    >
                      <Ionicons name="eye" size={16} color="#451A03" />
                      <Text style={styles.checkStackTxt}>Check</Text>
                    </Pressable>
                  ) : (
                    <View style={styles.actionCirclePair}>
                      <Pressable
                        disabled={!isMyTurn || tc.selectedCardIds.length === 0 || tc.isBusy}
                        onPress={() => void tc.playSelectedCards()}
                        style={[
                          styles.playCircle,
                          (!isMyTurn || tc.selectedCardIds.length === 0) && { opacity: 0.45 },
                        ]}
                      >
                        <Ionicons name="layers" size={17} color="#FFFFFF" />
                        <Text style={styles.circleLbl}>
                          Play{tc.selectedCardIds.length > 0 ? ` ${tc.selectedCardIds.length}` : ''}
                        </Text>
                      </Pressable>
                      <Pressable
                        disabled={!canQuestion || tc.isBusy}
                        onPress={() => void tc.questionPreviousPlayer()}
                        style={[styles.questionCircle, !canQuestion && { opacity: 0.4 }]}
                      >
                        <Text style={styles.qBig}>?</Text>
                        <Text style={styles.circleLbl}>Question</Text>
                      </Pressable>
                    </View>
                  )
                ) : (
                  <View style={{ width: 64 }} />
                )}
              </View>

              {chatOpen && !tc.prefs.blockBulletComments ? (
                <View style={styles.chatDrawer}>
                  <ScrollView style={{ maxHeight: 54 }}>
                    {(tc.room.bulletComments ?? []).slice(-4).map((b) => (
                      <Text key={b.id} style={styles.chatLine}>
                        <Text style={{ color: '#FDE68A', fontWeight: '800' }}>{b.senderName}: </Text>
                        {b.text}
                      </Text>
                    ))}
                  </ScrollView>
                  <View style={styles.chatInputRow}>
                    <TextInput
                      value={bulletInput}
                      onChangeText={setBulletInput}
                      placeholder="Send bullet comment..."
                      placeholderTextColor="rgba(255,255,255,0.45)"
                      maxLength={80}
                      style={styles.chatInput}
                    />
                    <Pressable
                      onPress={() => {
                        if (!bulletInput.trim()) return;
                        clickButton();
                        void tc.sendBulletComment(bulletInput);
                        setBulletInput('');
                      }}
                      style={styles.chatSend}
                    >
                      <Ionicons name="send" size={14} color="#451A03" />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          )}
        </View>
      </SafeAreaView>

      {/* Private Party Join / Create Modal */}
      <Modal visible={partyModalVisible} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalBackdrop}>
          <LinearGradient colors={['#183244', '#0F212E']} style={styles.partyModal}>
            <Text style={styles.panelTitle}>Private Party Table</Text>
            <TextInput
              value={partyCodeInput}
              onChangeText={(t) => setPartyCodeInput(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="6-char table code"
              placeholderTextColor="rgba(255,255,255,0.45)"
              style={styles.partyInput}
              maxLength={6}
            />
            <View style={styles.loungeBtnPair}>
              <Pressable
                onPress={() => {
                  clickButton();
                  setPartyModalVisible(false);
                  void tc.startMatching(tc.mode, true);
                }}
                style={styles.neonPartyBtn}
              >
                <Text style={styles.neonPartyTxt}>Create</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  clickButton();
                  void tc.joinByCode(partyCodeInput).then((res) => {
                    if (res.ok) setPartyModalVisible(false);
                  });
                }}
                style={styles.neonMatchBtn}
              >
                <Text style={styles.neonMatchTxt}>Join</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => setPartyModalVisible(false)} style={{ alignSelf: 'center', padding: 4 }}>
              <Text style={styles.modeBackTxt}>Cancel</Text>
            </Pressable>
          </LinearGradient>
        </View>
      </Modal>

      <TrickstersRulesModal visible={rulesVisible} onClose={() => setRulesVisible(false)} />
      <TrickstersSettingsDrawer
        visible={settingsVisible}
        prefs={tc.prefs}
        showMatchAgain={Boolean(tc.room)}
        onUpdatePrefs={tc.updatePrefs}
        onMatchAgain={() => {
          clickButton();
          void tc.matchAgain();
        }}
        onLeave={handleLeaveAction}
        onClose={() => setSettingsVisible(false)}
      />
      <TrickstersLeaveModal
        visible={leaveConfirmVisible}
        onStay={() => {
          clickButton();
          setLeaveConfirmVisible(false);
        }}
        onConfirmLeave={confirmLeaveNow}
      />
      <TrickstersShopDrawer
        visible={shopVisible}
        prefs={tc.prefs}
        onUpdatePrefs={(patch) => {
          clickButton();
          tc.updatePrefs(patch);
        }}
        onClose={() => setShopVisible(false)}
      />

      <Animated.View
        pointerEvents="none"
        style={[styles.boomFlashOverlay, { opacity: flashAnim }]}
      />
      <TurnReactionOverlay activeEvent={tc.activeTurnReaction} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0F212E' },
  safeArea: { flex: 1, justifyContent: 'space-between' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 6,
    gap: 10,
  },
  topLeftGroup: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  topCenter: { alignItems: 'center', justifyContent: 'center' },
  topRightGroup: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, justifyContent: 'flex-end' },
  hudCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hudLabeledBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.74)',
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.4)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  hudLabeledTxt: { color: '#FEF3C7', fontSize: 12, fontWeight: '800' },
  walletPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.74)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.45)',
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
  },
  walletText: { color: '#FFFBEB', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  walletPlus: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  themeSpeech: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  themeSpeechTxt: { color: '#0F172A', fontSize: 11.5, fontWeight: '900' },
  feedSubTxt: { color: '#FDE68A', fontSize: 10.5, fontWeight: '800', marginTop: 1, maxWidth: 230 },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.85)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  timerTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', fontVariant: ['tabular-nums'] },
  modeBannerTxt: { color: '#FDE68A', fontSize: 13, fontWeight: '900' },
  fusePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.8)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#4ADE80',
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  fuseTxt: { color: '#DCFCE7', fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] },
  mainStage: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 14, paddingBottom: 6, gap: 6 },
  errorToast: {
    alignSelf: 'center',
    backgroundColor: 'rgba(153,27,27,0.88)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  errorTxt: { color: '#FEE2E2', fontSize: 12, fontWeight: '800' },

  // Lounge
  loungeBottom: { alignItems: 'center', gap: 8, paddingBottom: 4 },
  hatLabelBadge: { color: '#E0F2FE', fontSize: 11.5, fontWeight: '800', backgroundColor: 'rgba(15,23,42,0.6)', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999 },
  modeSwitchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  modeSwitchTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  loungeBtnPair: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  neonPartyBtn: {
    minWidth: 132,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(14,116,144,0.42)',
    borderWidth: 2,
    borderColor: '#22D3EE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  neonPartyTxt: { color: '#ECFEFF', fontSize: 15, fontWeight: '900' },
  neonMatchBtn: {
    minWidth: 170,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(180,83,9,0.52)',
    borderWidth: 2,
    borderColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  neonMatchBtnCompact: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: 'rgba(180,83,9,0.75)',
    borderWidth: 2,
    borderColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  neonMatchTxt: { color: '#FEF9C3', fontSize: 14.5, fontWeight: '900' },

  // Mode Select
  modeSelectRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  modeBackBtn: {
    position: 'absolute',
    left: 0,
    top: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.75)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  modeBackTxt: { color: '#FDE68A', fontSize: 12.5, fontWeight: '800' },
  modeTile: {
    width: 230,
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  modeTileCyan: { borderColor: '#22D3EE' },
  modeTileAmber: { borderColor: '#FDE047' },
  modeTileTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  modeTileSub: { color: '#CBD5E1', fontSize: 12, fontWeight: '600', textAlign: 'center' },

  // Matchmaking
  matchmakingOverlay: { flex: 1, justifyContent: 'space-between', alignItems: 'center' },
  matchSeatsRow: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  matchBottomBar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  matchingGlowPill: {
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.75)',
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 8,
  },
  matchingGlowTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  leaveMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.8)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  leaveMiniTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  strangerWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  strangerTxt: { color: '#F1F5F9', fontSize: 12, fontWeight: '700' },
  fairPlayTxt: { color: '#CBD5E1', fontSize: 11, fontWeight: '600' },

  // Gameplay
  gameplayOverlay: { flex: 1, justifyContent: 'space-between', gap: 4 },
  opponentsStrip: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  playerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.76)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  playerChipActive: { borderColor: '#FDE047', backgroundColor: 'rgba(120,53,15,0.8)' },
  playerChipOut: { opacity: 0.55 },
  ownerMini: { color: '#431407', backgroundColor: '#FB923C', fontSize: 9, fontWeight: '900', paddingHorizontal: 4, borderRadius: 4 },
  playerChipName: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800', maxWidth: 96 },
  genderGlyph: { color: '#7DD3FC', fontSize: 11, fontWeight: '900' },
  playerChipFuse: { color: '#86EFAC', fontSize: 11, fontWeight: '900', fontVariant: ['tabular-nums'] },
  rightGiftAnchor: { position: 'absolute', right: 0, top: 38, zIndex: 4 },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10,20,28,0.68)',
    zIndex: 25,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingBrand: { color: '#FDE047', fontSize: 24, fontWeight: '900', letterSpacing: 0.8 },
  loadingSub: { color: '#E2E8F0', fontSize: 13.5, fontWeight: '700' },
  loadingTrack: {
    width: 240,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  loadingFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#22D3EE',
  },
  emptyChip: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(253,224,71,0.45)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  emptyChipTxt: { color: '#FDE68A', fontSize: 11, fontWeight: '700' },
  spectatorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(14,116,144,0.86)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#38BDF8',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  spectatorTxt: { color: '#E0F2FE', fontSize: 11, fontWeight: '900' },
  centerOverlayPanel: {
    alignSelf: 'center',
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(245,158,11,0.55)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 8,
  },
  dynamitePanel: {
    alignSelf: 'center',
    width: 340,
    maxWidth: '92%',
    backgroundColor: 'rgba(15,23,42,0.84)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(239,68,68,0.5)',
    padding: 10,
  },
  panelTitle: { color: '#FFFBEB', fontSize: 15, fontWeight: '900', textAlign: 'center' },
  revealPenaltySub: { color: '#FCA5A5', fontSize: 11.5, fontWeight: '800', textAlign: 'center' },
  revealCardsRow: { flexDirection: 'row', gap: 10 },
  tipBanner: {
    alignSelf: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  tipTxt: { color: '#FDE68A', fontSize: 11.5, fontWeight: '700' },
  cyanBtn: {
    minHeight: 40,
    borderRadius: 999,
    backgroundColor: '#38BDF8',
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cyanBtnTxt: { color: '#082F49', fontSize: 14, fontWeight: '900' },

  // Bottom Deck Row
  bottomDeckRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
  bottomLeftRail: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chatBubble: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(15,23,42,0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sfxBadge: { color: '#FDE68A', fontSize: 10.5, fontWeight: '800', backgroundColor: 'rgba(15,23,42,0.72)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  handFanCenter: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  checkStackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FDE047',
    borderWidth: 2,
    borderColor: '#FFFBEB',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  checkStackTxt: { color: '#451A03', fontSize: 14, fontWeight: '900' },
  actionCirclePair: { flexDirection: 'row', gap: 8 },
  playCircle: {
    minWidth: 66,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(217,119,6,0.92)',
    borderWidth: 2,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionCircle: {
    minWidth: 66,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderWidth: 2,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qBig: { color: '#FFFFFF', fontSize: 17, fontWeight: '900', lineHeight: 18 },
  circleLbl: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  chatDrawer: {
    position: 'absolute',
    left: 0,
    bottom: 50,
    width: 260,
    backgroundColor: 'rgba(15,23,42,0.92)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.4)',
    padding: 8,
    gap: 6,
  },
  chatLine: { color: '#F1F5F9', fontSize: 11 },
  chatInputRow: { flexDirection: 'row', gap: 6 },
  chatInput: {
    flex: 1,
    minHeight: 34,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 10,
    color: '#FFFFFF',
    fontSize: 12,
  },
  chatSend: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,16,22,0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  partyModal: {
    width: 360,
    maxWidth: '92%',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(56,189,248,0.45)',
    padding: 18,
    gap: 12,
    alignItems: 'center',
  },
  partyInput: {
    width: '100%',
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.45)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 14,
    color: '#FFFFFF',
    fontWeight: '900',
    fontSize: 16,
    letterSpacing: 2,
    textAlign: 'center',
  },
  boomFlashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#EF4444',
  },
});
