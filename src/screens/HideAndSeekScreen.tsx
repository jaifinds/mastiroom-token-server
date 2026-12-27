import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  BackHandler,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge } from '@/components/ui';
import {
  GameOverviewModal,
  HideAndSeek3DScene,
  HideAndSeekExitModal,
  HideAndSeekSettingsModal,
  RoleIntroModal,
  VirtualJoystick,
} from '@/components/hideAndSeek';
import { resolveNameStyleColor, resolveTrailColorHex } from '@/domain/cosmeticStyles';
import { sanitizePublicCosmetics } from '@/domain/publicCosmetics';
import {
  HIDE_AND_SEEK_CONSTANTS,
  HIDE_AND_SEEK_EMOTES,
  HIDE_AND_SEEK_PROP_LABELS,
  computeMidGameExitPenalty,
  countRemainingHiders,
  formatMatchClock,
} from '@/domain/hideAndSeek';
import { useHideAndSeek } from '@/hooks/useHideAndSeek';
import { services } from '@/services/ServiceContainer';
import { hideAndSeekAudio } from '@/services/hideAndSeek/hideAndSeekAudio';
import {
  lockHideAndSeekLandscape,
  restoreHideAndSeekPortrait,
} from '@/services/hideAndSeek/hideAndSeekOrientation';
import type { PlayerProfile } from '@/types';

interface HideAndSeekScreenProps {
  player: PlayerProfile;
  coinBalance: number;
  equippedAvatarId: string;
  rejoinRoomId?: string | null;
  onRejoinHandled?: () => void;
  onExitToHome: () => void;
}

/**
 * Full-featured landscape **3D Hide and Seek** screen inside **Jokoo** (`com.spyvoice.app`).
 * Replicates the entire `00:00`–`02:08` experience:
 * - Game Overview 5-slide parchment guide over dimmed 3D retro bar lobby
 * - Interactive 3D retro lounge lobby with joystick movement, orbit camera, player strip, Public/Private, Start/Matching...
 * - Role Assignment 3-panel parchment briefing (`You are the Hider` / `You are the Seeker`)
 * - 3D Hospital Ward & Restroom arena with Transform props + rotation arrows, X-ray Vision, Counter, Attack, Kill Feed,
 *   Danger vignette, Spectator switcher bar, Parchment Settings sliders (`Camera Sensitivity`, `BGM`, `Sound`),
 *   and Mid-Game Exit confirmation (`-10 Gold`).
 */
