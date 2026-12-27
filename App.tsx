import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { OtaUpdateBanner } from '@/components/ui/OtaUpdateBanner';
import { isAdminUser } from '@/config';
import {
  useDailyTasks,
  useFriends,
  useGameController,
  useHangoutRooms,
  useOtaUpdates,
  useWallet,
} from '@/hooks';
import { HangoutRoomScreen } from '@/screens/HangoutRoomScreen';
import { GuessMyDrawingScreen } from '@/screens/GuessMyDrawingScreen';
import { HideAndSeekScreen } from '@/screens/HideAndSeekScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { LoginScreen } from '@/screens/LoginScreen';
import { ModeSelectScreen } from '@/screens/ModeSelectScreen';
import { TrickstersCafeScreen } from '@/screens/TrickstersCafeScreen';
import { VoiceRoomScreen } from '@/screens/VoiceRoomScreen';
import { VoiceRoomsHubScreen } from '@/screens/VoiceRoomsHubScreen';
import {
  shouldPromptRejoinRoom,
  type ActiveMatchSession,
} from '@/domain/matchPresence';
import {
  AdminConsoleModal,
  CreateRoomModal,
  EconomyDrawerModal,
  FriendsModal,
  InsufficientCoinsModal,
  JoinCodeModal,
  ProfileModal,
  RejoinMatchModal,
  SubmitWordsModal,
  WelcomeScreenModal,
} from '@/components/modals';
import { stopAllGameAudio } from '@/services/audio/stopAllGameAudio';
import { bootstrapProductionDrivers } from '@/services/bootstrapProduction';
import { resolveStartupRoute } from '@/services/firebase';
import { services } from '@/services/ServiceContainer';
import { restorePortraitOrientation } from '@/services/tricksters/trickstersOrientation';
import {
  clearActiveMatchSession,
  hasSeenInstallWelcome,
  loadActiveMatchSession,
  markInstallWelcomeSeen,
} from '@/services/storage/sessionStorage';
import type { PlayerProfile, ProfileUpdateInput, StakeTier } from '@/types';

// Wire real Firebase Auth/Firestore, LiveKit Voice, and AdMob native drivers
// when EXPO_PUBLIC_USE_MOCK_SERVICES=false (no-op in Jest/Expo mock mode).
bootstrapProductionDrivers();

