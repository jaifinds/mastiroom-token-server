import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  ImageBackground,
  Modal,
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
import { BannerAdSlot } from '@/components/ui';
import { TrickstersAvatarBust } from '@/components/tricksters/TrickstersAvatarBust';
import { TrickstersCardView } from '@/components/tricksters/TrickstersCardView';
import { TrickstersDynamiteCard } from '@/components/tricksters/TrickstersDynamiteCard';
import { TrickstersLeaveModal } from '@/components/tricksters/TrickstersLeaveModal';
import { TrickstersRulesModal } from '@/components/tricksters/TrickstersRulesModal';
import { TrickstersSettingsDrawer } from '@/components/tricksters/TrickstersSettingsDrawer';
import { TrickstersShopDrawer } from '@/components/tricksters/TrickstersShopDrawer';
import { TrickstersTableReactions } from '@/components/tricksters/TrickstersTableReactions';
import { TRICKSTERS_CONSTANTS, TRICKSTERS_HATS } from '@/domain/trickstersCafe';
import { useTrickstersCafe } from '@/hooks/useTrickstersCafe';
import { services } from '@/services/ServiceContainer';
import type { PlayerProfile } from '@/types';
import type { TrickstersPlayerSeat } from '@/types/tricksters';

import LOUNGE_BG from '../../assets/images/tricksters_lounge_bg.jpg';
import TABLE_TOP_BG from '../../assets/images/tricksters_table_top_bg.jpg';
import TABLE_POV_BG from '../../assets/images/tricksters_table_pov_bg.jpg';

interface TrickstersCafeScreenProps {
  player: PlayerProfile;
  coinBalance: number;
  equippedAvatarId: string;
  onExitToHome: () => void;
  onOpenEarnCoins: () => void;
}

const SEAT_FAN_ANGLES = [-12, -6, 0, 6, 12] as const;

function titleCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/**
 * Full-atmosphere Tricksters Cafe replicating the screen recording's:
 * - Moody dark teal-slate café lounge (#183244 -> #0F212E) + warm oak round table (#B47451 -> #855138)
 * - Cyan-neon `Party` & Amber-gold `Start matching` pills + `Mode: Free ⇄` switcher
 * - Top-down overhead 4-seat circular table matchmaking view (`f_07`)
 * - First-person POV round table (`f_11`-`f_27`) with rotating amber turn arrow,
 *   3D flipping fanned Sun/Moon/Star/Magician cards, `Check` stack button,
 *   circular `Play` & `Question` buttons, Theme card plaque + toast feed,
 *   3-light green->red dynamite cut & shockwave shake, elevated Spectator camera,
 *   Settings drawer (`Match again` + `Leave`), and `"Are you sure to leave?"` modal.
 *
 * 100% original copyright-safe Jokoo artwork (zero animalIP / zero WePlay logos),
 * zero fake/bot players, and preview AdMob test IDs intact.
 */