export function HideAndSeekScreen({
  player,
  coinBalance,
  equippedAvatarId,
  rejoinRoomId = null,
  onRejoinHandled,
  onExitToHome,
}: HideAndSeekScreenProps) {
  const insets = useSafeAreaInsets();
  const hs = useHideAndSeek(player, equippedAvatarId);

  const [overviewVisible, setOverviewVisible] = useState(!rejoinRoomId);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [exitModalVisible, setExitModalVisible] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [joinCodeModalVisible, setJoinCodeModalVisible] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [emoteBarOpen, setEmoteBarOpen] = useState(false);
  const [roleDismissedRound, setRoleDismissedRound] = useState<number | null>(null);
  const urgencyPulse = useRef(new Animated.Value(1)).current;

  const joystickVecRef = useRef({ x: 0, y: 0 });
  const cameraYawRef = useRef(0);
  const cameraPitchRef = useRef(0.18);
  const sensitivityRef = useRef(hs.settings.cameraSensitivity);
  sensitivityRef.current = hs.settings.cameraSensitivity;
  const enteredRef = useRef(false);
  const rejoinedRef = useRef<string | null>(null);

  // Switch cleanly into LANDSCAPE on mount and restore PORTRAIT on exit
  useEffect(() => {
    void lockHideAndSeekLandscape();
    return () => {
      void restoreHideAndSeekPortrait();
    };
  }, []);

  // Join/create live lobby OR rejoin active match from RejoinMatchModal
  useEffect(() => {
    if (rejoinRoomId) {
      if (rejoinedRef.current === rejoinRoomId) return;
      rejoinedRef.current = rejoinRoomId;
      setOverviewVisible(false);
      void hs.rejoinRoom(rejoinRoomId).finally(() => onRejoinHandled?.());
      return;
    }
    if (enteredRef.current || hs.room) return;
    enteredRef.current = true;
    void hs.joinOrCreateLobby(true);
    // Enter room once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rejoinRoomId]);

  // Android hardware Back -> Settings/Exit confirmation
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (exitModalVisible) {
        setExitModalVisible(false);
        return true;
      }
      if (settingsVisible) {
        setSettingsVisible(false);
        return true;
      }
      setExitModalVisible(true);
      return true;
    });
    return () => sub.remove();
  }, [exitModalVisible, settingsVisible]);

  const prevLookRef = useRef({ dx: 0, dy: 0 });
  // Right-half screen look-around / orbit camera using true incremental deltas (silky 1:1 drag!)
  const cameraLookPan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5,
        onPanResponderGrant: () => {
          prevLookRef.current = { dx: 0, dy: 0 };
        },
        onPanResponderMove: (_, g) => {
          const ddx = g.dx - prevLookRef.current.dx;
          const ddy = g.dy - prevLookRef.current.dy;
          prevLookRef.current = { dx: g.dx, dy: g.dy };
          const factor = 0.0028 + (sensitivityRef.current / 100) * 0.0085;
          cameraYawRef.current -= ddx * factor;
          cameraPitchRef.current = Math.max(
            -0.25,
            Math.min(0.88, cameraPitchRef.current + ddy * factor * 0.72),
          );
        },
        onPanResponderRelease: () => {
          prevLookRef.current = { dx: 0, dy: 0 };
        },
      }),
    [],
  );

  const handleJoystickChange = useCallback((vec: { x: number; y: number }) => {
    joystickVecRef.current = vec;
  }, []);

  const confirmExitNow = useCallback(async () => {
    hideAndSeekAudio.playSfx('click');
    setExitModalVisible(false);
    setSettingsVisible(false);
    setIsExiting(true);
    try {
      await hs.leaveRoom({ chargePenalty: true });
    } finally {
      setIsExiting(false);
      onExitToHome();
    }
  }, [hs, onExitToHome]);

  const room = hs.room;
  const phase = room?.phase ?? 'lobby';
  const local = hs.localPlayer;
  const isHospital = phase !== 'lobby';
  const isSpectating = Boolean(
    room && isHospital && (local?.isEliminated || phase === 'spectating'),
  );
  const { remaining: hidersLeft, total: hidersTotal } = room
    ? countRemainingHiders(room)
    : { remaining: 0, total: 0 };
  const hidersList = room ? room.players.filter((p) => p.role === 'hider') : [];
  const seekersList = room ? room.players.filter((p) => p.role === 'seeker') : [];
  const showRoleIntro =
    Boolean(room && phase === 'role_intro' && roleDismissedRound !== room.roundNumber);
  const isClockUrgent =
    (phase === 'hiding' || phase === 'searching') &&
    hs.clockSecondsLeft > 0 &&
    hs.clockSecondsLeft <= 10;

  useEffect(() => {
    if (!isClockUrgent && !hs.isMatching) {
      urgencyPulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(urgencyPulse, { toValue: 0.45, duration: 420, useNativeDriver: true }),
        Animated.timing(urgencyPulse, { toValue: 1, duration: 420, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [hs.isMatching, isClockUrgent, urgencyPulse]);
  const exitInfo = computeMidGameExitPenalty(phase, coinBalance);
  const latestEmoteBySender = new Map<string, string>();
  const nowMs = Date.now();
  for (const e of room?.emotes ?? []) {
    if (e.expiresAtMs > nowMs) latestEmoteBySender.set(e.senderId, e.emoji);
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom', 'left', 'right']}>
      {/* Fullscreen 3D Viewport (Retro Lounge Lobby or Hospital Ward & Restroom) */}
      <HideAndSeek3DScene
        environment={isHospital ? 'hospital' : 'lobby'}
        players={room?.players ?? []}
        localPlayerId={player.id}
        joystickVecRef={joystickVecRef}
        cameraYawRef={cameraYawRef}
        cameraPitchRef={cameraPitchRef}
        isSpectating={isSpectating}
        spectatorTargetId={hs.spectatorTargetId}
        isXrayActive={hs.isXrayActive}
        smokeBurstKey={hs.smokeBurstKey}
        xrayBurstKey={hs.xrayBurstKey}
        trailColorHex={resolveTrailColorHex(services.economy.getWallet().equippedTrailId)}
        onLocalPositionTick={hs.syncLocalMovement}
      />

      {/* Right-half touch drag area for smooth 3D camera look-around */}
      <View {...cameraLookPan.panHandlers} style={styles.lookTouchZone} />

      {/* X-ray Vision Cyan Scan Vignette */}
      {hs.isXrayActive ? (
        <View pointerEvents="none" style={styles.xrayVignette} />
      ) : null}

      {/* Danger / Spectating Crimson Edge Vignette */}
      {(hs.isUnderAttack || isSpectating) ? (
        <View pointerEvents="none" style={styles.dangerVignette} />
      ) : null}

      {/* Top HUD Bar */}
      <View
        pointerEvents="box-none"
        style={[
          styles.topBar,
          { paddingLeft: Math.max(12, insets.left + 8), paddingRight: Math.max(12, insets.right + 8) },
        ]}
      >
        {/* Top-Left: Lobby Title/Room Number OR Hider Remaining + Gameplay Introduction */}
        <View style={styles.topLeftCol}>
          {phase === 'lobby' ? (
            <>
              <Text style={styles.lobbyTitle}>Hide and Seek</Text>
              <View style={styles.roomNumPill}>
                <Text style={styles.roomNumTxt}>
                  Room Number: {room?.roomNumber ?? '---'}
                </Text>
              </View>
            </>
          ) : (
            <View style={styles.remainingPill}>
              <Ionicons name="search" size={13} color="#FFFFFF" />
              <Text style={styles.remainingTxt}>
                Hider Remaining: {hidersLeft}/{hidersTotal}
              </Text>
            </View>
          )}

          <Pressable
            onPress={() => {
              hideAndSeekAudio.playSfx('click');
              setOverviewVisible(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Open Gameplay Introduction"
            style={styles.introChip}
          >
            <Ionicons name="book" size={16} color="#FDE7C3" />
            <View>
              <Text style={styles.introChipTitle}>Gameplay Introduction</Text>
              {isHospital ? (
                <Text style={styles.introChipSub}>Hide till the last moment to win!</Text>
              ) : null}
            </View>
          </Pressable>
        </View>

        {/* Top-Center: Lobby Portrait Strip OR VS Match Strip + Digital Countdown */}
        <View pointerEvents="box-none" style={styles.topCenterCol}>
          {phase === 'lobby' ? (
            <View style={styles.lobbyPortraitStrip}>
              {(room?.players ?? []).slice(0, 6).map((p) => {
                const pCos = sanitizePublicCosmetics(p.equippedCosmetics);
                const pNameColor = pCos.equippedNameStyleId
                  ? resolveNameStyleColor(pCos.equippedNameStyleId)
                  : '#FFFFFF';
                return (
                  <View key={p.id} style={styles.portraitWrap}>
                    <AvatarBadge
                      avatarId={pCos.equippedAvatarStyleId ?? p.avatarId}
                      dpUri={p.dpUri}
                      frameId={pCos.equippedFrameId}
                      size={32}
                    />
                    {p.isOwner ? (
                      <View style={styles.hostBadge}>
                        <Text style={styles.hostBadgeTxt}>H</Text>
                      </View>
                    ) : null}
                    <Text
                      style={[styles.portraitName, { color: pNameColor }]}
                      numberOfLines={1}
                    >
                      {latestEmoteBySender.get(p.id) ?? p.displayName}
                    </Text>
                  </View>
                );
              })}
              <Pressable
                onPress={() => {
                  hideAndSeekAudio.playSfx('click');
                  setJoinCodeModalVisible(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Join room by code"
                style={styles.plusBtn}
              >
                <Ionicons name="add" size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          ) : (
            <View style={styles.vsCluster}>
              <View style={styles.vsRow}>
                <View style={styles.teamSide}>
                  {hidersList.slice(0, 4).map((p) => {
                    const em = latestEmoteBySender.get(p.id);
                    return (
                      <View
                        key={p.id}
                        style={[styles.vsAvatarBox, p.isEliminated && styles.vsAvatarElim]}
                      >
                        <AvatarBadge avatarId={p.avatarId} dpUri={p.dpUri} size={28} />
                        {em ? <Text style={styles.vsEmoteBadge}>{em}</Text> : null}
                      </View>
                    );
                  })}
                </View>
                <Text style={styles.vsText}>VS</Text>
                <View style={styles.teamSide}>
                  {seekersList.slice(0, 4).map((p) => {
                    const em = latestEmoteBySender.get(p.id);
                    return (
                      <View key={p.id} style={styles.vsAvatarBox}>
                        <AvatarBadge avatarId={p.avatarId} dpUri={p.dpUri} size={28} />
                        {em ? <Text style={styles.vsEmoteBadge}>{em}</Text> : null}
                        <View style={styles.heartRow}>
                          <Ionicons name="heart" size={8} color="#EC4899" />
                          <Ionicons name="heart" size={8} color="#EC4899" />
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>

              <Animated.View
                style={[
                  styles.clockBox,
                  isClockUrgent && { borderWidth: 1.5, borderColor: '#F43F5E', opacity: urgencyPulse },
                ]}
              >
                <Text style={[styles.clockNum, isClockUrgent && { color: '#FECDD3' }]}>
                  {formatMatchClock(hs.clockSecondsLeft)}
                </Text>
                <Text style={styles.clockLabel}>
                  {phase === 'hiding' ? 'Hiding Time' : 'Avoid Searching'}
                </Text>
              </Animated.View>

              {local?.isStunned && nowMs < local.stunnedUntilMs ? (
                <View style={styles.stunBanner}>
                  <Ionicons name="star" size={14} color="#451A03" />
                  <Text style={styles.stunTxt}>Stunned! Recovering...</Text>
                </View>
              ) : hs.isUnderAttack ? (
                <View style={styles.underAttackBanner}>
                  <Ionicons name="warning" size={14} color="#FFFFFF" />
                  <Text style={styles.underAttackTxt}>{"You're under attack, run!"}</Text>
                </View>
              ) : phase === 'hiding' ? (
                <LinearGradient
                  colors={['rgba(236,72,153,0)', 'rgba(15,23,42,0.72)', 'rgba(236,72,153,0)']}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.goHideBanner}
                >
                  <Text style={styles.goHideTxt}>Go hide!</Text>
                </LinearGradient>
              ) : null}
            </View>
          )}
        </View>

        {/* Top-Right: Speaker, Mic, Settings, Emotes & Kill Feed */}
        <View style={styles.topRightCol}>
          <View style={styles.iconRow}>
            <Pressable
              onPress={() => {
                hideAndSeekAudio.playSfx('click');
                hs.toggleSpeaker();
              }}
              accessibilityLabel="Toggle audio"
              style={styles.hudIconBtn}
            >
              <Ionicons
                name={hs.speakerMuted ? 'volume-mute' : 'volume-high'}
                size={18}
                color={hs.speakerMuted ? '#F87171' : '#FFFFFF'}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                hideAndSeekAudio.playSfx('click');
                hs.toggleMic();
              }}
              accessibilityLabel="Toggle microphone"
              style={styles.hudIconBtn}
            >
              <Ionicons
                name={hs.micMuted ? 'mic-off' : 'mic'}
                size={18}
                color={hs.micMuted ? '#F87171' : '#FFFFFF'}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                hideAndSeekAudio.playSfx('click');
                setEmoteBarOpen((v) => !v);
              }}
              accessibilityLabel="Toggle emotes"
              style={styles.hudIconBtn}
            >
              <Ionicons name="happy-outline" size={18} color="#FDE047" />
            </Pressable>
            <Pressable
              onPress={() => {
                hideAndSeekAudio.playSfx('click');
                setSettingsVisible(true);
              }}
              accessibilityLabel="Open Settings"
              style={styles.hudIconBtn}
            >
              <Ionicons name="settings" size={18} color="#FFFFFF" />
            </Pressable>
          </View>

          {emoteBarOpen ? (
            <View style={styles.emoteStrip}>
              {HIDE_AND_SEEK_EMOTES.map((em) => (
                <Pressable
                  key={em}
                  onPress={() => {
                    setEmoteBarOpen(false);
                    void hs.handleSendEmote(em);
                  }}
                  style={styles.emoteBtn}
                >
                  <Text style={styles.emoteTxt}>{em}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {isHospital && (room?.killFeed.length ?? 0) > 0 ? (
            <View style={styles.killFeed}>
              {room!.killFeed.slice(-3).map((k) => (
                <Text key={k.id} style={styles.killFeedLine} numberOfLines={1}>
                  <Text style={styles.killAttacker}>{k.attackerName}</Text> Eliminated{' '}
                  <Text style={styles.killVictim}>{k.victimName}</Text>
                </Text>
              ))}
            </View>
          ) : null}
        </View>
      </View>

      {/* Honest Error / Status Toast */}
      {(hs.errorMessage || hs.statusMessage) ? (
        <Pressable
          onPress={() => {
            hs.clearError();
            hs.clearStatus();
          }}
          style={[
            styles.toast,
            hs.errorMessage ? styles.toastErr : styles.toastInfo,
          ]}
        >
          <Text style={styles.toastTxt}>{hs.errorMessage ?? hs.statusMessage}</Text>
        </Pressable>
      ) : null}

      {/* Bottom Controls Row */}
      <View
        pointerEvents="box-none"
        style={[
          styles.bottomBar,
          {
            paddingBottom: Math.max(12, insets.bottom + 8),
            paddingLeft: Math.max(16, insets.left + 12),
            paddingRight: Math.max(16, insets.right + 12),
          },
        ]}
      >
        {/* Bottom-Left: Pink Ring Virtual Joystick */}
        {!isSpectating ? (
          <VirtualJoystick onChange={handleJoystickChange} />
        ) : (
          <View style={{ width: 86 }} />
        )}

        {/* Bottom-Center: Prop Rotation Arrows OR Spectator Switcher Bar */}
        {isSpectating ? (
          <View style={styles.spectatorBar}>
            <Pressable
              onPress={() => hs.cycleSpectator('prev')}
              accessibilityRole="button"
              accessibilityLabel="Previous player"
              style={styles.specArrow}
            >
              <Ionicons name="caret-back" size={24} color="#FFFFFF" />
            </Pressable>
            <View style={styles.specCenter}>
              <Ionicons name="eye" size={20} color="#F8FAFC" />
              <Text style={styles.specTxt} numberOfLines={1}>
                {room?.players.find((p) => p.id === hs.spectatorTargetId)?.displayName ??
                  'Spectating'}
              </Text>
            </View>
            <Pressable
              onPress={() => hs.cycleSpectator('next')}
              accessibilityRole="button"
              accessibilityLabel="Next player"
              style={styles.specArrow}
            >
              <Ionicons name="caret-forward" size={24} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : local?.propKind ? (
          <View style={styles.rotateBar}>
            <Pressable
              onPress={() => void hs.handleRotateProp(-HIDE_AND_SEEK_CONSTANTS.propRotationStepDeg)}
              accessibilityRole="button"
              accessibilityLabel="Rotate prop left"
              style={styles.rotateBtn}
            >
              <Ionicons name="refresh-outline" size={22} color="#FFFFFF" style={{ transform: [{ scaleX: -1 }] }} />
            </Pressable>
            <View style={styles.propTag}>
              <Text style={styles.propTagTxt}>
                {HIDE_AND_SEEK_PROP_LABELS[local.propKind]} · {local.propRotationDeg}°
              </Text>
            </View>
            <Pressable
              onPress={() => void hs.handleRotateProp(HIDE_AND_SEEK_CONSTANTS.propRotationStepDeg)}
              accessibilityRole="button"
              accessibilityLabel="Rotate prop right"
              style={styles.rotateBtn}
            >
              <Ionicons name="refresh-outline" size={22} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : (
          <View />
        )}

        {/* Bottom-Right: Lobby Controls OR Active Match Ability Buttons */}
        {phase === 'lobby' ? (
          <View style={styles.lobbyRightCol}>
            <Pressable
              onPress={() => void hs.togglePublic()}
              accessibilityRole="button"
              style={styles.publicPill}
            >
              <Text style={styles.publicTxt}>{hs.isPublic ? 'Public' : 'Private'}</Text>
            </Pressable>
            <Pressable
              disabled={hs.isBusy}
              onPress={() => void hs.handleStartMatch()}
              accessibilityRole="button"
              accessibilityLabel={hs.isMatching ? 'Matching' : 'Start Hide and Seek'}
              style={styles.startBtn}
            >
              <View style={styles.startPlayDot}>
                <Ionicons name="play" size={14} color="#FFFFFF" />
              </View>
              <Animated.Text style={[styles.startTxt, hs.isMatching && { opacity: urgencyPulse }]}>
                {hs.isMatching ? 'Matching...' : 'Start'}
              </Animated.Text>
            </Pressable>
          </View>
        ) : !isSpectating ? (
          <View style={styles.abilityCluster}>
            {/* X-ray Vision / Radar */}
            <Pressable
              onPress={() => void hs.handleXray()}
              accessibilityRole="button"
              accessibilityLabel="X-ray Vision"
              style={[styles.abilityBtn, hs.xraySecondsLeft > 0 && styles.abilityCooldown]}
            >
              {hs.xraySecondsLeft > 0 ? (
                <Text style={styles.cdTxt}>{hs.xraySecondsLeft}s</Text>
              ) : (
                <Ionicons name="eye" size={22} color="#EC4899" />
              )}
              <Text style={styles.abilityLabel}>X-ray Vision</Text>
            </Pressable>

            <View style={styles.abilityBottomRow}>
              {local?.role === 'seeker' ? (
                <Pressable
                  onPress={() => void hs.handleAttack()}
                  accessibilityRole="button"
                  accessibilityLabel="Attack Hider"
                  style={[styles.attackBtn, hs.attackSecondsLeft > 0 && styles.abilityCooldown]}
                >
                  {hs.attackSecondsLeft > 0 ? (
                    <Text style={styles.cdTxt}>{hs.attackSecondsLeft}s</Text>
                  ) : (
                    <Ionicons name="flash" size={26} color="#FFFFFF" />
                  )}
                  <Text style={styles.abilityLabel}>
                    Attack ({local.attackAttemptsLeft})
                  </Text>
                </Pressable>
              ) : (
                <>
                  <Pressable
                    onPress={() => void hs.handleCounter()}
                    accessibilityRole="button"
                    accessibilityLabel="Counter Seeker"
                    style={[styles.counterBtn, hs.counterSecondsLeft > 0 && styles.abilityCooldown]}
                  >
                    {hs.counterSecondsLeft > 0 ? (
                      <Text style={styles.cdTxt}>{hs.counterSecondsLeft}s</Text>
                    ) : (
                      <Ionicons name="shield-half" size={22} color="#FDE047" />
                    )}
                    <Text style={styles.abilityLabel}>Counter</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void hs.handleTransform()}
                    accessibilityRole="button"
                    accessibilityLabel="Transform into prop"
                    style={[styles.transformBtn, hs.transformSecondsLeft > 0 && styles.abilityCooldown]}
                  >
                    {hs.transformSecondsLeft > 0 ? (
                      <Text style={[styles.cdTxt, { color: '#1E293B' }]}>
                        {hs.transformSecondsLeft}s
                      </Text>
                    ) : (
                      <Ionicons name="sparkles" size={26} color="#EC4899" />
                    )}
                    <Text style={[styles.abilityLabel, { color: '#FFFFFF' }]}>Transform</Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        ) : (
          <View style={{ width: 90 }} />
        )}
      </View>

      {/* Game Over Winner Banner */}
      {phase === 'game_over' && room ? (
        <View style={styles.gameOverWrap}>
          <LinearGradient colors={['#DFC092', '#C9A472']} style={styles.gameOverCard}>
            <Text style={styles.gameOverTitle}>
              {room.winnerTeam === 'hiders' ? 'Hiders Win!' : 'Seekers Win!'}
            </Text>
            <Text style={styles.gameOverSub}>
              {hidersLeft}/{hidersTotal} Hiders survived.
            </Text>
            <View style={styles.gameOverBtns}>
              <Pressable onPress={() => void hs.handleReturnToLobby()} style={styles.goBtnWhite}>
                <Text style={styles.goBtnWhiteTxt}>Play Again</Text>
              </Pressable>
              <Pressable onPress={() => setExitModalVisible(true)} style={styles.goBtnPink}>
                <Text style={styles.goBtnPinkTxt}>Exit</Text>
              </Pressable>
            </View>
          </LinearGradient>
        </View>
      ) : null}

      {/* Join by Room Code / Number Modal */}
      <Modal visible={joinCodeModalVisible} transparent animationType="fade">
        <View style={styles.codeBackdrop}>
          <View style={styles.codeCard}>
            <Text style={styles.codeTitle}>Join Hide and Seek Room</Text>
            <TextInput
              value={joinCodeInput}
              onChangeText={setJoinCodeInput}
              placeholder="Enter Room Number or Code"
              placeholderTextColor="#94A3B8"
              autoCapitalize="characters"
              style={styles.codeInput}
            />
            <View style={styles.codeBtnRow}>
              <Pressable
                onPress={() => setJoinCodeModalVisible(false)}
                style={styles.codeCancel}
              >
                <Text style={styles.codeCancelTxt}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void hs.joinByCode(joinCodeInput).then((res) => {
                    if (res.ok) {
                      setJoinCodeModalVisible(false);
                      setJoinCodeInput('');
                    }
                  });
                }}
                style={styles.codeJoin}
              >
                <Text style={styles.codeJoinTxt}>Join</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Authentic Aged-Parchment Modals */}
      <GameOverviewModal
        visible={overviewVisible}
        onConfirm={() => {
          hideAndSeekAudio.playSfx('click');
          setOverviewVisible(false);
        }}
      />

      <RoleIntroModal
        visible={showRoleIntro}
        role={local?.role ?? 'hider'}
        onClose={() => {
          if (room) setRoleDismissedRound(room.roundNumber);
          void hs.dismissRoleIntro();
        }}
      />

      <HideAndSeekSettingsModal
        visible={settingsVisible}
        settings={hs.settings}
        onChange={hs.updateSettings}
        onReturn={() => {
          hideAndSeekAudio.playSfx('click');
          setSettingsVisible(false);
        }}
        onExit={() => {
          hideAndSeekAudio.playSfx('click');
          setSettingsVisible(false);
          setExitModalVisible(true);
        }}
      />

      <HideAndSeekExitModal
        visible={exitModalVisible}
        isMidGame={exitInfo.isMidGame}
        penaltyCoins={exitInfo.penaltyCoins}
        onConfirmExit={() => void confirmExitNow()}
        onCancel={() => {
          hideAndSeekAudio.playSfx('click');
          setExitModalVisible(false);
        }}
      />

      {/* Centered Exit Loading Spinner matching 02:01 */}
      {isExiting ? (
        <View style={styles.exitSpinner}>
          <ActivityIndicator size="large" color="#FFFFFF" />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1B1715' },
  lookTouchZone: {
    position: 'absolute',
    top: 64,
    bottom: 84,
    right: 0,
    width: '58%',
  },
  xrayVignette: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 10,
    borderColor: 'rgba(56,189,248,0.42)',
    backgroundColor: 'rgba(14,116,144,0.12)',
  },
  dangerVignette: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 14,
    borderColor: 'rgba(225,29,72,0.42)',
  },
  topBar: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  topLeftCol: { gap: 4, maxWidth: 200 },
  lobbyTitle: {
    color: '#EC4899',
    fontSize: 16,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowRadius: 4,
  },
  roomNumPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#EC4899',
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 999,
  },
  roomNumTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  remainingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(236,72,153,0.9)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  remainingTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' },
  introChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.58)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  introChipTitle: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  introChipSub: { color: '#E2E8F0', fontSize: 9, fontWeight: '600' },
  topCenterCol: { flex: 1, alignItems: 'center' },
  lobbyPortraitStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  portraitWrap: { alignItems: 'center', width: 40 },
  hostBadge: {
    position: 'absolute',
    top: -2,
    right: 2,
    backgroundColor: '#38BDF8',
    borderRadius: 6,
    paddingHorizontal: 3,
  },
  hostBadgeTxt: { color: '#082F49', fontSize: 8, fontWeight: '900' },
  portraitName: { color: '#FFFFFF', fontSize: 9, fontWeight: '700', marginTop: 1 },
  plusBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsCluster: { alignItems: 'center', gap: 3 },
  vsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  teamSide: { flexDirection: 'row', gap: 4 },
  vsAvatarBox: {
    alignItems: 'center',
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#EC4899',
    padding: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
  },
  vsAvatarElim: { opacity: 0.35, borderColor: '#64748B' },
  vsEmoteBadge: {
    position: 'absolute',
    top: -8,
    right: -6,
    fontSize: 13,
  },
  heartRow: { flexDirection: 'row', gap: 1, marginTop: 1 },
  vsText: { color: '#F43F5E', fontSize: 16, fontWeight: '900', fontStyle: 'italic' },
  clockBox: { alignItems: 'center' },
  clockNum: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowRadius: 4,
  },
  clockLabel: { color: '#E2E8F0', fontSize: 10, fontWeight: '700' },
  goHideBanner: {
    paddingHorizontal: 42,
    paddingVertical: 4,
    marginTop: 4,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(236,72,153,0.75)',
  },
  goHideTxt: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
  underAttackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EC4899',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 4,
  },
  underAttackTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' },
  stunBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FDE047',
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: 4,
  },
  stunTxt: { color: '#451A03', fontSize: 11.5, fontWeight: '900' },
  topRightCol: { alignItems: 'flex-end', gap: 5 },
  iconRow: { flexDirection: 'row', gap: 6 },
  hudIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15,23,42,0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoteStrip: {
    flexDirection: 'row',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.84)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  emoteBtn: { paddingHorizontal: 5, paddingVertical: 2 },
  emoteTxt: { fontSize: 18 },
  killFeed: {
    alignItems: 'flex-end',
    backgroundColor: 'rgba(15,23,42,0.52)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 210,
  },
  killFeedLine: { color: '#E2E8F0', fontSize: 10, fontWeight: '700' },
  killAttacker: { color: '#FB7185', fontWeight: '900' },
  killVictim: { color: '#38BDF8', fontWeight: '900' },
  toast: {
    position: 'absolute',
    top: 88,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    maxWidth: '75%',
  },
  toastErr: { backgroundColor: 'rgba(185,28,28,0.92)' },
  toastInfo: { backgroundColor: 'rgba(15,23,42,0.86)', borderWidth: 1, borderColor: '#38BDF8' },
  toastTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800', textAlign: 'center' },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  lobbyRightCol: { alignItems: 'flex-end', gap: 8 },
  publicPill: {
    backgroundColor: '#C88A4B',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  publicTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  startBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#F472B6',
  },
  startPlayDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
  },
  startTxt: { color: '#1F2937', fontSize: 15, fontWeight: '900' },
  abilityCluster: { alignItems: 'flex-end', gap: 8 },
  abilityBottomRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  abilityBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#2A2E37',
    borderWidth: 2,
    borderColor: 'rgba(253,224,71,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  transformBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    borderColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attackBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E11D48',
    borderWidth: 3,
    borderColor: '#FDA4AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  abilityCooldown: { opacity: 0.65 },
  cdTxt: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  abilityLabel: {
    position: 'absolute',
    bottom: -14,
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowRadius: 2,
    width: 82,
    textAlign: 'center',
  },
  rotateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(15,23,42,0.58)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(236,72,153,0.6)',
  },
  rotateBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(236,72,153,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  propTag: { paddingHorizontal: 6 },
  propTagTxt: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  spectatorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(15,23,42,0.72)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  specArrow: { paddingHorizontal: 8, paddingVertical: 2 },
  specCenter: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: 150 },
  specTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  gameOverWrap: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(10,10,12,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameOverCard: {
    width: 320,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#8B683E',
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  gameOverTitle: { color: '#5C4327', fontSize: 24, fontWeight: '900' },
  gameOverSub: { color: '#6E5030', fontSize: 13.5, fontWeight: '700' },
  gameOverBtns: { flexDirection: 'row', gap: 12, width: '100%', marginTop: 6 },
  goBtnWhite: {
    flex: 1,
    height: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goBtnWhiteTxt: { color: '#1F2937', fontSize: 14, fontWeight: '900' },
  goBtnPink: {
    flex: 1,
    height: 42,
    backgroundColor: '#EC4899',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goBtnPinkTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  codeBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeCard: {
    width: 320,
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: '#EC4899',
  },
  codeTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', textAlign: 'center' },
  codeInput: {
    backgroundColor: '#0F172A',
    color: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  codeBtnRow: { flexDirection: 'row', gap: 10 },
  codeCancel: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeCancelTxt: { color: '#E2E8F0', fontWeight: '800' },
  codeJoin: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeJoinTxt: { color: '#FFFFFF', fontWeight: '900' },
  exitSpinner: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.52)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
