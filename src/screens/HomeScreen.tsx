import React, { useState } from 'react';
import { Image, ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge, BannerAdSlot, BrandEmblem } from '@/components/ui';
import {
  CreateRoomModal,
  DailyTasksModal,
  EconomyDrawerModal,
  FriendsModal,
  JoinCodeModal,
  ProfileModal,
  RankingModal,
  SubmitWordsModal,
} from '@/components/modals';
import {
  GUESS_DRAWING_HUB_ENTRY,
  HIDE_AND_SEEK_HUB_ENTRY,
  HOME_MAIN_GAMES,
} from '@/constants';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type {
  ActiveRoomSummary,
  CategoryId,
  CoinWalletState,
  CosmeticItem,
  CustomWordSubmission,
  FriendEntry,
  LeaderboardEntry,
  PlayerProfile,
  ProfileUpdateInput,
  TaskDefinition,
  TaskMilestoneChest,
  TaskProgressCounters,
} from '@/types';

import HUB_HEADER_BG from '../../assets/images/hub_header_bg.jpg';
import HERO_SPY_BANNER from '../../assets/images/hero_whos_the_spy.jpg';
import TRICKSTERS_LOUNGE_BG from '../../assets/images/tricksters_lounge_bg.jpg';
import TC_CARD_SUN from '../../assets/images/tc_card_sun.jpg';
import TC_CARD_MOON from '../../assets/images/tc_card_moon.jpg';
import TC_CARD_STAR from '../../assets/images/tc_card_star.jpg';
import HS_HUB_BANNER from '../../assets/images/hs_hub_banner.jpg';

interface HomeScreenProps {
  player: PlayerProfile;
  wallet: CoinWalletState;
  catalog: readonly CosmeticItem[];
  leaderboard: LeaderboardEntry[];
  friends: FriendEntry[];
  suggestedFriends: FriendEntry[];
  friendsFeedback: { kind: 'success' | 'error'; message: string } | null;
  activeRooms: ActiveRoomSummary[];
  isDailyClaimed: boolean;
  isAdLoading: boolean;
  adStreakCount?: number;
  adWaitSecondsLeft?: number;
  isAdOnStreakCooldown?: boolean;
  nextAdRewardCoins?: number;
  isJoining: boolean;
  walletFeedback: { kind: 'success' | 'error'; message: string } | null;
  roomError: string | null;
  tasks: readonly TaskDefinition[];
  milestones: readonly TaskMilestoneChest[];
  taskCounters: TaskProgressCounters;
  activeness: number;
  claimedTaskIds: string[];
  claimedMilestones: number[];
  hasClaimableTasks: boolean;
  tasksFeedback: { kind: 'success' | 'error'; message: string } | null;
  wordSubmissions: CustomWordSubmission[];
  onClearTasksFeedback: () => void;
  onClaimTask: (taskId: string) => void;
  onClaimMilestone: (chest: TaskMilestoneChest) => void;
  onClaimAllTasks: () => void;
  onSubmitWordPair: (
    categoryId: CategoryId | null,
    villagerWord: string,
    spyWord: string,
  ) => Promise<{ ok: boolean; errorMessage?: string }>;
  onClearWalletFeedback: () => void;
  onClearFriendsFeedback: () => void;
  onClearRoomError: () => void;
  onRefreshActiveRooms: () => void;
  onOpenTrickstersCafe: () => void;
  onOpenHideAndSeek?: () => void;
  onOpenGuessDrawing?: () => void;
  onOpenModeSelect: () => void;
  onOpenVoiceRoomsHub: () => void;
  onQuickPlay: (isWordlessSpy?: boolean) => void;
  onRankedPlay: () => void;
  onCreateCustomRoom: (options: {
    isPrivate: boolean;
    customCode?: string;
    targetPlayerCount: number;
  }) => void;
  onJoinByCode: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onDailyCheckIn: () => void;
  onWatchRewardedAd: () => void;
  onPurchaseItem: (itemId: string) => void;
  onEquipItem: (itemId: string) => void;
  onSaveProfile: (patch: ProfileUpdateInput) => Promise<{ ok: boolean; errorMessage?: string }>;
  onPickAvatarImageHook: () => Promise<{ ok: boolean; uri?: string; message: string }>;
  onDeleteAccount: () => void;
  onAddFriend: (tagOrId: string) => void;
  onRemoveFriend: (friendId: string) => void;
  onInviteFriend: (friendId: string, roomCode: string) => void;
  onSignOut: () => void;
  openSubmitWordsTrigger?: number;
  openEconomyTrigger?: number;
  isAdmin?: boolean;
  showAdminWelcomeBanner?: boolean;
  onDismissAdminWelcome?: () => void;
  onOpenAdminConsole?: () => void;
}

