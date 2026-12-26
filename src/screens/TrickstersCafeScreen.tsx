import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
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
import { TrickstersCardView } from '@/components/tricksters/TrickstersCardView';
import { TrickstersDynamiteCard } from '@/components/tricksters/TrickstersDynamiteCard';
import { TrickstersLeaveModal } from '@/components/tricksters/TrickstersLeaveModal';
import { TrickstersRulesModal } from '@/components/tricksters/TrickstersRulesModal';
import { TrickstersSettingsDrawer } from '@/components/tricksters/TrickstersSettingsDrawer';
import { TrickstersShopDrawer } from '@/components/tricksters/TrickstersShopDrawer';
import { TRICKSTERS_CONSTANTS, TRICKSTERS_HATS } from '@/domain/trickstersCafe';
import { useTrickstersCafe } from '@/hooks/useTrickstersCafe';
import { services } from '@/services/ServiceContainer';
import type { PlayerProfile } from '@/types';
import type { TrickstersPlayerSeat } from '@/types/tricksters';

interface TrickstersCafeScreenProps {
  player: PlayerProfile;
  coinBalance: number;
  equippedAvatarId: string;
  onExitToHome: () => void;
  onOpenEarnCoins: () => void;
}

/**
 * Tricksters Cafe — warm dark wooden tavern/lounge 4-player bluffing card game
 * implementing the attached flow & rules through Rules Slide 4 (`02:31`).
 *
 * Uses 100% original copyright-safe tavern crest artwork (zero animal mascots),
 * zero fake/bot players, real Firestore room sync when online, and safe-area padding
 * above the Android 3-button navigation bar.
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
  const [partyCodeInput, setPartyCodeInput] = useState('');
  const [bulletInput, setBulletInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState<number>(TRICKSTERS_CONSTANTS.turnDurationSeconds);
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const flashAnim = useRef(new Animated.Value(0)).current;
  const lastExplodedStampRef = useRef<number | null>(null);
  const adConfig = services.ads.getAdUnitConfig();

  // Trigger explosion screen shake & flash once per lethal fuse cut
  useEffect(() => {
    const exploded = tc.room?.fuseState?.exploded;
    const stamp = tc.room?.updatedAt ?? null;
    if (!exploded || !stamp || lastExplodedStampRef.current === stamp) return;
    lastExplodedStampRef.current = stamp;
    Animated.parallel([
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue: 12, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -12, duration: 55, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 8, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -8, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(flashAnim, { toValue: 0.62, duration: 90, useNativeDriver: true }),
        Animated.timing(flashAnim, { toValue: 0, duration: 420, useNativeDriver: true }),
      ]),
    ]).start();
  }, [flashAnim, shakeAnim, tc.room?.fuseState?.exploded, tc.room?.updatedAt]);

  // Intercept Android hardware Back while seated at a table -> "Are you sure to leave?"
  useEffect(() => {
    if (!tc.room) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setLeaveConfirmVisible(true);
      return true;
    });
    return () => sub.remove();
  }, [tc.room]);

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

  const mySeat = tc.room?.players.find((p) => p.id === player.id) ?? null;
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

  const renderTopBar = (titleText: string) => (
    <View style={styles.topBar}>
      <Pressable
        onPress={tc.room ? () => setSettingsVisible(true) : onExitToHome}
        accessibilityRole="button"
        accessibilityLabel={tc.room ? 'Open menu' : 'Back to Home'}
        style={styles.iconCircle}
      >
        <Ionicons
          name={tc.room ? 'menu' : 'chevron-back'}
          size={20}
          color="#FDE68A"
        />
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
            <Ionicons name="flame" size={13} color="#4ADE80" />
            <Text style={styles.fuseBadgeText}>{myFusesRemaining}/3</Text>
          </View>
        ) : (
          <Text style={styles.topTitleHint} numberOfLines={1}>
            {titleText}
          </Text>
        )}
        <Pressable onPress={() => setRulesVisible(true)} style={styles.iconCircle} accessibilityLabel="Rules">
          <Ionicons name="help" size={18} color="#FDE68A" />
        </Pressable>
        <Pressable onPress={() => setSettingsVisible(true)} style={styles.iconCircle} accessibilityLabel="Settings">
          <Ionicons name="settings-outline" size={18} color="#FDE68A" />
        </Pressable>
      </View>
    </View>
  );

  const renderSeat = (seat: TrickstersPlayerSeat | undefined, index: number) => {
    const isTurn = Boolean(seat && tc.room?.activeTurnPlayerId === seat.id && tc.room.phase === 'TURN_ACTIVE');
    const hatMeta = TRICKSTERS_HATS.find((h) => h.id === seat?.hatId) ?? TRICKSTERS_HATS[0];
    const remaining = seat ? Math.max(0, 3 - seat.fusesCut) : 3;

    if (!seat) {
      return (
        <View key={`empty-${index}`} style={styles.seatCard}>
          <View style={styles.seatEmptyCircle}>
            <Ionicons name="person-add-outline" size={18} color="rgba(245,158,11,0.55)" />
          </View>
          <Text style={styles.seatEmptyText}>Open Seat {index + 1}</Text>
        </View>
      );
    }

    return (
      <View
        key={seat.id}
        style={[
          styles.seatCard,
          isTurn && styles.seatCardTurn,
          seat.isEliminated && styles.seatCardOut,
        ]}
      >
        <View style={[styles.seatAvatar, { borderColor: isTurn ? '#FDE047' : hatMeta.accent }]}>
          <Ionicons
            name={hatMeta.icon as keyof typeof Ionicons.glyphMap}
            size={20}
            color={seat.isEliminated ? '#94A3B8' : hatMeta.accent}
          />
        </View>
        <Text style={styles.seatName} numberOfLines={1}>
          {seat.displayName}
        </Text>
        <View style={styles.seatMetaRow}>
          {seat.isOwner ? (
            <View style={styles.ownerBadge}>
              <Text style={styles.ownerText}>Owner</Text>
            </View>
          ) : null}
          {seat.isEliminated ? (
            <Text style={styles.outText}>OUT</Text>
          ) : (
            <View style={styles.fuseDots}>
              {[0, 1, 2].map((d) => (
                <View
                  key={d}
                  style={[
                    styles.dotMini,
                    { backgroundColor: d < remaining ? '#4ADE80' : '#451A03' },
                  ]}
                />
              ))}
            </View>
          )}
        </View>
        {tc.room?.phase !== 'MATCHMAKING' && !seat.isEliminated ? (
          <Text style={styles.handCountText}>{seat.handCount} cards</Text>
        ) : null}
      </View>
    );
  };

  const renderContent = () => {
    // ACTIVE ROOM (Matchmaking OR Active Round Table)
    if (tc.room) {
      const r = tc.room;
      const isMatchmaking = r.phase === 'MATCHMAKING';
      return (
        <ScrollView contentContainerStyle={styles.tableScroll} showsVerticalScrollIndicator={false}>
          {/* Room Header Plaque + Theme Card Badge */}
          <View style={styles.roomBanner}>
            <View>
              <Text style={styles.roomCodeTitle}>Table: {r.roomCode}</Text>
              <Text style={styles.roomModeSub}>
                {r.mode === 'gold' ? 'Gold Mode (100 Coins)' : 'Standard Mode (Free)'}
                {r.isPrivate ? ' • Private' : ''}
              </Text>
            </View>

            {r.themeCard ? (
              <View style={styles.themeBadge}>
                <TrickstersCardView kind={r.themeCard} size="sm" />
                <View>
                  <Text style={styles.themeEyebrow}>THEME</Text>
                  <Text style={styles.themeWord}>{r.themeCard.toUpperCase()}</Text>
                </View>
              </View>
            ) : (
              <View style={styles.timerPill}>
                <Ionicons name="people" size={14} color="#FDE68A" />
                <Text style={styles.timerText}>{r.players.length}/4</Text>
              </View>
            )}
          </View>

          {!isMatchmaking && r.phase === 'TURN_ACTIVE' ? (
            <View style={styles.timerRow}>
              <View style={styles.timerPill}>
                <Ionicons name="time-outline" size={14} color="#FDE68A" />
                <Text style={styles.timerText}>{secondsLeft}s</Text>
              </View>
              <Text style={styles.turnHint}>
                {isMyTurn
                  ? 'Your turn — play 1–3 cards or Question'
                  : `${r.players.find((p) => p.id === r.activeTurnPlayerId)?.displayName ?? 'Player'} is deciding...`}
              </Text>
            </View>
          ) : null}

          {tc.errorMessage ? (
            <Pressable onPress={tc.clearError} style={styles.errorPill}>
              <Text style={styles.errorText}>{tc.errorMessage}</Text>
            </Pressable>
          ) : null}

          {tc.lastSfxLabel && tc.prefs.sfxVolume > 0 ? (
            <View style={styles.sfxPill}>
              <Ionicons name="volume-high-outline" size={13} color="#FDE68A" />
              <Text style={styles.sfxText}>{tc.lastSfxLabel}</Text>
            </View>
          ) : null}

          {/* Penalty Prompt Banner (matching screenshot 1) */}
          {(r.phase === 'REVEAL' || r.phase === 'PENALTY_FUSE') && r.revealResult ? (
            <View style={styles.penaltyBanner}>
              <Ionicons name="warning" size={16} color="#FEF08A" />
              <Text style={styles.penaltyBannerText}>
                {r.revealResult.penalizedPlayerName}:{' '}
                {r.revealResult.questionSucceeded
                  ? 'Bluff caught, accept penalty!'
                  : 'Question failed, accept penalty!'}
              </Text>
              <Text style={styles.penaltyLifePill}>
                {Math.max(
                  0,
                  3 - (r.players.find((p) => p.id === r.revealResult!.penalizedPlayerId)?.fusesCut ?? 0),
                )}
                /3
              </Text>
            </View>
          ) : null}

          {/* Spectator Mode Banner (matching screenshot 3) */}
          {!isMatchmaking && (mySeat?.isEliminated || mySeat?.isSpectating) ? (
            <View style={styles.spectatorBanner}>
              <Ionicons name="eye" size={16} color="#BAE6FD" />
              <Text style={styles.spectatorText}>
                Spectating — Eliminated • {r.players.filter((p) => !p.isEliminated).length}/
                {r.players.length} Alive
              </Text>
            </View>
          ) : null}

          {/* Warm Round Wooden Tavern Table (shakes on lethal explosion) */}
          <Animated.View style={{ transform: [{ translateX: shakeAnim }] }}>
            <LinearGradient
              colors={['#6E472B', '#5C3A21', '#3E2616']}
              style={[
                styles.roundTable,
                (mySeat?.isEliminated || mySeat?.isSpectating) && styles.roundTableSpectator,
              ]}
            >
            <View style={styles.seatRow}>
              {renderSeat(r.players[0], 0)}
              {renderSeat(r.players[1], 1)}
            </View>

            {/* Center Table Action Zone */}
            <View style={styles.tableCenter}>
              {isMatchmaking ? (
                <>
                  <Text style={styles.centerHeading}>Waiting for Players ({r.players.length}/4)</Text>
                  <Text style={styles.centerSub}>
                    Auto-starts when 4 players join. Owner can also start with 2+.
                  </Text>
                  <View style={styles.strangerRow}>
                    <Text style={styles.strangerLabel}>Do not match with strangers</Text>
                    <Switch
                      value={tc.noStrangers}
                      onValueChange={tc.setNoStrangers}
                      trackColor={{ false: '#3F322A', true: '#F59E0B' }}
                      thumbColor="#FFFBEB"
                    />
                  </View>
                  {r.ownerPlayerId === player.id && r.players.length >= TRICKSTERS_CONSTANTS.minPlayersToStart ? (
                    <Pressable onPress={() => void tc.startTableNow()} style={styles.goldBtnWrap}>
                      <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.goldBtn}>
                        <Text style={styles.goldBtnText}>Start Table</Text>
                      </LinearGradient>
                    </Pressable>
                  ) : null}
                </>
              ) : r.phase === 'REVEAL' && r.revealResult ? (
                <>
                  <Text style={styles.centerHeading}>
                    {r.revealResult.questionSucceeded
                      ? 'Question Succeeded — Bluff Caught!'
                      : 'Question Failed — Honest Play!'}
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
                  <Pressable onPress={() => void tc.proceedToFusePenalty()} style={styles.goldBtnWrap}>
                    <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.goldBtn}>
                      <Text style={styles.goldBtnText}>Proceed to Fuse Penalty</Text>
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
                  onCutWire={(wireIndex) => void tc.cutFuseWire(wireIndex)}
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
                  <Pressable onPress={() => void tc.dealNextRound()} style={styles.goldBtnWrap}>
                    <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.goldBtn}>
                      <Text style={styles.goldBtnText}>Next Round</Text>
                    </LinearGradient>
                  </Pressable>
                </>
              ) : r.phase === 'GAME_OVER' ? (
                <>
                  <View style={styles.championCrown}>
                    <Ionicons name="trophy" size={34} color="#451A03" />
                  </View>
                  <Text style={styles.centerHeading}>
                    Champion: {r.players.find((p) => p.id === r.winnerPlayerId)?.displayName ?? 'Winner'}
                  </Text>
                  <Text style={styles.centerSub}>Last player standing at the table!</Text>
                  <View style={styles.endActionsRow}>
                    <Pressable onPress={() => void tc.matchAgain()} style={styles.matchAgainPill}>
                      <Ionicons name="refresh" size={16} color="#082F49" />
                      <Text style={styles.matchAgainPillText}>Match again</Text>
                    </Pressable>
                    <Pressable onPress={handleLeaveAction} style={styles.goldBtnWrap}>
                      <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.goldBtn}>
                        <Text style={styles.goldBtnText}>Leave</Text>
                      </LinearGradient>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  {r.lastPlay ? (
                    <>
                      <Text style={styles.centerHeading}>
                        {r.lastPlay.playerName} played {r.lastPlay.count} {r.lastPlay.claimedTheme.toUpperCase()} card(s)
                      </Text>
                      <View style={styles.revealRow}>
                        {r.lastPlay.cardIds.map((id) => (
                          <TrickstersCardView key={id} faceDown size="sm" />
                        ))}
                      </View>
                    </>
                  ) : (
                    <>
                      <TrickstersCardView faceDown size="sm" />
                      <Text style={styles.centerSub}>
                        First turn — claim {r.themeCard?.toUpperCase()}!
                      </Text>
                    </>
                  )}
                </>
              )}
            </View>

            <View style={styles.seatRow}>
              {renderSeat(r.players[2], 2)}
              {renderSeat(r.players[3], 3)}
            </View>
            </LinearGradient>
          </Animated.View>

          {/* Local Hand & Play / Question / Check Controls */}
          {!isMatchmaking && r.phase === 'TURN_ACTIVE' && !mySeat?.isEliminated ? (
            <View style={styles.handArea}>
              <View style={styles.handCards}>
                {tc.myHand.map((card) => (
                  <TrickstersCardView
                    key={card.id}
                    kind={card.kind}
                    faceDown={!tc.isCheckingHand}
                    selected={tc.selectedCardIds.includes(card.id)}
                    size="md"
                    onPress={() => {
                      if (!tc.isCheckingHand) {
                        tc.setIsCheckingHand(true);
                        return;
                      }
                      tc.toggleCardSelection(card.id);
                    }}
                  />
                ))}
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => tc.setIsCheckingHand((v) => !v)}
                  style={styles.frostedBtn}
                >
                  <Ionicons name={tc.isCheckingHand ? 'eye-off' : 'eye'} size={16} color="#FDE68A" />
                  <Text style={styles.frostedBtnText}>{tc.isCheckingHand ? 'Hide' : 'Check'}</Text>
                </Pressable>

                <Pressable
                  disabled={!isMyTurn || tc.selectedCardIds.length === 0 || tc.isBusy}
                  onPress={() => void tc.playSelectedCards()}
                  style={[
                    styles.goldBtnWrap,
                    { flex: 1, opacity: !isMyTurn || tc.selectedCardIds.length === 0 ? 0.45 : 1 },
                  ]}
                >
                  <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.goldBtn}>
                    <Text style={styles.goldBtnText}>
                      Play ({tc.selectedCardIds.length}/3)
                    </Text>
                  </LinearGradient>
                </Pressable>

                <Pressable
                  disabled={!canQuestion || tc.isBusy}
                  onPress={() => void tc.questionPreviousPlayer()}
                  style={[styles.questionBtn, { opacity: canQuestion ? 1 : 0.4 }]}
                >
                  <Text style={styles.questionBtnText}>Question</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Bullet Comments Feed (honors Block bullet comments setting) */}
          {!tc.prefs.blockBulletComments ? (
            <View style={styles.bulletBox}>
              <View style={styles.bulletList}>
                {(r.bulletComments ?? []).slice(-3).map((b) => (
                  <Text key={b.id} style={styles.bulletLine} numberOfLines={1}>
                    <Text style={{ color: '#FDE68A', fontWeight: '800' }}>{b.senderName}: </Text>
                    {b.text}
                  </Text>
                ))}
              </View>
              <View style={styles.bulletInputRow}>
                <TextInput
                  value={bulletInput}
                  onChangeText={setBulletInput}
                  placeholder="Send table reaction..."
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
                  <Ionicons name="send" size={16} color="#451A03" />
                </Pressable>
              </View>
            </View>
          ) : null}
        </ScrollView>
      );
    }

    // MODE SELECT VIEW (Screenshot 6)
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
              tc.mode === 'standard' && styles.modeCardSelected,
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
              tc.mode === 'gold' && styles.modeCardSelected,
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

    // PRE-MATCH LOUNGE (Screenshot 3)
    return (
      <ScrollView contentContainerStyle={styles.loungeScroll} showsVerticalScrollIndicator={false}>
        <View style={styles.loungeHeader}>
          <Text style={styles.brandWordmark}>Tricksters Cafe</Text>
          <Text style={styles.loungeTagline}>Bluff with Sun, Moon, Star & Magician</Text>
        </View>

        {tc.errorMessage ? (
          <Pressable onPress={tc.clearError} style={styles.errorPill}>
            <Text style={styles.errorText}>{tc.errorMessage}</Text>
          </Pressable>
        ) : null}

        <LinearGradient colors={['#6E472B', '#5C3A21', '#3E2616']} style={styles.loungeTable}>
          <View style={[styles.previewCrest, { borderColor: equippedHat.accent }]}>
            <Ionicons
              name={equippedHat.icon as keyof typeof Ionicons.glyphMap}
              size={38}
              color={equippedHat.accent}
            />
          </View>
          <Text style={styles.previewName}>{player.displayName}</Text>
          <Text style={styles.previewHatLabel}>{equippedHat.label}</Text>

          <View style={styles.previewCards}>
            <TrickstersCardView kind="sun" size="sm" />
            <TrickstersCardView kind="moon" size="sm" />
            <TrickstersCardView kind="star" size="sm" />
            <TrickstersCardView kind="magician" size="sm" />
          </View>

          <View style={styles.loungeQuickActions}>
            <Pressable onPress={() => setShopVisible(true)} style={styles.frostedSmall}>
              <Ionicons name="sparkles-outline" size={16} color="#FDE68A" />
              <Text style={styles.frostedSmallText}>Style / Hats</Text>
            </Pressable>
            <Pressable onPress={() => setRulesVisible(true)} style={styles.frostedSmall}>
              <Ionicons name="book-outline" size={16} color="#FDE68A" />
              <Text style={styles.frostedSmallText}>Rules (1–4)</Text>
            </Pressable>
          </View>
        </LinearGradient>

        <Pressable onPress={() => setSubView('mode_select')} style={styles.modeSwitchPill}>
          <Text style={styles.modeSwitchText}>
            Mode: {tc.mode === 'gold' ? 'Gold (100 Coins)' : 'Free (Standard)'}
          </Text>
          <Ionicons name="swap-horizontal" size={16} color="#FDE68A" />
        </Pressable>

        <View style={styles.loungeBtnRow}>
          <Pressable
            onPress={() => setPartyModalVisible(true)}
            style={styles.partyBtn}
          >
            <Ionicons name="people-outline" size={18} color="#BAE6FD" />
            <Text style={styles.partyBtnText}>Party</Text>
          </Pressable>

          <Pressable
            disabled={tc.isBusy}
            onPress={() => void tc.startMatching()}
            style={[styles.goldBtnWrap, { flex: 1.4, opacity: tc.isBusy ? 0.65 : 1 }]}
          >
            <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.goldBtn}>
              <Text style={styles.goldBtnText}>
                {tc.isBusy ? 'Matching...' : 'Start matching'}
              </Text>
            </LinearGradient>
          </Pressable>
        </View>
      </ScrollView>
    );
  };

  return (
    <LinearGradient colors={['#1A110C', '#2A1E17', '#140D09']} style={styles.root}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        {renderTopBar(subView === 'mode_select' ? 'Modes' : 'Tavern')}
        <View style={styles.flex}>{renderContent()}</View>

        <View style={styles.adWrap}>
          <BannerAdSlot unitId={adConfig.bannerUnitId} isTestMode={adConfig.isTestMode} />
        </View>
      </SafeAreaView>

      {/* Party Join / Private Table Modal */}
      <Modal visible={partyModalVisible} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalBackdrop}>
          <LinearGradient colors={['#2A1E17', '#1A110C']} style={styles.partyModal}>
            <Text style={styles.modeCardTitle}>Private Party Table</Text>
            <TextInput
              value={partyCodeInput}
              onChangeText={(t) => setPartyCodeInput(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="Enter 6-char table code"
              placeholderTextColor="rgba(255,255,255,0.4)"
              style={styles.partyInput}
              maxLength={6}
            />
            <View style={styles.loungeBtnRow}>
              <Pressable
                onPress={() => {
                  setPartyModalVisible(false);
                  void tc.startMatching(tc.mode, true);
                }}
                style={styles.frostedBtn}
              >
                <Text style={styles.frostedBtnText}>Create Private</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void tc.joinByCode(partyCodeInput).then((res) => {
                    if (res.ok) setPartyModalVisible(false);
                  });
                }}
                style={[styles.goldBtnWrap, { flex: 1 }]}
              >
                <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.goldBtn}>
                  <Text style={styles.goldBtnText}>Join Table</Text>
                </LinearGradient>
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
      <Animated.View
        pointerEvents="none"
        style={[
          styles.boomFlashOverlay,
          { opacity: flashAnim },
        ]}
      />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 8,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.45)',
    paddingLeft: 10,
    paddingRight: 4,
    paddingVertical: 4,
  },
  walletText: {
    color: '#FFFBEB',
    fontSize: 12.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  walletPlus: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topTitleHint: { color: '#D6C4B0', fontSize: 12, fontWeight: '800', maxWidth: 68 },
  fuseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(20,83,45,0.65)',
    borderWidth: 1,
    borderColor: '#4ADE80',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  fuseBadgeText: { color: '#DCFCE7', fontSize: 12, fontWeight: '900', fontVariant: ['tabular-nums'] },
  loungeScroll: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    gap: 14,
  },
  loungeHeader: { alignItems: 'center', paddingTop: 4 },
  brandWordmark: { color: '#FDE68A', fontSize: 28, fontWeight: '900', letterSpacing: 0.6 },
  loungeTagline: { color: '#D6C4B0', fontSize: 13, fontWeight: '600', marginTop: 2 },
  loungeTable: {
    borderRadius: 28,
    borderWidth: 3,
    borderColor: '#8B5A2B',
    paddingVertical: 24,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 12,
  },
  previewCrest: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 3,
    backgroundColor: '#1A110C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewName: { color: '#FFFBEB', fontSize: 19, fontWeight: '900' },
  previewHatLabel: { color: '#F59E0B', fontSize: 12, fontWeight: '800', marginTop: -8 },
  previewCards: { flexDirection: 'row', gap: 10, marginTop: 4 },
  loungeQuickActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  frostedSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(26,17,12,0.65)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  frostedSmallText: { color: '#FEF3C7', fontSize: 12.5, fontWeight: '800' },
  modeSwitchPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  modeSwitchText: { color: '#FEF3C7', fontSize: 13.5, fontWeight: '800' },
  loungeBtnRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  partyBtn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 999,
    backgroundColor: 'rgba(14,116,144,0.28)',
    borderWidth: 1.5,
    borderColor: '#38BDF8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  partyBtnText: { color: '#E0F2FE', fontSize: 15, fontWeight: '900' },
  goldBtnWrap: { borderRadius: 999, overflow: 'hidden' },
  goldBtn: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  goldBtnText: { color: '#451A03', fontSize: 15, fontWeight: '900' },
  backChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.1)',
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
    backgroundColor: '#2A1E17',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.15)',
    padding: 16,
  },
  modeCardSelected: { borderColor: '#F59E0B', backgroundColor: '#3E2616' },
  modeCardIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(245,158,11,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeCardTitle: { color: '#FFFBEB', fontSize: 17, fontWeight: '900' },
  modeCardSub: { color: '#D6C4B0', fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  tableScroll: { paddingHorizontal: 14, paddingBottom: 14, gap: 10 },
  roomBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    padding: 10,
  },
  roomCodeTitle: { color: '#FFFBEB', fontSize: 15, fontWeight: '900', fontVariant: ['tabular-nums'] },
  roomModeSub: { color: '#D6C4B0', fontSize: 11.5, fontWeight: '700' },
  themeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(26,17,12,0.75)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.45)',
  },
  themeEyebrow: { color: '#F59E0B', fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  themeWord: { color: '#FFFBEB', fontSize: 14, fontWeight: '900' },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(26,17,12,0.85)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  timerText: { color: '#FDE68A', fontWeight: '900', fontSize: 13, fontVariant: ['tabular-nums'] },
  turnHint: { color: '#F5E7D3', fontSize: 12.5, fontWeight: '700', flex: 1 },
  errorPill: {
    backgroundColor: 'rgba(185,28,28,0.3)',
    borderWidth: 1,
    borderColor: '#F87171',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorText: { color: '#FECACA', fontSize: 12.5, fontWeight: '700' },
  roundTable: {
    borderRadius: 28,
    borderWidth: 3,
    borderColor: '#8B5A2B',
    padding: 14,
    gap: 14,
  },
  roundTableSpectator: {
    borderColor: '#38BDF8',
    opacity: 0.9,
  },
  sfxPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(245,158,11,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  sfxText: { color: '#FDE68A', fontSize: 11.5, fontWeight: '800' },
  penaltyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(185,28,28,0.42)',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  penaltyBannerText: { color: '#FFFBEB', fontSize: 12.5, fontWeight: '900', flex: 1 },
  penaltyLifePill: {
    backgroundColor: '#1A110C',
    color: '#4ADE80',
    fontSize: 11.5,
    fontWeight: '900',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    fontVariant: ['tabular-nums'],
  },
  spectatorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(14,116,144,0.42)',
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  spectatorText: { color: '#E0F2FE', fontSize: 12, fontWeight: '800' },
  championCrown: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFFBEB',
  },
  endActionsRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  matchAgainPill: {
    minHeight: 50,
    borderRadius: 999,
    backgroundColor: '#38BDF8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  matchAgainPillText: { color: '#082F49', fontSize: 14.5, fontWeight: '900' },
  boomFlashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#EF4444',
  },
  seatRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  seatCard: {
    flex: 1,
    backgroundColor: 'rgba(26,17,12,0.72)',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(245,158,11,0.28)',
    padding: 10,
    alignItems: 'center',
    gap: 4,
  },
  seatCardTurn: { borderColor: '#FDE047', backgroundColor: 'rgba(69,26,3,0.88)' },
  seatCardOut: { opacity: 0.5 },
  seatAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    backgroundColor: '#2A1E17',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatEmptyCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(245,158,11,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatEmptyText: { color: 'rgba(245,231,211,0.65)', fontSize: 11, fontWeight: '700' },
  seatName: { color: '#FFFBEB', fontSize: 12.5, fontWeight: '800' },
  seatMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ownerBadge: { backgroundColor: '#F59E0B', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  ownerText: { color: '#451A03', fontSize: 9.5, fontWeight: '900' },
  outText: { color: '#F87171', fontSize: 10.5, fontWeight: '900' },
  fuseDots: { flexDirection: 'row', gap: 4 },
  dotMini: { width: 8, height: 8, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  handCountText: { color: '#FDE68A', fontSize: 10.5, fontWeight: '700' },
  tableCenter: {
    alignItems: 'center',
    backgroundColor: 'rgba(20,13,9,0.52)',
    borderRadius: 18,
    padding: 12,
    gap: 8,
  },
  centerHeading: { color: '#FFFBEB', fontSize: 14.5, fontWeight: '900', textAlign: 'center' },
  centerSub: { color: '#D6C4B0', fontSize: 12, textAlign: 'center', fontWeight: '600' },
  strangerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  strangerLabel: { color: '#F5E7D3', fontSize: 12, fontWeight: '700' },
  revealRow: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  wireBtns: { flexDirection: 'row', gap: 8 },
  wireCutBtn: {
    backgroundColor: '#1A110C',
    borderWidth: 2,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 5,
  },
  wireSwatch: { width: 28, height: 6, borderRadius: 3 },
  wireBtnText: { color: '#FFFBEB', fontSize: 11.5, fontWeight: '800' },
  handArea: { gap: 10, marginTop: 2 },
  handCards: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: 12 },
  actionRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  frostedBtn: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
    borderRadius: 999,
    paddingHorizontal: 14,
  },
  frostedBtnText: { color: '#FEF3C7', fontWeight: '800', fontSize: 13 },
  questionBtn: {
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: 'rgba(239,68,68,0.28)',
    borderWidth: 1.5,
    borderColor: '#F87171',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  questionBtnText: { color: '#FEE2E2', fontWeight: '900', fontSize: 13 },
  bulletBox: {
    backgroundColor: 'rgba(26,17,12,0.82)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.25)',
    padding: 8,
    gap: 6,
  },
  bulletList: { gap: 2 },
  bulletLine: { color: '#F5E7D3', fontSize: 12 },
  bulletInputRow: { flexDirection: 'row', gap: 8 },
  bulletInput: {
    flex: 1,
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 12,
    color: '#FFFBEB',
    fontSize: 13,
  },
  bulletSend: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adWrap: { paddingHorizontal: 12, paddingBottom: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,6,4,0.8)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  partyModal: {
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(245,158,11,0.45)',
    padding: 18,
    gap: 12,
  },
  partyInput: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 14,
    color: '#FFFBEB',
    fontWeight: '800',
    fontSize: 16,
    letterSpacing: 2,
    textAlign: 'center',
  },
  modalCancel: { alignSelf: 'center', paddingVertical: 6 },
});