export function TrickstersCafeScreen({
  player,
  coinBalance,
  equippedAvatarId,
  onExitToHome,
  onOpenEarnCoins,
}: TrickstersCafeScreenProps) {
  const tc = useTrickstersCafe(player, equippedAvatarId);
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

  const shakeAnim = useRef(new Animated.Value(0)).current;
  const flashAnim = useRef(new Animated.Value(0)).current;
  const arrowAngleAnim = useRef(new Animated.Value(0)).current;
  const spectatorZoomAnim = useRef(new Animated.Value(1)).current;
  const lastExplodedStampRef = useRef<number | null>(null);
  const adConfig = services.ads.getAdUnitConfig();

  const mySeat = tc.room?.players.find((p) => p.id === player.id) ?? null;
  const isSpectating = Boolean(
    tc.room && tc.room.phase !== 'MATCHMAKING' && (mySeat?.isEliminated || mySeat?.isSpectating),
  );
  const isMyTurn = Boolean(tc.room && tc.room.activeTurnPlayerId === player.id);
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

  useEffect(() => {
    const deadline = tc.room?.turnDeadlineMs;
    if (!deadline) {
      setSecondsLeft(TRICKSTERS_CONSTANTS.turnDurationSeconds);
      return;
    }
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [tc.room?.turnDeadlineMs]);

  // Smoothly rotate amber turn pointer arrow toward the active seat
  useEffect(() => {
    if (!tc.room || !tc.room.activeTurnPlayerId) return;
    const seat = tc.room.players.find((p) => p.id === tc.room!.activeTurnPlayerId);
    const targetDeg = seat ? seat.seatIndex * 90 - 90 : 0;
    Animated.spring(arrowAngleAnim, {
      toValue: targetDeg,
      friction: 7,
      tension: 80,
      useNativeDriver: true,
    }).start();
  }, [arrowAngleAnim, tc.room]);

  // Smooth elevated zoom transition when entering Spectator mode
  useEffect(() => {
    Animated.spring(spectatorZoomAnim, {
      toValue: isSpectating ? 0.94 : 1,
      friction: 8,
      useNativeDriver: true,
    }).start();
  }, [isSpectating, spectatorZoomAnim]);

  // Trigger explosion screen shake & red flash once per lethal fuse cut
  useEffect(() => {
    const exploded = tc.room?.fuseState?.exploded;
    const stamp = tc.room?.updatedAt ?? null;
    if (!exploded || !stamp || lastExplodedStampRef.current === stamp) return;
    lastExplodedStampRef.current = stamp;
    Animated.parallel([
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: 13, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -13, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 9, duration: 48, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -9, duration: 48, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 48, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(flashAnim, { toValue: 0.68, duration: 85, useNativeDriver: true }),
        Animated.timing(flashAnim, { toValue: 0, duration: 450, useNativeDriver: true }),
      ]),
    ]).start();
  }, [flashAnim, shakeAnim, tc.room?.fuseState?.exploded, tc.room?.updatedAt]);

  // Android hardware Back -> "Are you sure to leave?" while seated
  useEffect(() => {
    if (!tc.room) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setLeaveConfirmVisible(true);
      return true;
    });
    return () => sub.remove();
  }, [tc.room]);

  const handleLeaveAction = () => {
    if (tc.room) {
      setLeaveConfirmVisible(true);
    } else {
      onExitToHome();
    }
  };

  const confirmLeaveNow = () => {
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

  const renderOverheadSeat = (seat: TrickstersPlayerSeat | undefined, slotLabel: string) => {
    if (!seat) {
      return (
        <View style={styles.emptySeatBubble}>
          <Ionicons name="person-add-outline" size={16} color="#FDE68A" />
          <Text style={styles.emptySeatTxt}>{slotLabel}</Text>
        </View>
      );
    }
    return (
      <TrickstersAvatarBust
        name={seat.displayName}
        hatId={seat.hatId}
        size="sm"
        isOwner={seat.isOwner}
        fusesRemaining={Math.max(0, 3 - seat.fusesCut)}
      />
    );
  };

  const activeBg = !tc.room
    ? LOUNGE_BG
    : tc.room.phase === 'MATCHMAKING'
      ? TABLE_TOP_BG
      : TABLE_POV_BG;

  const arrowRotate = arrowAngleAnim.interpolate({
    inputRange: [-180, 360],
    outputRange: ['-180deg', '360deg'],
  });

  const renderBody = () => {
    // 1. OVERHEAD 4-PLAYER MATCHMAKING TABLE (matching f_07)
    if (tc.room && tc.room.phase === 'MATCHMAKING') {
      const r = tc.room;
      return (
        <View style={styles.matchmakingWrap}>
          <View style={styles.matchHeaderBadge}>
            <Text style={styles.matchHeaderTitle}>
              {r.mode === 'gold' ? 'Gold Mode' : 'Free Mode (Standard)'} Matching
            </Text>
            <Text style={styles.matchHeaderSub}>
              Table {r.roomCode} • {r.players.length}/4 Players
            </Text>
          </View>

          {/* 4 Seats Positioned N / W / E / S Around the Overhead Round Table */}
          <View style={styles.overheadTableStage}>
            <View style={styles.overheadNorth}>
              {renderOverheadSeat(r.players[0], 'Seat 1')}
            </View>
            <View style={styles.overheadMiddleRow}>
              <View style={styles.overheadSide}>
                {renderOverheadSeat(r.players[1], 'Seat 2')}
              </View>
              <View style={styles.overheadCenterPill}>
                <Text style={styles.modeTagText}>
                  Mode: {r.mode === 'gold' ? 'Gold' : 'Free'}
                </Text>
                <View style={styles.matchingGlowPill}>
                  <Text style={styles.matchingGlowText}>
                    {r.players.length < 4 ? 'Matching...' : 'Starting!'}
                  </Text>
                </View>
              </View>
              <View style={styles.overheadSide}>
                {renderOverheadSeat(r.players[2], 'Seat 3')}
              </View>
            </View>
            <View style={styles.overheadSouth}>
              {renderOverheadSeat(r.players[3], 'Seat 4')}
            </View>
          </View>

          <View style={styles.matchBottomPanel}>
            <View style={styles.strangerRow}>
              <Text style={styles.strangerLabel}>Do not match with strangers</Text>
              <Switch
                value={tc.noStrangers}
                onValueChange={tc.setNoStrangers}
                trackColor={{ false: '#334155', true: '#22D3EE' }}
                thumbColor="#FFFFFF"
              />
            </View>

            <View style={styles.matchBtnRow}>
              <Pressable onPress={handleLeaveAction} style={styles.leavePillSmall}>
                <Ionicons name="exit-outline" size={16} color="#F8FAFC" />
                <Text style={styles.leavePillTxt}>Leave</Text>
              </Pressable>
              {r.ownerPlayerId === player.id && r.players.length >= TRICKSTERS_CONSTANTS.minPlayersToStart ? (
                <Pressable onPress={() => void tc.startTableNow()} style={styles.goldGlowOuter}>
                  <LinearGradient colors={['#FFD54F', '#F59E0B', '#D97706']} style={styles.goldGlowInner}>
                    <Text style={styles.goldGlowText}>Start Table</Text>
                  </LinearGradient>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.fairPlayNote}>
              <Ionicons name="information-circle-outline" size={13} color="#CBD5E1" />
              <Text style={styles.fairPlayTxt}>
                Teaming is not allowed with more than 3 players
              </Text>
            </View>
          </View>
        </View>
      );
    }

    // 2. ACTIVE FIRST-PERSON POV TABLE & SPECTATOR VIEW (matching f_11 - f_27)
    if (tc.room) {
      const r = tc.room;
      const otherPlayers = r.players.filter((p) => p.id !== player.id);

      return (
        <Animated.View
          style={[
            styles.povWrap,
            {
              transform: [{ translateX: shakeAnim }, { scale: spectatorZoomAnim }],
            },
          ]}
        >
          {/* Top-Left Theme Card Plaque + Action Feed Toast (matching f_12, f_16, f_19) */}
          <View style={styles.povTopCluster}>
            {r.themeCard ? (
              <View style={styles.themeRow}>
                <View style={styles.themeMiniWrap}>
                  <TrickstersCardView kind={r.themeCard} size="xs" />
                  <View style={styles.themeTag}>
                    <Text style={styles.themeTagTxt}>Theme card</Text>
                  </View>
                </View>
                <View style={styles.themeSpeech}>
                  <Text style={styles.themeSpeechTxt}>
                    Theme card for this round: {titleCase(r.themeCard)}
                  </Text>
                </View>
              </View>
            ) : null}

            {actionFeedText ? (
              <View
                style={[
                  styles.feedToast,
                  (r.phase === 'REVEAL' || r.phase === 'PENALTY_FUSE') && styles.feedToastPenalty,
                ]}
              >
                <Ionicons
                  name={r.phase === 'REVEAL' || r.phase === 'PENALTY_FUSE' ? 'warning' : 'albums-outline'}
                  size={13}
                  color={r.phase === 'REVEAL' || r.phase === 'PENALTY_FUSE' ? '#FEF08A' : '#FDE68A'}
                />
                <Text style={styles.feedToastTxt} numberOfLines={1}>
                  {actionFeedText}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Countdown Timer Pill (top center) */}
          {r.phase === 'TURN_ACTIVE' ? (
            <View style={styles.timerRow}>
              <View style={styles.timerPill}>
                <Ionicons name="time-outline" size={14} color="#FFFFFF" />
                <Text style={styles.timerText}>{secondsLeft}s</Text>
              </View>
              {isSpectating ? (
                <View style={styles.spectatorChip}>
                  <Ionicons name="eye" size={13} color="#BAE6FD" />
                  <Text style={styles.spectatorChipTxt}>
                    Spectating • {r.players.filter((p) => !p.isEliminated).length}/{r.players.length} Alive
                  </Text>
                </View>
              ) : (
                <Text style={styles.turnStatusTxt}>
                  {isMyTurn ? 'Your turn!' : `${r.players.find((p) => p.id === r.activeTurnPlayerId)?.displayName ?? 'Player'}'s turn`}
                </Text>
              )}
            </View>
          ) : null}

          {tc.errorMessage ? (
            <Pressable onPress={tc.clearError} style={styles.errorPill}>
              <Text style={styles.errorText}>{tc.errorMessage}</Text>
            </Pressable>
          ) : null}

          {tc.lastSfxLabel && tc.prefs.sfxVolume > 0 ? (
            <View style={styles.sfxPill}>
              <Ionicons name="volume-high-outline" size={12} color="#FDE68A" />
              <Text style={styles.sfxText}>{tc.lastSfxLabel}</Text>
            </View>
          ) : null}

          {/* Seated Opponent Busts Around Back of Oak Table */}
          <View style={styles.opponentsRow}>
            {otherPlayers.length > 0 ? (
              otherPlayers.map((opp) => (
                <TrickstersAvatarBust
                  key={opp.id}
                  name={opp.displayName}
                  hatId={opp.hatId}
                  size="sm"
                  isActiveTurn={r.phase === 'TURN_ACTIVE' && r.activeTurnPlayerId === opp.id}
                  isEliminated={opp.isEliminated}
                  isOwner={opp.isOwner}
                  fusesRemaining={Math.max(0, 3 - opp.fusesCut)}
                  handCount={opp.handCount}
                />
              ))
            ) : (
              <Text style={styles.soloHint}>Table {r.roomCode} — waiting for opponents</Text>
            )}
          </View>

          {/* Center Table Surface: Rotating Pointer Arrow / Played Pile / Reveal / Dynamite / Champion */}
          <ScrollView
            style={styles.centerStageScroll}
            contentContainerStyle={styles.centerStageCard}
            showsVerticalScrollIndicator={false}
          >
            {r.phase === 'REVEAL' && r.revealResult ? (
              <>
                <Text style={styles.centerHeading}>
                  {r.revealResult.questionSucceeded
                    ? 'The lie was revealed!'
                    : 'Question failed — Honest play!'}
                </Text>
                <View style={styles.revealRow}>
                  {r.revealResult.revealedCards.map((c) => (
                    <TrickstersCardView
                      key={c.id}
                      kind={c.kind}
                      size="sm"
                      revealStatus={c.matchesTheme ? 'match' : 'bluff'}
                    />
                  ))}
                </View>
                <Text style={styles.centerSub}>
                  {r.revealResult.penalizedPlayerName} accepts the 3-fuse penalty.
                </Text>
                <Pressable onPress={() => void tc.proceedToFusePenalty()} style={styles.goldGlowOuter}>
                  <LinearGradient colors={['#FFD54F', '#F59E0B', '#D97706']} style={styles.goldGlowInner}>
                    <Text style={styles.goldGlowText}>Proceed to Fuse Penalty</Text>
                  </LinearGradient>
                </Pressable>
              </>
            ) : r.phase === 'PENALTY_FUSE' && r.fuseState ? (
              <TrickstersDynamiteCard
                targetName={r.fuseState.targetPlayerName}
                isTarget={r.fuseState.targetPlayerId === player.id}
                fusesCut={
                  r.players.find((p) => p.id === r.fuseState!.targetPlayerId)?.fusesCut ?? 0
                }
                cutWireIndices={
                  r.cutWiresByPlayerId?.[r.fuseState.targetPlayerId] ??
                  r.fuseState.cutWireIndices
                }
                exploded={r.fuseState.exploded}
                isBusy={tc.isBusy}
                onCutWire={(idx) => void tc.cutFuseWire(idx)}
              />
            ) : r.phase === 'ROUND_END' ? (
              <>
                <Text style={styles.centerHeading}>
                  {r.fuseState?.exploded
                    ? `BOOM! ${r.fuseState.targetPlayerName} Eliminated`
                    : 'Safe Wire! Fuse Disarmed'}
                </Text>
                <Text style={styles.centerSub}>
                  Ready to re-deal Round {r.roundNumber + 1} (20 cards).
                </Text>
                <Pressable onPress={() => void tc.dealNextRound()} style={styles.goldGlowOuter}>
                  <LinearGradient colors={['#FFD54F', '#F59E0B', '#D97706']} style={styles.goldGlowInner}>
                    <Text style={styles.goldGlowText}>Next Round</Text>
                  </LinearGradient>
                </Pressable>
              </>
            ) : r.phase === 'GAME_OVER' ? (
              <>
                <View style={styles.championCrown}>
                  <Ionicons name="trophy" size={32} color="#451A03" />
                </View>
                <Text style={styles.centerHeading}>
                  Champion: {r.players.find((p) => p.id === r.winnerPlayerId)?.displayName ?? 'Winner'}
                </Text>
                <Text style={styles.centerSub}>Last surviving player at the table!</Text>
                <View style={styles.endActionsRow}>
                  <Pressable onPress={() => void tc.matchAgain()} style={styles.cyanActionPill}>
                    <Ionicons name="refresh" size={16} color="#082F49" />
                    <Text style={styles.cyanActionTxt}>Match again</Text>
                  </Pressable>
                  <Pressable onPress={handleLeaveAction} style={styles.goldGlowOuter}>
                    <LinearGradient colors={['#FFD54F', '#F59E0B', '#D97706']} style={styles.goldGlowInner}>
                      <Text style={styles.goldGlowText}>Leave</Text>
                    </LinearGradient>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                {/* Animated Amber Directional Pointer Arrow on Table */}
                <Animated.View style={{ transform: [{ rotate: arrowRotate }] }}>
                  <Ionicons name="navigate" size={26} color="#FDE047" />
                </Animated.View>

                {r.lastPlay ? (
                  <View style={styles.revealRow}>
                    {r.lastPlay.cardIds.map((id, idx) => (
                      <TrickstersCardView
                        key={id}
                        faceDown
                        size="sm"
                        tiltDeg={(idx - 1) * 7}
                      />
                    ))}
                  </View>
                ) : (
                  <TrickstersCardView faceDown size="sm" />
                )}

                {tipBannerText ? (
                  <View style={styles.tipStrip}>
                    <Text style={styles.tipStripTxt}>{tipBannerText}</Text>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>

          {/* Compact Table Reaction Strip (f_12) */}
          <TrickstersTableReactions
            onSendReaction={(label) => {
              void tc.sendBulletComment(label);
            }}
          />

          {/* Local Fanned Hand + Bottom-Right Check / Play / Question Controls */}
          {r.phase === 'TURN_ACTIVE' && !isSpectating ? (
            <View style={styles.handArea}>
              <View style={styles.handFan}>
                {tc.myHand.map((card, idx) => {
                  const angle = SEAT_FAN_ANGLES[idx] ?? 0;
                  return (
                    <View key={card.id} style={idx > 0 ? { marginLeft: -12 } : undefined}>
                      <TrickstersCardView
                        kind={card.kind}
                        faceDown={!tc.isCheckingHand}
                        selected={tc.selectedCardIds.includes(card.id)}
                        size="md"
                        tiltDeg={angle}
                        onPress={() => {
                          if (!tc.isCheckingHand) {
                            tc.setIsCheckingHand(true);
                            return;
                          }
                          tc.toggleCardSelection(card.id);
                        }}
                      />
                    </View>
                  );
                })}
              </View>

              <View style={styles.bottomControlsRow}>
                {/* Bottom-Left Chat Bubble Icon */}
                <Pressable
                  onPress={() => setChatOpen((v) => !v)}
                  style={styles.chatBubbleBtn}
                  accessibilityLabel="Toggle table chat"
                >
                  <Ionicons name="chatbox-ellipses-outline" size={20} color="#F8FAFC" />
                </Pressable>

                {!tc.isCheckingHand ? (
                  <Pressable
                    onPress={() => tc.setIsCheckingHand(true)}
                    style={styles.checkStackBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Check your cards"
                  >
                    <Ionicons name="eye" size={18} color="#451A03" />
                    <Text style={styles.checkStackTxt}>Check</Text>
                  </Pressable>
                ) : (
                  <View style={styles.roundActionPair}>
                    <Pressable
                      onPress={() => tc.setIsCheckingHand(false)}
                      style={styles.circleControlSmall}
                      accessibilityLabel="Hide cards"
                    >
                      <Ionicons name="eye-off" size={18} color="#E2E8F0" />
                    </Pressable>
                    <Pressable
                      disabled={!isMyTurn || tc.selectedCardIds.length === 0 || tc.isBusy}
                      onPress={() => void tc.playSelectedCards()}
                      style={[
                        styles.circlePlayBtn,
                        (!isMyTurn || tc.selectedCardIds.length === 0) && { opacity: 0.45 },
                      ]}
                      accessibilityLabel="Play selected cards"
                    >
                      <Ionicons name="layers" size={19} color="#FFFFFF" />
                      <Text style={styles.circleBtnTxt}>
                        Play {tc.selectedCardIds.length > 0 ? `(${tc.selectedCardIds.length})` : ''}
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={!canQuestion || tc.isBusy}
                      onPress={() => void tc.questionPreviousPlayer()}
                      style={[styles.circleQuestionBtn, !canQuestion && { opacity: 0.42 }]}
                      accessibilityLabel="Question previous player"
                    >
                      <Text style={styles.bigQMark}>?</Text>
                      <Text style={styles.circleBtnTxt}>Question</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </View>
          ) : (
            <View style={styles.bottomControlsRow}>
              <Pressable onPress={() => setChatOpen((v) => !v)} style={styles.chatBubbleBtn}>
                <Ionicons name="chatbox-ellipses-outline" size={20} color="#F8FAFC" />
              </Pressable>
            </View>
          )}

          {/* Collapsible Bullet Comment Strip */}
          {chatOpen && !tc.prefs.blockBulletComments ? (
            <View style={styles.bulletOverlay}>
              {(r.bulletComments ?? []).slice(-3).map((b) => (
                <Text key={b.id} style={styles.bulletLine} numberOfLines={1}>
                  <Text style={{ color: '#FDE68A', fontWeight: '800' }}>{b.senderName}: </Text>
                  {b.text}
                </Text>
              ))}
              <View style={styles.bulletInputRow}>
                <TextInput
                  value={bulletInput}
                  onChangeText={setBulletInput}
                  placeholder="Send bullet comment..."
                  placeholderTextColor="rgba(255,255,255,0.45)"
                  maxLength={80}
                  style={styles.bulletInput}
                />
                <Pressable
                  onPress={() => {
                    if (!bulletInput.trim()) return;
                    void tc.sendBulletComment(bulletInput);
                    setBulletInput('');
                  }}
                  style={styles.bulletSend}
                >
                  <Ionicons name="send" size={15} color="#451A03" />
                </Pressable>
              </View>
            </View>
          ) : null}
        </Animated.View>
      );
    }

    // 3. MODE SELECT VIEW (matching Screenshot 6)
    if (subView === 'mode_select') {
      return (
        <ScrollView contentContainerStyle={styles.loungeScroll}>
          <Pressable onPress={() => setSubView('lounge')} style={styles.backChip}>
            <Ionicons name="arrow-back" size={16} color="#FDE68A" />
            <Text style={styles.backChipText}>Back</Text>
          </Pressable>
          <Text style={styles.loungeHeading}>Choose Table Mode</Text>

          <Pressable
            onPress={() => {
              tc.setMode('standard');
              setSubView('lounge');
            }}
            style={[
              styles.modeCard,
              tc.mode === 'standard' && styles.modeCardSelectedCyan,
            ]}
          >
            <View style={styles.modeCardIcon}>
              <Ionicons name="cafe" size={26} color="#FDE047" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeCardTitle}>Standard Mode</Text>
              <Text style={styles.modeCardSub}>Free entry • Casual 4-player bluff table</Text>
            </View>
            <Pressable onPress={() => setRulesVisible(true)} hitSlop={8}>
              <Ionicons name="help-circle-outline" size={22} color="#FDE68A" />
            </Pressable>
          </Pressable>

          <Pressable
            onPress={() => {
              tc.setMode('gold');
              setSubView('lounge');
            }}
            style={[
              styles.modeCard,
              tc.mode === 'gold' && styles.modeCardSelectedAmber,
            ]}
          >
            <View style={[styles.modeCardIcon, { backgroundColor: 'rgba(245,158,11,0.28)' }]}>
              <Ionicons name="trophy" size={26} color="#FDE047" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modeCardTitle}>Gold Mode</Text>
              <Text style={styles.modeCardSub}>
                Entry Requirements: {TRICKSTERS_CONSTANTS.goldEntryFee} Coins • Base points: {TRICKSTERS_CONSTANTS.goldBasePoints}
              </Text>
            </View>
            <Pressable onPress={() => setRulesVisible(true)} hitSlop={8}>
              <Ionicons name="help-circle-outline" size={22} color="#FDE68A" />
            </Pressable>
          </Pressable>
        </ScrollView>
      );
    }

    // 4. PRE-MATCH LOUNGE (matching f_03 & f_29: JOKOO CAFE neon, character behind oak table, cyan Party + amber Start matching)
    return (
      <View style={styles.loungeFlex}>
        {tc.errorMessage ? (
          <Pressable onPress={tc.clearError} style={styles.errorPill}>
            <Text style={styles.errorText}>{tc.errorMessage}</Text>
          </Pressable>
        ) : null}

        <View style={styles.loungeHeroSeat}>
          <TrickstersAvatarBust
            name={player.displayName}
            hatId={tc.prefs.hatId}
            size="lg"
            showStats={false}
          />
          <View style={styles.loungeNameBadge}>
            <Text style={styles.loungePlayerName}>{player.displayName}</Text>
            <Text style={styles.loungeHatTxt}>{equippedHat.label}</Text>
          </View>
        </View>

        <View style={styles.loungeControlsBottom}>
          <Pressable onPress={() => setSubView('mode_select')} style={styles.modeSwitchPill}>
            <Text style={styles.modeSwitchText}>
              Mode: {tc.mode === 'gold' ? 'Gold' : 'Free'}
            </Text>
            <Ionicons name="swap-horizontal" size={16} color="#FDE68A" />
          </Pressable>

          <View style={styles.loungeBtnRow}>
            <Pressable onPress={() => setPartyModalVisible(true)} style={styles.neonPartyBtn}>
              <Text style={styles.neonPartyTxt}>Party</Text>
            </Pressable>

            <Pressable
              disabled={tc.isBusy}
              onPress={() => void tc.startMatching()}
              style={[styles.neonMatchBtn, { opacity: tc.isBusy ? 0.65 : 1 }]}
            >
              <Text style={styles.neonMatchTxt}>
                {tc.isBusy ? 'Matching...' : 'Start matching'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  return (
    <ImageBackground source={activeBg} style={styles.root} resizeMode="cover">
      {/* Subtle atmospheric vignette for crisp text readability */}
      <LinearGradient
        colors={['rgba(10,20,28,0.48)', 'rgba(10,20,28,0.16)', 'rgba(10,16,22,0.72)']}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        {/* Top HUD Bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={tc.room ? () => setSettingsVisible(true) : onExitToHome}
            accessibilityRole="button"
            accessibilityLabel={tc.room ? 'Open menu' : 'Back to Home'}
            style={styles.hudCircle}
          >
            <Ionicons name={tc.room ? 'menu' : 'chevron-back'} size={20} color="#F8FAFC" />
          </Pressable>

          <Pressable onPress={onOpenEarnCoins} style={styles.walletPill}>
            <Ionicons name="star" size={13} color="#FDE047" />
            <Text style={styles.walletText}>{coinBalance.toLocaleString()} Coins</Text>
            <View style={styles.walletPlus}>
              <Ionicons name="add" size={13} color="#451A03" />
            </View>
          </Pressable>

          <View style={styles.topRight}>
            {tc.room ? (
              <View style={styles.fuseBadge}>
                <Ionicons name="flame" size={12} color="#4ADE80" />
                <Text style={styles.fuseBadgeText}>{myFusesRemaining}/3</Text>
              </View>
            ) : (
              <Pressable onPress={() => setShopVisible(true)} style={styles.hudCircle} accessibilityLabel="Shop / Style">
                <Ionicons name="storefront-outline" size={18} color="#FDE68A" />
              </Pressable>
            )}
            <Pressable onPress={() => setRulesVisible(true)} style={styles.hudCircle} accessibilityLabel="Rules">
              <Ionicons name="help" size={18} color="#F8FAFC" />
            </Pressable>
            <Pressable onPress={() => setSettingsVisible(true)} style={styles.hudCircle} accessibilityLabel="Settings">
              <Ionicons name="settings-outline" size={18} color="#F8FAFC" />
            </Pressable>
          </View>
        </View>

        <View style={styles.flex}>{renderBody()}</View>

        <View style={styles.adWrap}>
          <BannerAdSlot unitId={adConfig.bannerUnitId} isTestMode={adConfig.isTestMode} />
        </View>
      </SafeAreaView>

      {/* Private Party Join / Create Modal */}
      <Modal visible={partyModalVisible} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalBackdrop}>
          <LinearGradient colors={['#183244', '#0F212E']} style={styles.partyModal}>
            <Text style={styles.modeCardTitle}>Private Party Table</Text>
            <TextInput
              value={partyCodeInput}
              onChangeText={(t) => setPartyCodeInput(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="Enter 6-char table code"
              placeholderTextColor="rgba(255,255,255,0.45)"
              style={styles.partyInput}
              maxLength={6}
            />
            <View style={styles.loungeBtnRow}>
              <Pressable
                onPress={() => {
                  setPartyModalVisible(false);
                  void tc.startMatching(tc.mode, true);
                }}
                style={styles.neonPartyBtn}
              >
                <Text style={styles.neonPartyTxt}>Create</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void tc.joinByCode(partyCodeInput).then((res) => {
                    if (res.ok) setPartyModalVisible(false);
                  });
                }}
                style={styles.neonMatchBtn}
              >
                <Text style={styles.neonMatchTxt}>Join</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => setPartyModalVisible(false)} style={styles.modalCancel}>
              <Text style={styles.backChipText}>Cancel</Text>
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
        onMatchAgain={() => void tc.matchAgain()}
        onLeave={handleLeaveAction}
        onClose={() => setSettingsVisible(false)}
      />
      <TrickstersLeaveModal
        visible={leaveConfirmVisible}
        onStay={() => setLeaveConfirmVisible(false)}
        onConfirmLeave={confirmLeaveNow}
      />
      <TrickstersShopDrawer
        visible={shopVisible}
        prefs={tc.prefs}
        onUpdatePrefs={tc.updatePrefs}
        onClose={() => setShopVisible(false)}
      />

      {/* Full-screen Red Explosion Flash */}
      <Animated.View
        pointerEvents="none"
        style={[styles.boomFlashOverlay, { opacity: flashAnim }]}
      />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0F212E' },
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 6,
    gap: 8,
  },
  hudCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15,23,42,0.68)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.55)',
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
  },
  walletText: {
    color: '#FFFBEB',
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  walletPlus: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  fuseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderWidth: 1,
    borderColor: '#4ADE80',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  fuseBadgeText: { color: '#DCFCE7', fontSize: 11.5, fontWeight: '900', fontVariant: ['tabular-nums'] },

  // --- PRE-MATCH LOUNGE (f_03 / f_29) ---
  loungeFlex: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  loungeHeroSeat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 24,
  },
  loungeNameBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.45)',
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  loungePlayerName: { color: '#FFFBEB', fontSize: 16, fontWeight: '900' },
  loungeHatTxt: { color: '#38BDF8', fontSize: 11, fontWeight: '800' },
  loungeControlsBottom: { gap: 12, paddingBottom: 6 },
  modeSwitchPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  modeSwitchText: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '800' },
  loungeBtnRow: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  neonPartyBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: 'rgba(14,116,144,0.34)',
    borderWidth: 2,
    borderColor: '#22D3EE',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#22D3EE',
    shadowOpacity: 0.75,
    shadowRadius: 10,
    elevation: 5,
  },
  neonPartyTxt: { color: '#ECFEFF', fontSize: 15.5, fontWeight: '900' },
  neonMatchBtn: {
    flex: 1.35,
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: 'rgba(180,83,9,0.45)',
    borderWidth: 2,
    borderColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FDE047',
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 6,
  },
  neonMatchTxt: { color: '#FEF9C3', fontSize: 15.5, fontWeight: '900' },

  // --- OVERHEAD MATCHMAKING (f_07) ---
  matchmakingWrap: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  matchHeaderBadge: {
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  matchHeaderTitle: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '900' },
  matchHeaderSub: { color: '#FDE68A', fontSize: 11, fontWeight: '700' },
  overheadTableStage: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  overheadNorth: { alignItems: 'center' },
  overheadSouth: { alignItems: 'center' },
  overheadMiddleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  overheadSide: { width: 92, alignItems: 'center' },
  overheadCenterPill: { alignItems: 'center', gap: 6 },
  modeTagText: { color: '#FFFBEB', fontSize: 12, fontWeight: '900' },
  matchingGlowPill: {
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.7)',
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 9,
  },
  matchingGlowText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  emptySeatBubble: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(253,224,71,0.55)',
    backgroundColor: 'rgba(15,23,42,0.55)',
  },
  emptySeatTxt: { color: '#FDE68A', fontSize: 10, fontWeight: '700' },
  matchBottomPanel: { gap: 8, alignItems: 'center' },
  strangerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  strangerLabel: { color: '#F1F5F9', fontSize: 12.5, fontWeight: '700' },
  matchBtnRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  leavePillSmall: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 18,
  },
  leavePillTxt: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '800' },
  fairPlayNote: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fairPlayTxt: { color: '#CBD5E1', fontSize: 11, fontWeight: '600' },

  // --- ACTIVE FIRST-PERSON POV TABLE (f_11 - f_27) ---
  povWrap: {
    flex: 1,
    paddingHorizontal: 12,
    paddingBottom: 6,
    gap: 6,
  },
  povTopCluster: { gap: 5 },
  themeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  themeMiniWrap: { alignItems: 'center' },
  themeTag: {
    marginTop: -6,
    backgroundColor: '#EF4444',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  themeTagTxt: { color: '#FFFFFF', fontSize: 8, fontWeight: '900' },
  themeSpeech: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  themeSpeechTxt: { color: '#0F172A', fontSize: 13, fontWeight: '900' },
  feedToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.35)',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  feedToastPenalty: {
    backgroundColor: 'rgba(127,29,29,0.88)',
    borderColor: '#F59E0B',
  },
  feedToastTxt: { color: '#FEF3C7', fontSize: 11.5, fontWeight: '800', flex: 1 },
  timerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.82)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  timerText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900', fontVariant: ['tabular-nums'] },
  turnStatusTxt: { color: '#FEF08A', fontSize: 12, fontWeight: '800' },
  spectatorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(14,116,144,0.85)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#38BDF8',
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  spectatorChipTxt: { color: '#E0F2FE', fontSize: 11.5, fontWeight: '900' },
  opponentsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    paddingVertical: 2,
  },
  soloHint: { color: '#FDE68A', fontSize: 12, fontWeight: '700' },
  centerStageScroll: { flex: 1 },
  centerStageCard: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.44)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    padding: 12,
    gap: 10,
  },
  centerHeading: { color: '#FFFBEB', fontSize: 14.5, fontWeight: '900', textAlign: 'center' },
  centerSub: { color: '#E2E8F0', fontSize: 12, fontWeight: '600', textAlign: 'center' },
  revealRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  tipStrip: {
    backgroundColor: 'rgba(15,23,42,0.75)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  tipStripTxt: { color: '#FDE68A', fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  championCrown: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFFBEB',
  },
  endActionsRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  cyanActionPill: {
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: '#38BDF8',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  cyanActionTxt: { color: '#082F49', fontSize: 14, fontWeight: '900' },
  goldGlowOuter: { borderRadius: 999, overflow: 'hidden' },
  goldGlowInner: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  goldGlowText: { color: '#451A03', fontSize: 14, fontWeight: '900' },

  // --- HAND & BOTTOM ACTION CLUSTER ---
  handArea: { gap: 8 },
  handFan: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingTop: 14,
  },
  bottomControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  chatBubbleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkStackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#FDE047',
    borderWidth: 2,
    borderColor: '#FFFBEB',
    borderRadius: 16,
    paddingHorizontal: 22,
    paddingVertical: 11,
  },
  checkStackTxt: { color: '#451A03', fontSize: 15, fontWeight: '900' },
  roundActionPair: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  circleControlSmall: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circlePlayBtn: {
    minWidth: 74,
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(217,119,6,0.9)',
    borderWidth: 2,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  circleQuestionBtn: {
    minWidth: 74,
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(15,23,42,0.85)',
    borderWidth: 2,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  bigQMark: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', lineHeight: 20 },
  circleBtnTxt: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' },

  // --- MODE SELECT (f_06) ---
  loungeScroll: { paddingHorizontal: 16, paddingBottom: 18, gap: 14 },
  backChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  backChipText: { color: '#FDE68A', fontWeight: '800', fontSize: 13 },
  loungeHeading: { color: '#FFFBEB', fontSize: 22, fontWeight: '900' },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(15,23,42,0.84)',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    padding: 16,
  },
  modeCardSelectedCyan: { borderColor: '#22D3EE' },
  modeCardSelectedAmber: { borderColor: '#FDE047' },
  modeCardIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(245,158,11,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeCardTitle: { color: '#FFFBEB', fontSize: 17, fontWeight: '900' },
  modeCardSub: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '600', marginTop: 2 },

  // --- SHARED ---
  errorPill: {
    backgroundColor: 'rgba(185,28,28,0.82)',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  errorText: { color: '#FEF2F2', fontSize: 12, fontWeight: '800', textAlign: 'center' },
  sfxPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.75)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.4)',
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  sfxText: { color: '#FDE68A', fontSize: 11, fontWeight: '800' },
  bulletOverlay: {
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    padding: 8,
    gap: 5,
  },
  bulletLine: { color: '#F1F5F9', fontSize: 11.5 },
  bulletInputRow: { flexDirection: 'row', gap: 8 },
  bulletInput: {
    flex: 1,
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 12,
    color: '#FFFFFF',
    fontSize: 12.5,
  },
  bulletSend: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adWrap: { paddingHorizontal: 10, paddingBottom: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,6,4,0.78)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  partyModal: {
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(56,189,248,0.45)',
    padding: 18,
    gap: 12,
  },
  partyInput: {
    minHeight: 46,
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
  modalCancel: { alignSelf: 'center', paddingVertical: 6 },
  boomFlashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#EF4444',
  },
});