/**
 * Illustrated MastiRoom Game Hub matching UI reference 1 (zero fake unavailable games):
 * - Cheerful sky-blue illustrated header with gold-rimmed Avatar, Coin pill, and Events icon.
 * - 3 large gold-rimmed circular emblem medallions (Ranking, Tasks, Friends).
 * - Glossy framed custom-illustrated cards ONLY for real MastiRoom modes.
 */
export function HomeScreen({
  player,
  wallet,
  catalog,
  leaderboard,
  friends,
  suggestedFriends,
  friendsFeedback,
  activeRooms,
  isDailyClaimed,
  isAdLoading,
  adStreakCount = 0,
  adWaitSecondsLeft = 0,
  isAdOnStreakCooldown = false,
  nextAdRewardCoins,
  isJoining,
  walletFeedback,
  roomError,
  tasks,
  milestones,
  taskCounters,
  activeness,
  claimedTaskIds,
  claimedMilestones,
  hasClaimableTasks,
  tasksFeedback,
  wordSubmissions,
  onClearTasksFeedback,
  onClaimTask,
  onClaimMilestone,
  onClaimAllTasks,
  onSubmitWordPair,
  onClearWalletFeedback,
  onClearFriendsFeedback,
  onClearRoomError,
  onRefreshActiveRooms,
  onOpenTrickstersCafe,
  onOpenHideAndSeek,
  onOpenGuessDrawing,
  onOpenModeSelect,
  onOpenVoiceRoomsHub,
  onQuickPlay: _onQuickPlay,
  onRankedPlay: _onRankedPlay,
  onCreateCustomRoom,
  onJoinByCode,
  onDailyCheckIn,
  onWatchRewardedAd,
  onPurchaseItem,
  onEquipItem,
  onSaveProfile,
  onPickAvatarImageHook,
  onDeleteAccount,
  onAddFriend,
  onRemoveFriend,
  onInviteFriend,
  onSignOut,
  openSubmitWordsTrigger = 0,
  openEconomyTrigger = 0,
  isAdmin = false,
  showAdminWelcomeBanner = false,
  onDismissAdminWelcome,
  onOpenAdminConsole,
}: HomeScreenProps) {
  const [economyVisible, setEconomyVisible] = useState(false);
  const [economyTab, setEconomyTab] = useState<'coins' | 'shop'>('coins');
  const [rankingVisible, setRankingVisible] = useState(false);
  const [tasksVisible, setTasksVisible] = useState(false);
  const [submitWordsVisible, setSubmitWordsVisible] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [joinVisible, setJoinVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [friendsVisible, setFriendsVisible] = useState(false);

  React.useEffect(() => {
    if (openSubmitWordsTrigger > 0) {
      setSubmitWordsVisible(true);
    }
  }, [openSubmitWordsTrigger]);

  React.useEffect(() => {
    if (openEconomyTrigger > 0) {
      onClearWalletFeedback();
      setEconomyTab('coins');
      setEconomyVisible(true);
    }
  }, [onClearWalletFeedback, openEconomyTrigger]);

  const adConfig = services.ads.getAdUnitConfig();
  const [trickstersGame, spyGame] = HOME_MAIN_GAMES;

  const openEconomy = (tab: 'coins' | 'shop') => {
    onClearWalletFeedback();
    setEconomyTab(tab);
    setEconomyVisible(true);
  };

  const openJoinModal = () => {
    onRefreshActiveRooms();
    setJoinVisible(true);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.container}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {/* Illustrated Daytime Sky Header */}
          <ImageBackground source={HUB_HEADER_BG} style={styles.headerBg} resizeMode="cover">
            <View style={styles.topBar}>
              <Pressable
                onPress={() => setProfileVisible(true)}
                accessibilityRole="button"
                accessibilityLabel="Open player profile"
                style={styles.avatarRing}
              >
                <AvatarBadge
                  avatarId={wallet.equippedAvatarId}
                  dpUri={player.dpUri}
                  badgeId={wallet.equippedBadgeId}
                  frameId={wallet.equippedFrameId}
                  size={44}
                  level={player.level}
                />
              </Pressable>

              <Pressable
                onPress={() => openEconomy('coins')}
                accessibilityRole="button"
                style={[styles.coinPill, Shadows.card]}
              >
                <View style={styles.coinDot}>
                  <Ionicons name="star" size={13} color="#92400E" />
                </View>
                <Text style={styles.coinValue}>{wallet.balance.toLocaleString()}</Text>
                <View style={styles.coinPlus}>
                  <Ionicons name="add" size={14} color="#FFFFFF" />
                </View>
              </Pressable>

              <View style={styles.headerRightIcons}>
                <Pressable
                  onPress={() => {
                    onDailyCheckIn();
                    if (isDailyClaimed) openEconomy('coins');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Daily events shortcut"
                  style={[styles.topCircleBtn, Shadows.card]}
                >
                  <Ionicons
                    name={isDailyClaimed ? 'calendar' : 'gift'}
                    size={19}
                    color={isDailyClaimed ? '#0284C7' : '#D97706'}
                  />
                  {!isDailyClaimed ? <View style={styles.eventDot} /> : null}
                </Pressable>
                {isAdmin && onOpenAdminConsole ? (
                  <Pressable
                    onPress={onOpenAdminConsole}
                    accessibilityRole="button"
                    accessibilityLabel="Open Admin Console"
                    style={[styles.topCircleBtn, styles.adminBtn, Shadows.card]}
                  >
                    <Ionicons name="shield-checkmark" size={18} color="#92400E" />
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Soft curved transition lip */}
            <View style={styles.headerCurve} />
          </ImageBackground>

          {/* 3 Gold-Rimmed Circular Medallion Quick Actions (Ranking, Tasks, Friends) */}
          <View style={styles.medallionRow}>
            <MedallionTile
              label="Ranking"
              colors={['#9333EA', '#6D28D9']}
              icon="trophy"
              showCrown
              onPress={() => setRankingVisible(true)}
            />
            <MedallionTile
              label="Tasks"
              colors={['#38BDF8', '#1D4ED8']}
              icon="clipboard"
              showDot={hasClaimableTasks}
              onPress={() => {
                onClearTasksFeedback();
                setTasksVisible(true);
              }}
            />
            <MedallionTile
              label="Friends"
              colors={['#4ADE80', '#16A34A']}
              icon="people"
              onPress={() => {
                onClearFriendsFeedback();
                setFriendsVisible(true);
              }}
            />
          </View>

          <View style={styles.body}>
            {isAdmin && showAdminWelcomeBanner ? (
              <View style={styles.adminWelcomeCard}>
                <View style={styles.adminIconCircle}>
                  <Ionicons name="shield-checkmark" size={18} color="#78350F" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.adminWelcomeTitle}>Welcome Admin</Text>
                  <Text style={styles.adminWelcomeSub} numberOfLines={1}>
                    {player.email ?? 'Admin Console unlocked'}
                  </Text>
                </View>
                {onOpenAdminConsole ? (
                  <Pressable onPress={onOpenAdminConsole} style={styles.adminOpenPill}>
                    <Text style={styles.adminOpenText}>Console</Text>
                  </Pressable>
                ) : null}
                {onDismissAdminWelcome ? (
                  <Pressable onPress={onDismissAdminWelcome} hitSlop={8}>
                    <Ionicons name="close" size={18} color="#92400E" />
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {roomError ? (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={18} color={Colors.dangerDark} />
                <Text style={[Typography.caption, styles.errorText]}>{roomError}</Text>
                <Text onPress={onClearRoomError} style={[Typography.micro, styles.dismiss]}>
                  OK
                </Text>
              </View>
            ) : null}

            {walletFeedback && !economyVisible ? (
              <View
                style={[
                  styles.toastBanner,
                  walletFeedback.kind === 'success' ? styles.toastSuccess : styles.toastError,
                ]}
              >
                <Text
                  style={[
                    Typography.caption,
                    {
                      color:
                        walletFeedback.kind === 'success' ? Colors.successDark : Colors.dangerDark,
                      flex: 1,
                    },
                  ]}
                >
                  {walletFeedback.message}
                </Text>
                <Text onPress={onClearWalletFeedback} style={[Typography.micro, styles.dismiss]}>
                  OK
                </Text>
              </View>
            ) : null}

            {/* Multi-Game Hub Header: "Jokoo Games" + "Game Room" pill */}
            <View style={styles.sectionHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <BrandEmblem size={28} />
                <Text style={styles.sectionTitle}>Jokoo Games</Text>
              </View>
              <Pressable
                onPress={openJoinModal}
                accessibilityRole="button"
                style={({ pressed }) => [styles.gameRoomPill, Shadows.card, { opacity: pressed ? 0.85 : 1 }]}
              >
                <Ionicons name="enter-outline" size={15} color="#1E293B" />
                <Text style={styles.gameRoomText}>Game Room ({activeRooms.length})</Text>
              </Pressable>
            </View>

            {/* MAIN GAME 1: Tricksters Cafe (warm dark tavern bluffing card game, copyright-safe icons) */}
            <Pressable
              onPress={onOpenTrickstersCafe}
              disabled={isJoining}
              accessibilityRole="button"
              accessibilityLabel="Open Tricksters Cafe"
              style={({ pressed }) => [
                styles.framedBanner,
                styles.tavernBannerBorder,
                Shadows.hero,
                { opacity: isJoining ? 0.7 : pressed ? 0.94 : 1 },
              ]}
            >
              <Image source={TRICKSTERS_LOUNGE_BG} style={styles.bannerImg} resizeMode="cover" />
              <LinearGradient
                colors={['rgba(15,33,46,0.88)', 'rgba(15,33,46,0.42)', 'rgba(15,33,46,0.22)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 1, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.tavernCardRow}>
                <View style={styles.bannerTextWrap}>
                  <View style={styles.tavernChip}>
                    <Ionicons name="sparkles" size={11} color="#451A03" />
                    <Text style={styles.tavernChipText}>{trickstersGame.badge}</Text>
                  </View>
                  <Text style={styles.tavernTitle}>{trickstersGame.title}</Text>
                  <Text style={styles.tavernSub}>{trickstersGame.subtitle}</Text>
                </View>
                <View style={styles.tavernMiniCards}>
                  <Image
                    source={TC_CARD_SUN}
                    style={[styles.miniCardImg, { transform: [{ rotate: '-10deg' }] }]}
                    resizeMode="cover"
                  />
                  <Image
                    source={TC_CARD_MOON}
                    style={[styles.miniCardImg, { marginLeft: -12, transform: [{ rotate: '4deg' }] }]}
                    resizeMode="cover"
                  />
                  <Image
                    source={TC_CARD_STAR}
                    style={[styles.miniCardImg, { marginLeft: -12, transform: [{ rotate: '16deg' }] }]}
                    resizeMode="cover"
                  />
                </View>
              </View>
            </Pressable>

            {/* MAIN GAME 2: Who's The Spy (opens Word / Wordless + Unranked / Ranked selector) */}
            <Pressable
              onPress={onOpenModeSelect}
              disabled={isJoining}
              accessibilityRole="button"
              accessibilityLabel="Open Who's The Spy mode selector"
              style={({ pressed }) => [
                styles.framedBanner,
                Shadows.hero,
                { opacity: isJoining ? 0.7 : pressed ? 0.94 : 1 },
              ]}
            >
              <Image source={HERO_SPY_BANNER} style={styles.bannerImg} resizeMode="cover" />
              <LinearGradient
                colors={['rgba(13,71,161,0.72)', 'rgba(13,71,161,0.18)']}
                start={{ x: 0, y: 0.5 }}
                end={{ x: 0.75, y: 0.5 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.bannerTextWrap}>
                <View style={styles.liveChip}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveChipText}>{spyGame.badge}</Text>
                </View>
                <Text style={styles.heroTitle}>{spyGame.title}</Text>
                <Text style={styles.heroSub}>{spyGame.subtitle}</Text>
              </View>
            </Pressable>

            {/* Compact Two-Column Room Action Buttons */}
            <View style={styles.twoCol}>
              <Pressable
                onPress={openJoinModal}
                disabled={isJoining}
                style={({ pressed }) => [styles.roomPillOuter, Shadows.button, { opacity: pressed ? 0.9 : 1 }]}
              >
                <LinearGradient colors={['#60A5FA', '#2563EB']} style={styles.roomPillInner}>
                  <Ionicons name="search" size={20} color="#FEF08A" />
                  <Text style={styles.roomPillText}>Search Room</Text>
                </LinearGradient>
              </Pressable>

              <Pressable
                onPress={() => setCreateVisible(true)}
                disabled={isJoining}
                style={({ pressed }) => [styles.roomPillOuter, Shadows.button, { opacity: pressed ? 0.9 : 1 }]}
              >
                <LinearGradient colors={['#4ADE80', '#16A34A']} style={styles.roomPillInner}>
                  <Ionicons name="add-circle" size={20} color="#FFFFFF" />
                  <Text style={styles.roomPillText}>Create Room</Text>
                </LinearGradient>
              </Pressable>
            </View>

            {/* 3D Flagship Mode Launcher: Hide and Seek (zero fake/unplayable games) */}
            {onOpenHideAndSeek ? (
              <Pressable
                onPress={onOpenHideAndSeek}
                disabled={isJoining}
                accessibilityRole="button"
                accessibilityLabel="Open 3D Hide and Seek"
                style={({ pressed }) => [
                  styles.framedBanner,
                  styles.hideSeekBorder,
                  Shadows.hero,
                  { opacity: isJoining ? 0.7 : pressed ? 0.94 : 1 },
                ]}
              >
                <Image source={HS_HUB_BANNER} style={styles.bannerImg} resizeMode="cover" />
                <LinearGradient
                  colors={['rgba(19,43,50,0.9)', 'rgba(19,43,50,0.42)', 'rgba(236,72,153,0.18)']}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.bannerTextWrap}>
                  <View style={styles.hsChip}>
                    <Ionicons name="cube" size={11} color="#FFFFFF" />
                    <Text style={styles.hsChipText}>{HIDE_AND_SEEK_HUB_ENTRY.badge}</Text>
                  </View>
                  <Text style={styles.heroTitle}>{HIDE_AND_SEEK_HUB_ENTRY.title}</Text>
                  <Text style={styles.hsSub}>{HIDE_AND_SEEK_HUB_ENTRY.subtitle}</Text>
                </View>
              </Pressable>
            ) : null}

            {/* Real Playable Mode: Guess My Drawing (Draw & Guess — fresh green theme, no mic clutter) */}
            {onOpenGuessDrawing ? (
              <Pressable
                onPress={onOpenGuessDrawing}
                disabled={isJoining}
                accessibilityRole="button"
                accessibilityLabel="Open Guess My Drawing"
                style={({ pressed }) => [
                  styles.framedBanner,
                  styles.gdBorder,
                  Shadows.hero,
                  { opacity: isJoining ? 0.7 : pressed ? 0.94 : 1 },
                ]}
              >
                <LinearGradient
                  colors={['#7AD05B', '#52A838']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
                {/* Soft top glossy specular band matching illustrated party-game banners */}
                <LinearGradient
                  colors={['rgba(255,255,255,0.28)', 'rgba(255,255,255,0)']}
                  style={styles.gdGlossBand}
                />
                {/* Crisp layered rainbow vector arc behind right badge */}
                <View pointerEvents="none" style={styles.gdRainbowWrap}>
                  <View style={[styles.gdArc, { width: 126, height: 126, borderRadius: 63, borderColor: 'rgba(239,68,68,0.28)' }]} />
                  <View style={[styles.gdArc, { width: 106, height: 106, borderRadius: 53, borderColor: 'rgba(250,204,21,0.34)' }]} />
                  <View style={[styles.gdArc, { width: 86, height: 86, borderRadius: 43, borderColor: 'rgba(56,189,248,0.34)' }]} />
                </View>
                <View style={styles.gdRow}>
                  <View style={styles.bannerTextWrap}>
                    <View style={styles.gdChip}>
                      <Ionicons name="brush" size={11} color="#451A03" />
                      <Text style={styles.gdChipText}>{GUESS_DRAWING_HUB_ENTRY.badge}</Text>
                    </View>
                    <Text style={styles.heroTitle}>{GUESS_DRAWING_HUB_ENTRY.title}</Text>
                    <Text style={styles.gdSub}>{GUESS_DRAWING_HUB_ENTRY.subtitle}</Text>
                  </View>
                  <View style={styles.gdBadgeCluster}>
                    <View style={styles.gdEaselBadge}>
                      <Ionicons name="color-palette" size={30} color="#E86A58" />
                    </View>
                    <View style={styles.gdPencilChip}>
                      <Ionicons name="pencil" size={13} color="#92400E" />
                    </View>
                  </View>
                </View>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>

        {/* Persistent 24/7 Banner Ad Slot */}
        <View style={styles.adWrap}>
          <BannerAdSlot unitId={adConfig.bannerUnitId} isTestMode={adConfig.isTestMode} />
        </View>

        {/* Minimal Real Bottom Nav Bar */}
        <View style={styles.bottomNav}>
          <NavTab label="Home" icon="home" active onPress={() => undefined} />
          <NavTab label="Voice Room" icon="mic" onPress={onOpenVoiceRoomsHub} />
          <NavTab
            label="Friends"
            icon="people"
            onPress={() => {
              onClearFriendsFeedback();
              setFriendsVisible(true);
            }}
          />
          <NavTab label="Profile" icon="person" onPress={() => setProfileVisible(true)} />
        </View>
      </View>

      {/* Modals */}
      <EconomyDrawerModal
        visible={economyVisible}
        initialTab={economyTab}
        wallet={wallet}
        catalog={catalog}
        isDailyClaimed={isDailyClaimed}
        isAdLoading={isAdLoading}
        adStreakCount={adStreakCount}
        adWaitSecondsLeft={adWaitSecondsLeft}
        isAdOnStreakCooldown={isAdOnStreakCooldown}
        nextAdRewardCoins={nextAdRewardCoins}
        feedback={walletFeedback}
        onClearFeedback={onClearWalletFeedback}
        onClose={() => setEconomyVisible(false)}
        onClaimDaily={onDailyCheckIn}
        onWatchRewardedAd={onWatchRewardedAd}
        onPurchaseItem={onPurchaseItem}
        onEquipItem={onEquipItem}
      />

      <DailyTasksModal
        visible={tasksVisible}
        tasks={tasks}
        milestones={milestones}
        counters={taskCounters}
        activeness={activeness}
        claimedTaskIds={claimedTaskIds}
        claimedMilestones={claimedMilestones}
        feedback={tasksFeedback}
        onClearFeedback={onClearTasksFeedback}
        onClose={() => setTasksVisible(false)}
        onClaimTask={onClaimTask}
        onClaimMilestone={onClaimMilestone}
        onClaimAll={onClaimAllTasks}
      />

      <SubmitWordsModal
        visible={submitWordsVisible}
        submissions={wordSubmissions}
        onClose={() => setSubmitWordsVisible(false)}
        onSubmit={onSubmitWordPair}
      />

      <RankingModal
        visible={rankingVisible}
        entries={leaderboard}
        equippedFrameId={wallet.equippedFrameId}
        equippedNameStyleId={wallet.equippedNameStyleId}
        equippedTitleId={wallet.equippedTitleId}
        onClose={() => setRankingVisible(false)}
      />

      <CreateRoomModal
        visible={createVisible}
        isBusy={isJoining}
        onClose={() => setCreateVisible(false)}
        onCreate={(opts) => {
          setCreateVisible(false);
          onCreateCustomRoom(opts);
        }}
      />

      <JoinCodeModal
        visible={joinVisible}
        isBusy={isJoining}
        activeRooms={activeRooms}
        onClose={() => setJoinVisible(false)}
        onJoin={async (code) => {
          const res = await onJoinByCode(code);
          if (res.ok) setJoinVisible(false);
          return res;
        }}
      />

      <ProfileModal
        visible={profileVisible}
        player={player}
        ownedAvatarIds={wallet.ownedAvatarIds}
        onClose={() => setProfileVisible(false)}
        onSave={onSaveProfile}
        onPickImageHook={onPickAvatarImageHook}
        onDeleteAccount={onDeleteAccount}
        onSignOut={onSignOut}
      />

      <FriendsModal
        visible={friendsVisible}
        friends={friends}
        suggested={suggestedFriends}
        currentRoomCode={null}
        feedback={friendsFeedback}
        onClearFeedback={onClearFriendsFeedback}
        onClose={() => setFriendsVisible(false)}
        onAddFriend={onAddFriend}
        onRemoveFriend={onRemoveFriend}
        onInviteFriend={onInviteFriend}
        onJoinFriendRoom={(code) => {
          setFriendsVisible(false);
          void onJoinByCode(code);
        }}
      />
    </SafeAreaView>
  );
}

function MedallionTile({
  label,
  colors,
  icon,
  showCrown = false,
  showDot = false,
  onPress,
}: {
  label: string;
  colors: readonly [string, string];
  icon: keyof typeof Ionicons.glyphMap;
  showCrown?: boolean;
  showDot?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.medallionWrap, { opacity: pressed ? 0.86 : 1 }]}
    >
      <View style={[styles.medallionGoldRing, Shadows.floating]}>
        <LinearGradient colors={colors} style={styles.medallionInner}>
          <Ionicons name={icon} size={28} color="#FFFFFF" />
        </LinearGradient>
        {showCrown ? (
          <View style={styles.crownPin}>
            <Ionicons name="star" size={11} color="#78350F" />
          </View>
        ) : null}
        {showDot ? <View style={styles.redDot} /> : null}
      </View>
      <Text style={styles.medallionLabel}>{label}</Text>
    </Pressable>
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
      <Ionicons
        name={active ? icon : (`${icon}-outline` as keyof typeof Ionicons.glyphMap)}
        size={22}
        color={active ? '#1D4ED8' : '#64748B'}
      />
      <Text style={[styles.navLabel, active && { color: '#1D4ED8' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFF9EC',
  },
  container: {
    flex: 1,
    backgroundColor: '#FFF9EC',
  },
  scrollContent: {
    paddingBottom: Spacing.md,
  },
  headerBg: {
    width: '100%',
    height: 146,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  avatarRing: {
    borderRadius: 26,
    borderWidth: 2.5,
    borderColor: '#FACC15',
    padding: 1,
    backgroundColor: '#FFFFFF',
  },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    paddingLeft: 5,
    paddingRight: 4,
    paddingVertical: 4,
  },
  coinDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FACC15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinValue: {
    color: '#451A03',
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 2,
  },
  coinPlus: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F97316',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRightIcons: {
    flexDirection: 'row',
    gap: 6,
  },
  topCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminBtn: {
    backgroundColor: '#FEF08A',
    borderColor: '#D97706',
  },
  adminWelcomeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  adminIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminWelcomeTitle: { color: '#78350F', fontSize: 13.5, fontWeight: '900' },
  adminWelcomeSub: { color: '#92400E', fontSize: 11, fontWeight: '600' },
  adminOpenPill: {
    backgroundColor: '#D97706',
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  adminOpenText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' },
  eventDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  headerCurve: {
    height: 28,
    backgroundColor: '#FFF9EC',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  medallionRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: -46,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  medallionWrap: {
    alignItems: 'center',
    gap: 4,
    minWidth: 80,
  },
  medallionGoldRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: '#FACC15',
    borderWidth: 2,
    borderColor: '#B45309',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medallionInner: {
    width: '100%',
    height: '100%',
    borderRadius: 28,
    borderWidth: 2,
    borderColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crownPin: {
    position: 'absolute',
    top: -6,
    left: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FDE047',
    borderWidth: 1.5,
    borderColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
  },
  redDot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  medallionLabel: {
    color: '#1E293B',
    fontSize: 12.5,
    fontWeight: '900',
  },
  body: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm + 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    color: '#1E1B4B',
    fontSize: 22,
    fontWeight: '900',
  },
  gameRoomPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
  gameRoomText: {
    color: '#1E293B',
    fontSize: 12.5,
    fontWeight: '800',
  },
  framedBanner: {
    width: '100%',
    height: 108,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#F5D08A',
    overflow: 'hidden',
    backgroundColor: '#1554C4',
    justifyContent: 'center',
  },
  rankedBorder: {
    height: 92,
    borderColor: '#FCD34D',
    backgroundColor: '#D97706',
  },
  tavernBannerBorder: {
    height: 120,
    borderColor: '#F59E0B',
    backgroundColor: '#2A1E17',
  },
  hideSeekBorder: {
    height: 98,
    borderColor: '#EC4899',
    backgroundColor: '#1E2D32',
    marginTop: 2,
  },
  hsChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EC4899',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 2,
  },
  hsChipText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  hsSub: {
    color: '#FBCFE8',
    fontSize: 11.5,
    fontWeight: '700',
  },
  gdBorder: {
    height: 94,
    borderColor: '#FFF3CC',
    backgroundColor: '#5BB040',
    marginTop: 2,
  },
  gdGlossBand: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 36,
  },
  gdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: Spacing.md,
  },
  gdChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF3CC',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 2,
  },
  gdChipText: {
    color: '#451A03',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  gdSub: {
    color: '#ECFDF5',
    fontSize: 11.5,
    fontWeight: '700',
  },
  gdRainbowWrap: {
    position: 'absolute',
    right: -12,
    bottom: -36,
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gdArc: {
    position: 'absolute',
    borderWidth: 6,
  },
  gdBadgeCluster: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  gdEaselBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: '#FFF8DC',
    borderWidth: 2.5,
    borderColor: '#F59E0B',
    borderBottomWidth: 4,
    borderBottomColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-6deg' }],
  },
  gdPencilChip: {
    position: 'absolute',
    bottom: -4,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FDE047',
    borderWidth: 1.5,
    borderColor: '#B45309',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '14deg' }],
  },
  tavernCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: Spacing.md,
  },
  tavernChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FDE047',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 4,
  },
  tavernChipText: {
    color: '#451A03',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  tavernTitle: {
    color: '#FFFBEB',
    fontSize: 23,
    fontWeight: '900',
  },
  tavernSub: {
    color: '#FDE68A',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  tavernMiniCards: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 4,
  },
  miniCardImg: {
    width: 38,
    height: 54,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
  },
  bannerImg: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  bannerTextWrap: {
    paddingHorizontal: Spacing.lg,
    maxWidth: '66%',
    gap: 2,
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: 'rgba(15,23,42,0.4)',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4ADE80',
  },
  liveChipText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    textShadowColor: 'rgba(10,28,80,0.65)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 4,
  },
  heroSub: {
    color: '#E0F2FE',
    fontSize: 11.5,
    fontWeight: '800',
  },
  newPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FACC15',
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: '#B45309',
    paddingHorizontal: 7,
    paddingVertical: 1,
    marginBottom: 2,
  },
  newPillText: {
    color: '#451A03',
    fontSize: 9,
    fontWeight: '900',
  },
  rankedTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    textShadowColor: 'rgba(120,53,15,0.6)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 3,
  },
  rankedSub: {
    color: '#FEF3C7',
    fontSize: 11.5,
    fontWeight: '800',
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.sm + 2,
  },
  halfCard: {
    flex: 1,
    height: 102,
    borderRadius: 18,
    borderWidth: 2.5,
    borderColor: '#F5D08A',
    overflow: 'hidden',
    justifyContent: 'center',
    backgroundColor: '#EF4444',
  },
  halfShopBorder: {
    borderColor: '#93C5FD',
    backgroundColor: '#0284C7',
  },
  halfCardImg: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  shopIconBg: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  halfCardText: {
    paddingHorizontal: 11,
    maxWidth: '72%',
    gap: 2,
  },
  halfTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    lineHeight: 18,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  halfSub: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 10,
    fontWeight: '700',
  },
  roomPillOuter: {
    flex: 1,
    borderRadius: Radii.pill,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    borderBottomWidth: 4,
    borderBottomColor: '#1E3A8A',
    overflow: 'hidden',
  },
  roomPillInner: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  roomPillText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  errorText: { flex: 1, color: Colors.dangerDark },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  toastSuccess: { backgroundColor: Colors.successSoft },
  toastError: { backgroundColor: Colors.dangerSoft },
  dismiss: { color: Colors.textPrimary, fontWeight: '900' },
  adWrap: {
    paddingHorizontal: Spacing.md,
    paddingTop: 4,
    paddingBottom: 2,
    backgroundColor: '#FFF9EC',
  },
  bottomNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
    paddingVertical: 6,
    minHeight: TouchTarget.control,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minWidth: 64,
  },
  navLabel: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '800',
  },
});