function SpyVoiceApp() {
  const [player, setPlayer] = useState<PlayerProfile | null>(() =>
    services.auth.getCurrentPlayer(),
  );
  const [isRestoringSession, setIsRestoringSession] = useState(
    () => !services.auth.getCurrentPlayer(),
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showModeSelect, setShowModeSelect] = useState(false);
  const [showTrickstersCafe, setShowTrickstersCafe] = useState(false);
  const [trickstersRejoinRoomId, setTrickstersRejoinRoomId] = useState<string | null>(null);
  const [showHideAndSeek, setShowHideAndSeek] = useState(false);
  const [hideAndSeekRejoinRoomId, setHideAndSeekRejoinRoomId] = useState<string | null>(null);
  const [showGuessDrawing, setShowGuessDrawing] = useState(false);
  const [guessDrawingRejoinRoomId, setGuessDrawingRejoinRoomId] = useState<string | null>(null);
  const [pendingRejoin, setPendingRejoin] = useState<ActiveMatchSession | null>(null);
  const [rejoinBusy, setRejoinBusy] = useState(false);
  const [rejoinChecked, setRejoinChecked] = useState(false);
  const [showVoiceRoomsHub, setShowVoiceRoomsHub] = useState(false);
  const [hubFriendsVisible, setHubFriendsVisible] = useState(false);
  const [hubProfileVisible, setHubProfileVisible] = useState(false);
  const [modeCreateVisible, setModeCreateVisible] = useState(false);
  const [modeJoinVisible, setModeJoinVisible] = useState(false);
  const [modeSubmitVisible, setModeSubmitVisible] = useState(false);
  const [modeEconomyVisible, setModeEconomyVisible] = useState(false);
  const [openEconomyTrigger, setOpenEconomyTrigger] = useState(0);
  const [showWelcomeScreen, setShowWelcomeScreen] = useState(false);
  const [welcomeCheckedThisMount, setWelcomeCheckedThisMount] = useState(false);
  const [adminConsoleVisible, setAdminConsoleVisible] = useState(false);
  const [adminWelcomeDismissed, setAdminWelcomeDismissed] = useState(false);

  const isAdmin = isAdminUser(player);
  const ota = useOtaUpdates();

  useEffect(() => {
    let active = true;
    const unsub = services.auth.subscribe((next) => {
      if (active) setPlayer(next);
    });
    // Restore persisted device session (Firebase Auth AsyncStorage persistence / cached profile)
    const restore = services.auth.restoreSession?.();
    if (restore) {
      void restore.finally(() => {
        if (active) setIsRestoringSession(false);
      });
    } else {
      setIsRestoringSession(false);
    }
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Per-install Welcome screen: shown ONCE on the first successful login in a fresh
  // install regardless of whether the account ID is new or returning. Never cleared on sign-out.
  useEffect(() => {
    if (isRestoringSession || !player || welcomeCheckedThisMount) return;
    let active = true;
    void hasSeenInstallWelcome().then((seen) => {
      if (!active) return;
      setWelcomeCheckedThisMount(true);
      if (!seen) {
        setShowWelcomeScreen(true);
        void markInstallWelcomeSeen();
      }
    });
    return () => {
      active = false;
    };
  }, [isRestoringSession, player, welcomeCheckedThisMount]);

  // Hydrate approved live_words into the game engine & preload rewarded ads on foreground resume
  const syncLiveWordsIntoEngine = useCallback(() => {
    if (!services.submissions.hydrateLiveWords) return;
    void services.submissions.hydrateLiveWords().then((words) => {
      services.engine.setExtraWordPairs?.(words);
    });
  }, []);

  useEffect(() => {
    if (!player) return;
    syncLiveWordsIntoEngine();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void services.ads.preloadRewardedAd?.();
      }
    });
    return () => sub.remove();
  }, [player, syncLiveWordsIntoEngine]);

  // Only request UMP consent & preload rewarded ads AFTER sign-in / session restore
  // and the one-time install Welcome screen settle so popups never stack.
  useEffect(() => {
    if (isRestoringSession || !player || !welcomeCheckedThisMount || showWelcomeScreen) return;
    void services.ads.requestConsentIfRequired();
  }, [isRestoringSession, player, showWelcomeScreen, welcomeCheckedThisMount]);

  const walletState = useWallet(player);
  const friendsState = useFriends(player);
  const tasksState = useDailyTasks(player?.level ?? 1);
  const game = useGameController(
    player,
    walletState.wallet.equippedAvatarId,
    walletState.wallet.equippedBadgeId,
    tasksState.recordRoundCompleted,
  );
  const hangout = useHangoutRooms(
    player,
    walletState.wallet.equippedAvatarId,
    walletState.wallet.equippedBadgeId,
  );

  // Handle Android hardware Back cleanly on hub/mode sub-screens
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (game.room || hangout.activeRoom) return false;
      if (showGuessDrawing) {
        stopAllGameAudio();
        void restorePortraitOrientation();
        setShowGuessDrawing(false);
        return true;
      }
      if (showHideAndSeek) {
        stopAllGameAudio();
        void restorePortraitOrientation();
        setShowHideAndSeek(false);
        return true;
      }
      if (showTrickstersCafe) {
        stopAllGameAudio();
        void restorePortraitOrientation();
        setShowTrickstersCafe(false);
        return true;
      }
      if (showModeSelect) {
        setShowModeSelect(false);
        return true;
      }
      if (showVoiceRoomsHub) {
        setShowVoiceRoomsHub(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [game.room, hangout.activeRoom, showGuessDrawing, showHideAndSeek, showModeSelect, showTrickstersCafe, showVoiceRoomsHub]);

  const handleGuestLogin = useCallback(async (preferredName?: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await services.auth.signInGuest(preferredName);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in as guest.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleGoogleLogin = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await services.auth.signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handlePhoneOtpLogin = useCallback(async (phone: string, otp: string) => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await services.auth.signInWithPhoneOtp(phone, otp);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Phone/OTP sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSaveProfile = useCallback(async (patch: ProfileUpdateInput) => {
    const res = await services.auth.updateProfile(patch);
    if (res.ok && res.profile?.avatarId) {
      await services.economy.equipCosmetic(res.profile.avatarId);
    }
    return { ok: res.ok, errorMessage: res.errorMessage };
  }, []);

  const handleAddFriend = useCallback(
    (tag: string) => {
      void friendsState.addFriendByTag(tag).then((res) => {
        if (res.ok) tasksState.recordFriendAction();
      });
    },
    [friendsState, tasksState],
  );

  const handleInviteFriend = useCallback(
    (id: string, code: string) => {
      void friendsState.inviteFriend(id, code).then((res) => {
        if (res.ok) tasksState.recordFriendAction();
      });
    },
    [friendsState, tasksState],
  );

  // Check on reopen whether this player still holds a seat in an active Spy, Tricksters, or Hide and Seek match
  useEffect(() => {
    if (
      isRestoringSession ||
      !player ||
      rejoinChecked ||
      game.room ||
      showTrickstersCafe ||
      showHideAndSeek ||
      showGuessDrawing
    ) {
      return;
    }
    let active = true;
    void (async () => {
      const saved = await loadActiveMatchSession();
      if (!active) return;
      setRejoinChecked(true);
      if (!saved || saved.playerId !== player.id) {
        if (saved) await clearActiveMatchSession();
        return;
      }
      const remote =
        saved.game === 'spy'
          ? await services.room.fetchRoomForRejoin?.(saved.roomId)
          : saved.game === 'tricksters'
            ? await services.tricksters?.fetchRoomForRejoin?.(saved.roomId)
            : saved.game === 'hide_and_seek'
              ? await services.hideAndSeek?.fetchRoomForRejoin?.(saved.roomId)
              : await services.guessDrawing?.fetchRoomForRejoin?.(saved.roomId);
      if (!active) return;
      if (shouldPromptRejoinRoom(saved, remote ?? null)) {
        setPendingRejoin(saved);
      } else {
        await clearActiveMatchSession();
      }
    })();
    return () => {
      active = false;
    };
  }, [game.room, isRestoringSession, player, rejoinChecked, showGuessDrawing, showHideAndSeek, showTrickstersCafe]);

  const handleConfirmRejoin = useCallback(async () => {
    if (!pendingRejoin) return;
    setRejoinBusy(true);
    try {
      if (pendingRejoin.game === 'tricksters') {
        setTrickstersRejoinRoomId(pendingRejoin.roomId);
        setShowTrickstersCafe(true);
        setPendingRejoin(null);
      } else if (pendingRejoin.game === 'hide_and_seek') {
        setHideAndSeekRejoinRoomId(pendingRejoin.roomId);
        setShowHideAndSeek(true);
        setPendingRejoin(null);
      } else if (pendingRejoin.game === 'guess_drawing') {
        setGuessDrawingRejoinRoomId(pendingRejoin.roomId);
        setShowGuessDrawing(true);
        setPendingRejoin(null);
      } else {
        const ok = await game.rejoinActiveRoom(pendingRejoin.roomId);
        if (ok) {
          setPendingRejoin(null);
        } else {
          await clearActiveMatchSession();
          setPendingRejoin(null);
        }
      }
    } finally {
      setRejoinBusy(false);
    }
  }, [game, pendingRejoin]);

  const handleDeclineRejoin = useCallback(async () => {
    if (!pendingRejoin) return;
    setRejoinBusy(true);
    try {
      if (pendingRejoin.game === 'tricksters') {
        await services.tricksters?.leaveRoom(pendingRejoin.roomId, pendingRejoin.playerId);
      } else if (pendingRejoin.game === 'hide_and_seek') {
        await services.hideAndSeek?.leaveRoom(pendingRejoin.roomId, pendingRejoin.playerId);
      } else if (pendingRejoin.game === 'guess_drawing') {
        await services.guessDrawing?.leaveRoom(pendingRejoin.roomId, pendingRejoin.playerId);
      } else {
        await services.room.leaveRoom(pendingRejoin.roomId, pendingRejoin.playerId);
      }
      await clearActiveMatchSession();
      setPendingRejoin(null);
    } finally {
      setRejoinBusy(false);
    }
  }, [pendingRejoin]);

  const handleSignOut = useCallback(async () => {
    stopAllGameAudio();
    void restorePortraitOrientation();
    if (hangout.activeRoom) {
      await hangout.leaveRoom();
    }
    if (game.room) {
      await game.leaveRoom();
    }
    setShowModeSelect(false);
    setShowTrickstersCafe(false);
    setTrickstersRejoinRoomId(null);
    setShowHideAndSeek(false);
    setHideAndSeekRejoinRoomId(null);
    setShowGuessDrawing(false);
    setGuessDrawingRejoinRoomId(null);
    setPendingRejoin(null);
    setRejoinChecked(false);
    setShowVoiceRoomsHub(false);
    setAdminConsoleVisible(false);
    setAdminWelcomeDismissed(false);
    await clearActiveMatchSession();
    await services.auth.signOut();
  }, [game, hangout]);

  const handleDeleteAccount = useCallback(async () => {
    stopAllGameAudio();
    void restorePortraitOrientation();
    if (hangout.activeRoom) {
      await hangout.leaveRoom();
    }
    if (game.room) {
      await game.leaveRoom();
    }
    setShowModeSelect(false);
    setShowTrickstersCafe(false);
    setTrickstersRejoinRoomId(null);
    setShowHideAndSeek(false);
    setHideAndSeekRejoinRoomId(null);
    setShowGuessDrawing(false);
    setGuessDrawingRejoinRoomId(null);
    setPendingRejoin(null);
    setRejoinChecked(false);
    setShowVoiceRoomsHub(false);
    await clearActiveMatchSession();
    await services.auth.deleteAccount();
  }, [game, hangout]);

  const handleStartWithStake = useCallback(
    (isWordlessSpy: boolean, stake: StakeTier) => {
      setShowModeSelect(false);
      void game.enterRoom({
        mode: stake === 'ranked' ? 'ranked' : 'quick',
        stake,
        isWordlessSpy,
        isPrivate: false,
        targetPlayerCount: 6,
      });
    },
    [game],
  );

  const renderInsufficientCoinsModal = () => (
    <InsufficientCoinsModal
      visible={game.insufficientCoinsPrompt !== null}
      label={game.insufficientCoinsPrompt?.label ?? 'this match'}
      currentBalance={walletState.wallet.balance}
      requiredCoins={game.insufficientCoinsPrompt?.requiredCoins ?? 0}
      nextAdRewardCoins={walletState.nextAdRewardCoins}
      isAdLoading={walletState.isAdLoading}
      adWaitSecondsLeft={walletState.adWaitSecondsLeft}
      feedback={walletState.feedback}
      onWatchAd={() => {
        void walletState.watchRewardedAd();
      }}
      onOpenFreeCoins={() => {
        game.clearInsufficientCoinsPrompt();
        if (game.room) {
          void game.leaveRoom().then(() => {
            setShowModeSelect(false);
            setShowVoiceRoomsHub(false);
            setOpenEconomyTrigger((n) => n + 1);
          });
          return;
        }
        setShowModeSelect(false);
        setShowVoiceRoomsHub(false);
        setOpenEconomyTrigger((n) => n + 1);
      }}
      onClose={() => {
        walletState.clearFeedback();
        game.clearInsufficientCoinsPrompt();
      }}
    />
  );

  const startupRoute = resolveStartupRoute(isRestoringSession, Boolean(player));

  let activeScreen: React.ReactNode;

  if (startupRoute === 'loading') {
    activeScreen = (
      <View
        style={{
          flex: 1,
          backgroundColor: '#113A92',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <StatusBar style="light" />
        <ActivityIndicator size="large" color="#FDE047" />
      </View>
    );
  } else if (startupRoute === 'login' || !player) {
    activeScreen = (
      <>
        <StatusBar style="light" />
        <LoginScreen
          isLoading={authLoading}
          errorMessage={authError}
          onClearError={() => setAuthError(null)}
          onGuestLogin={(name) => {
            void handleGuestLogin(name);
          }}
          onGoogleLogin={() => {
            void handleGoogleLogin();
          }}
          onPhoneOtpLogin={(phone, otp) => {
            void handlePhoneOtpLogin(phone, otp);
          }}
        />
      </>
    );
  } else if (game.room) {
    activeScreen = (
      <>
        <StatusBar style="light" />
        <VoiceRoomScreen
          player={player}
          room={game.room}
          privateState={game.privateState}
          voice={game.voice}
          coinBalance={walletState.wallet.balance}
          equippedFrameId={walletState.wallet.equippedFrameId}
          entryEffectId={walletState.wallet.equippedEntryEffectId}
          chatBubbleId={walletState.wallet.equippedChatBubbleId}
          emojiPackIds={walletState.wallet.ownedEmojiPackIds}
          nameStyleId={walletState.wallet.equippedNameStyleId}
          bannerId={walletState.wallet.equippedBannerId}
          titleId={walletState.wallet.equippedTitleId}
          honorToast={game.honorToast}
          friends={friendsState.friends}
          suggestedFriends={friendsState.suggested}
          friendsFeedback={friendsState.feedback}
          levelUpFeedback={game.levelUpFeedback}
          selectedCategory={game.selectedCategory}
          selectedVoteTargetId={game.selectedVoteTargetId}
          isTransitioning={game.isTransitioning}
          isInterstitialShowing={game.isInterstitialShowing}
          autoStartCountdown={game.autoStartCountdown}
          isVoiceReconnecting={game.isVoiceReconnecting}
          wordSubmissions={tasksState.submissions}
          onSubmitWordPair={(cat, v, s) => tasksState.submitWordPair(cat, v, s, player.id)}
          errorMessage={game.errorMessage}
          onClearError={game.clearError}
          onClearFriendsFeedback={friendsState.clearFeedback}
          onLeaveRoom={(applyExitPenalty) => {
            void game.leaveRoom({ applyExitPenalty });
          }}
          onReadyToggle={game.toggleReadyAndMaybeStart}
          onVoteCategory={game.voteCategory}
          onContinueFromWordReveal={game.skipWordReveal}
          onDoneSpeakingNextTurn={game.doneSpeakingNextTurn}
          onSelectVoteTarget={game.selectVoteTarget}
          onConfirmVote={game.confirmPlayerVote}
          onPlayNextRound={game.playNextRound}
          onJoinAnotherRoom={() => {
            void game.joinAnotherRoom();
          }}
          onEarnCoinsFromResults={() => {
            void game.leaveRoom().then(() => {
              setShowModeSelect(false);
              setShowVoiceRoomsHub(false);
              setOpenEconomyTrigger((n) => n + 1);
            });
          }}
          onReturnToLobby={game.returnToLobbyFromResults}
          onRetryMicPermission={game.retryMicPermission}
          onAddFriend={handleAddFriend}
          onRemoveFriend={(id) => {
            void friendsState.removeFriend(id);
          }}
          onInviteFriend={handleInviteFriend}
          onJoinFriendRoom={(code) => {
            void game.leaveRoom().then(() => game.joinByCode(code));
          }}
          onToggleMic={() => {
            void game.toggleMic();
          }}
          onToggleSpeaker={() => {
            void game.toggleSpeaker();
          }}
          onSendChat={game.sendRoomChat}
        />
        {renderInsufficientCoinsModal()}
      </>
    );
  } else if (hangout.activeRoom) {
    activeScreen = (
      <>
        <StatusBar style="light" />
        <HangoutRoomScreen
          player={player}
          room={hangout.activeRoom}
          voice={hangout.voice}
          isVoiceReconnecting={hangout.isVoiceReconnecting}
          errorMessage={hangout.errorMessage}
          onClearError={hangout.clearError}
          onLeave={() => {
            void hangout.leaveRoom();
          }}
          onToggleMic={() => {
            void hangout.toggleMic();
          }}
          onToggleSpeaker={() => {
            void hangout.toggleSpeaker();
          }}
          onSendMessage={hangout.sendMessage}
        />
      </>
    );
  } else if (showVoiceRoomsHub) {
    activeScreen = (
      <>
        <StatusBar style="light" />
        <VoiceRoomsHubScreen
          rooms={hangout.rooms}
          isBusy={hangout.isBusy}
          errorMessage={hangout.errorMessage}
          onClearError={hangout.clearError}
          onBackHome={() => setShowVoiceRoomsHub(false)}
          onCreateRoom={hangout.createRoom}
          onQuickJoin={hangout.quickJoin}
          onJoinRoom={hangout.joinRoom}
          onOpenFriends={() => {
            friendsState.clearFeedback();
            setHubFriendsVisible(true);
          }}
          onOpenProfile={() => setHubProfileVisible(true)}
        />

        <FriendsModal
          visible={hubFriendsVisible}
          friends={friendsState.friends}
          suggested={friendsState.suggested}
          currentRoomCode={null}
          feedback={friendsState.feedback}
          onClearFeedback={friendsState.clearFeedback}
          onClose={() => setHubFriendsVisible(false)}
          onAddFriend={handleAddFriend}
          onRemoveFriend={(id) => {
            void friendsState.removeFriend(id);
          }}
          onInviteFriend={handleInviteFriend}
          onJoinFriendRoom={(code) => {
            setHubFriendsVisible(false);
            setShowVoiceRoomsHub(false);
            void game.joinByCode(code);
          }}
        />

        <ProfileModal
          visible={hubProfileVisible}
          player={player}
          ownedAvatarIds={walletState.wallet.ownedAvatarIds}
          onClose={() => setHubProfileVisible(false)}
          onSave={handleSaveProfile}
          onPickImageHook={() => services.auth.pickAvatarImageHook()}
          onDeleteAccount={() => {
            void handleDeleteAccount();
          }}
          onSignOut={() => {
            void handleSignOut();
          }}
        />
      </>
    );
  } else if (showGuessDrawing) {
    activeScreen = (
      <>
        <StatusBar style="light" />
        <GuessMyDrawingScreen
          player={player}
          equippedAvatarId={walletState.wallet.equippedAvatarId}
          rejoinRoomId={guessDrawingRejoinRoomId}
          onRejoinHandled={() => setGuessDrawingRejoinRoomId(null)}
          onExitToHome={() => {
            stopAllGameAudio();
            void restorePortraitOrientation();
            setGuessDrawingRejoinRoomId(null);
            setShowGuessDrawing(false);
          }}
        />
      </>
    );
  } else if (showHideAndSeek) {
    activeScreen = (
      <>
        <StatusBar style="light" />
        <HideAndSeekScreen
          player={player}
          coinBalance={walletState.wallet.balance}
          equippedAvatarId={walletState.wallet.equippedAvatarId}
          rejoinRoomId={hideAndSeekRejoinRoomId}
          onRejoinHandled={() => setHideAndSeekRejoinRoomId(null)}
          onExitToHome={() => {
            stopAllGameAudio();
            void restorePortraitOrientation();
            setHideAndSeekRejoinRoomId(null);
            setShowHideAndSeek(false);
          }}
        />
      </>
    );
  } else if (showTrickstersCafe) {
    activeScreen = (
      <>
        <StatusBar style="light" />
        <TrickstersCafeScreen
          player={player}
          coinBalance={walletState.wallet.balance}
          equippedAvatarId={walletState.wallet.equippedAvatarId}
          rejoinRoomId={trickstersRejoinRoomId}
          onRejoinHandled={() => setTrickstersRejoinRoomId(null)}
          onExitToHome={() => {
            stopAllGameAudio();
            void restorePortraitOrientation();
            setTrickstersRejoinRoomId(null);
            setShowTrickstersCafe(false);
          }}
          onOpenEarnCoins={() => {
            stopAllGameAudio();
            void restorePortraitOrientation();
            setTrickstersRejoinRoomId(null);
            setShowTrickstersCafe(false);
            setOpenEconomyTrigger((n) => n + 1);
          }}
        />
      </>
    );
  } else if (showModeSelect) {
    activeScreen = (
      <>
        <StatusBar style="light" />
        <ModeSelectScreen
          coinBalance={walletState.wallet.balance}
          isJoining={game.isJoining}
          playerAvatarId={walletState.wallet.equippedAvatarId}
          playerDpUri={player.dpUri}
          onBack={() => setShowModeSelect(false)}
          onStartModeWithStake={handleStartWithStake}
          onEarnCoins={() => setModeEconomyVisible(true)}
          onOpenSearchRoom={() => {
            game.refreshActiveRooms();
            setModeJoinVisible(true);
          }}
          onOpenCreateRoom={() => setModeCreateVisible(true)}
          onOpenSubmitWords={() => setModeSubmitVisible(true)}
        />

        <CreateRoomModal
          visible={modeCreateVisible}
          isBusy={game.isJoining}
          onClose={() => setModeCreateVisible(false)}
          onCreate={(opts) => {
            setModeCreateVisible(false);
            setShowModeSelect(false);
            void game.enterRoom({
              mode: 'custom',
              isPrivate: opts.isPrivate,
              customCode: opts.customCode,
              targetPlayerCount: opts.targetPlayerCount,
            });
          }}
        />

        <JoinCodeModal
          visible={modeJoinVisible}
          isBusy={game.isJoining}
          activeRooms={game.activeRooms}
          onClose={() => setModeJoinVisible(false)}
          onJoin={async (code) => {
            const res = await game.joinByCode(code);
            if (res.ok) {
              setModeJoinVisible(false);
              setShowModeSelect(false);
            }
            return res;
          }}
        />

        <SubmitWordsModal
          visible={modeSubmitVisible}
          submissions={tasksState.submissions}
          onClose={() => setModeSubmitVisible(false)}
          onSubmit={(cat, v, s) => tasksState.submitWordPair(cat, v, s, player.id)}
        />

        <EconomyDrawerModal
          visible={modeEconomyVisible}
          initialTab="coins"
          wallet={walletState.wallet}
          catalog={walletState.catalog}
          isDailyClaimed={walletState.isDailyClaimed}
          isAdLoading={walletState.isAdLoading}
          adStreakCount={walletState.adStreakCount}
          adWaitSecondsLeft={walletState.adWaitSecondsLeft}
          isAdOnStreakCooldown={walletState.isAdOnStreakCooldown}
          nextAdRewardCoins={walletState.nextAdRewardCoins}
          feedback={walletState.feedback}
          onClearFeedback={walletState.clearFeedback}
          onClose={() => setModeEconomyVisible(false)}
          onClaimDaily={() => {
            void walletState.claimDailyCheckIn();
          }}
          onWatchRewardedAd={() => {
            void walletState.watchRewardedAd();
          }}
          onPurchaseItem={(id) => {
            void walletState.purchaseCosmetic(id);
          }}
          onEquipItem={(id) => {
            void walletState.equipCosmetic(id);
          }}
        />
        {renderInsufficientCoinsModal()}
      </>
    );
  } else {
    activeScreen = (
      <>
        <StatusBar style="dark" />
        <HomeScreen
        player={player}
        wallet={walletState.wallet}
        catalog={walletState.catalog}
        leaderboard={walletState.leaderboard}
        friends={friendsState.friends}
        suggestedFriends={friendsState.suggested}
        friendsFeedback={friendsState.feedback}
        activeRooms={game.activeRooms}
        isDailyClaimed={walletState.isDailyClaimed}
        isAdLoading={walletState.isAdLoading}
        adStreakCount={walletState.adStreakCount}
        adWaitSecondsLeft={walletState.adWaitSecondsLeft}
        isAdOnStreakCooldown={walletState.isAdOnStreakCooldown}
        nextAdRewardCoins={walletState.nextAdRewardCoins}
        isJoining={game.isJoining}
        walletFeedback={walletState.feedback}
        roomError={game.errorMessage}
        tasks={tasksState.tasks}
        milestones={tasksState.milestones}
        taskCounters={tasksState.counters}
        activeness={tasksState.activeness}
        claimedTaskIds={tasksState.claimedTaskIds}
        claimedMilestones={tasksState.claimedMilestones}
        hasClaimableTasks={tasksState.hasClaimableRewards}
        tasksFeedback={tasksState.feedback}
        wordSubmissions={tasksState.submissions}
        onClearTasksFeedback={tasksState.clearFeedback}
        onClaimTask={(taskId) => {
          void tasksState.claimTask(taskId);
        }}
        onClaimMilestone={(chest) => {
          void tasksState.claimMilestone(chest);
        }}
        onClaimAllTasks={() => {
          void tasksState.claimAll();
        }}
        onSubmitWordPair={(cat, v, s) => tasksState.submitWordPair(cat, v, s, player.id)}
        onClearWalletFeedback={walletState.clearFeedback}
        onClearFriendsFeedback={friendsState.clearFeedback}
        onClearRoomError={game.clearError}
        onRefreshActiveRooms={game.refreshActiveRooms}
        onOpenTrickstersCafe={() => setShowTrickstersCafe(true)}
        onOpenHideAndSeek={() => setShowHideAndSeek(true)}
        onOpenGuessDrawing={() => setShowGuessDrawing(true)}
        onOpenModeSelect={() => setShowModeSelect(true)}
        onOpenVoiceRoomsHub={() => setShowVoiceRoomsHub(true)}
        onQuickPlay={(isWordlessSpy = false) => {
          void game.enterRoom({
            mode: 'quick',
            stake: 'classic',
            isWordlessSpy,
            isPrivate: false,
            targetPlayerCount: 6,
          });
        }}
        onRankedPlay={() => {
          void game.enterRoom({
            mode: 'ranked',
            stake: 'ranked',
            isWordlessSpy: false,
            isPrivate: false,
            targetPlayerCount: 6,
          });
        }}
        onCreateCustomRoom={(opts) => {
          void game.enterRoom({
            mode: 'custom',
            isPrivate: opts.isPrivate,
            customCode: opts.customCode,
            targetPlayerCount: opts.targetPlayerCount,
          });
        }}
        onJoinByCode={game.joinByCode}
        onDailyCheckIn={() => {
          void walletState.claimDailyCheckIn();
        }}
        onWatchRewardedAd={() => {
          void walletState.watchRewardedAd();
        }}
        onPurchaseItem={(itemId) => {
          void walletState.purchaseCosmetic(itemId);
        }}
        onEquipItem={(itemId) => {
          void walletState.equipCosmetic(itemId);
        }}
        onSaveProfile={handleSaveProfile}
        onPickAvatarImageHook={() => services.auth.pickAvatarImageHook()}
        onDeleteAccount={() => {
          void handleDeleteAccount();
        }}
        onAddFriend={handleAddFriend}
        onRemoveFriend={(id) => {
          void friendsState.removeFriend(id);
        }}
        onInviteFriend={handleInviteFriend}
        onSignOut={() => {
          void handleSignOut();
        }}
        openEconomyTrigger={openEconomyTrigger}
        isAdmin={isAdmin}
        showAdminWelcomeBanner={isAdmin && !adminWelcomeDismissed}
        onDismissAdminWelcome={() => setAdminWelcomeDismissed(true)}
        onOpenAdminConsole={isAdmin ? () => setAdminConsoleVisible(true) : undefined}
      />
      {isAdmin ? (
        <AdminConsoleModal
          visible={adminConsoleVisible}
          player={player}
          walletBalance={walletState.wallet.balance}
          isAdmin={isAdmin}
          ota={ota}
          onClose={() => setAdminConsoleVisible(false)}
          onLiveWordsChanged={syncLiveWordsIntoEngine}
          onTestAdRewards={() => setOpenEconomyTrigger((n) => n + 1)}
        />
      ) : null}
      <WelcomeScreenModal
        visible={showWelcomeScreen}
        displayName={player.displayName}
        onContinue={() => {
          void markInstallWelcomeSeen();
          setShowWelcomeScreen(false);
        }}
      />
      {renderInsufficientCoinsModal()}
    </>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {activeScreen}
      <OtaUpdateBanner ota={ota} />
      <RejoinMatchModal
        session={pendingRejoin}
        isBusy={rejoinBusy}
        onRejoin={() => {
          void handleConfirmRejoin();
        }}
        onLeave={() => {
          void handleDeclineRejoin();
        }}
      />
    </View>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <SpyVoiceApp />
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
