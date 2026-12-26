import {
  OFFICIAL_GOOGLE_TEST_AD_UNITS,
  PRODUCTION_ADMOB_DEFAULTS,
  resolveEnvConfig,
  validateProductionEnv,
} from '@/config';
import { STAKES_CONFIG } from '@/constants';
import { DEFAULT_DOB, computeAgeFromDob } from '@/domain';
import {
  RATE_LIMIT_POLICIES,
  SlidingWindowRateLimiter,
  checkChatLeaksSecretWord,
  checkProfanity,
  evaluateIntegritySignals,
  isPrototypePollutionKey,
  runDeviceIntegrityCheck,
  sanitizeChatMessage,
} from '@/security';
import {
  blockUser,
  clearSafetyStateForTests,
  getLocalReportCount,
  isUserBlocked,
  submitSafetyReport,
  unblockUser,
} from '@/services/firebase';
import {
  clearPersistedSession,
  hasSeenInstallWelcome,
  loadDailyTasksState,
  markInstallWelcomeSeen,
  resetInstallWelcomeForTests,
  saveDailyTasksState,
} from '@/services/storage/sessionStorage';
import {
  AD_MESSAGES,
  MockAdvertisingService,
  MockAuthenticationService,
  MockCoinEconomyService,
  MockGameRoomService,
  MockWordSubmissionService,
} from '@/services/mock';

describe('DOB Default, Privacy & In-App Account Deletion', () => {
  it('defaults DOB to 2000-01-01 and never broadcasts exact DOB or email in RoomPublicState', async () => {
    const auth = new MockAuthenticationService();
    const profile = await auth.signInWithGoogle();
    expect(profile.dob).toBe(DEFAULT_DOB);
    expect(DEFAULT_DOB).toBe('2000-01-01');

    const age = computeAgeFromDob(profile.dob, new Date('2026-12-25T00:00:00Z'));
    expect(age).toBe(26);

    const roomService = new MockGameRoomService();
    const room = await roomService.createRoom({
      mode: 'quick',
      stake: 'classic',
      isPrivate: false,
      entryFee: STAKES_CONFIG.classic.entryFee,
      host: {
        id: profile.id,
        playerTag: profile.playerTag,
        displayName: profile.displayName,
        avatarId: profile.avatarId,
        badgeId: profile.badgeId,
        rank: profile.rank,
        level: profile.level,
        age,
        gender: 'male',
      },
    });

    const serialized = JSON.stringify(room);
    expect(serialized).not.toContain('2000-01-01');
    expect(serialized).not.toContain(profile.email!);
    expect(room.players[0].age).toBe(26);
    expect(room.players[0].gender).toBe('male');

    const deleted = await auth.deleteAccount();
    expect(deleted.ok).toBe(true);
    expect(auth.getCurrentPlayer()).toBeNull();
  });
});

describe('Exact 2 Stakes: Classic (5) & Ranked (10)', () => {
  it('enforces exact 5 and 10 coin entry fees authoritatively', async () => {
    expect(STAKES_CONFIG.classic.entryFee).toBe(5);
    expect(STAKES_CONFIG.ranked.entryFee).toBe(10);

    const econ = new MockCoinEconomyService(12);
    const classicFee = await econ.deductRankedEntryFee('r-classic', STAKES_CONFIG.classic.entryFee);
    expect(classicFee.ok).toBe(true);
    expect(econ.getWallet().balance).toBe(7);

    const rankedBlocked = await econ.deductRankedEntryFee('r-ranked', STAKES_CONFIG.ranked.entryFee);
    expect(rankedBlocked.ok).toBe(false);
    expect(rankedBlocked.errorCode).toBe('INSUFFICIENT_FUNDS');
    expect(econ.getWallet().balance).toBe(7);
  });
});

describe('Strict Rewarded Ad Rules & UMP Consent', () => {
  it('awards coins ONLY on verified completion, handles early close & no_ad, and blocks replay', async () => {
    const ads = new MockAdvertisingService(0);
    const econ = new MockCoinEconomyService(0);

    const consent = await ads.requestConsentIfRequired();
    expect(consent.canRequestPersonalizedAds).toBe(true);

    // Early close -> 0 coins + exact message
    ads.setSimulatedNextOutcome('dismissed');
    let earnedId: string | null = null;
    const dismissed = await ads.showRewardedAd(20, {
      onRewardedEarned: (id) => {
        earnedId = id;
      },
    });
    expect(dismissed.status).toBe('dismissed');
    expect(dismissed.rewardCoins).toBe(0);
    expect(earnedId).toBeNull();
    expect(dismissed.errorMessage).toBe(AD_MESSAGES.earlyDismiss);

    // No ad found -> 0 coins + exact message
    ads.setSimulatedNextOutcome('no_ad');
    const noAd = await ads.showRewardedAd(20);
    expect(noAd.status).toBe('no_ad');
    expect(noAd.rewardCoins).toBe(0);
    expect(noAd.errorMessage).toBe(AD_MESSAGES.noAdFound);

    // Full completion -> verified callback + ad:<rewardId> idempotency
    ads.setSimulatedNextOutcome('rewarded');
    const full = await ads.showRewardedAd(20, {
      onRewardedEarned: (id) => {
        earnedId = id;
      },
    });
    expect(full.status).toBe('rewarded');
    expect(earnedId).not.toBeNull();

    const credit1 = await econ.creditRewardedAd(20, `ad:${earnedId}`);
    const credit2 = await econ.creditRewardedAd(20, `ad:${earnedId}`);
    expect(credit1.ok).toBe(true);
    expect(credit2.ok).toBe(false);
    expect(credit2.errorCode).toBe('DUPLICATE_REQUEST');
    expect(econ.getWallet().balance).toBe(20);
  });
});

describe('Admin Approval Pipeline (pending_review -> live_words)', () => {
  it('keeps submissions pending until ADMIN_UID approves or rejects', async () => {
    const svc = new MockWordSubmissionService('admin-uid-999');

    const submitted = await svc.submitWordPair('nature', 'Burj Khalifa', 'Eiffel Tower', 'user-1');
    expect(submitted.ok).toBe(true);
    expect(submitted.submission?.status).toBe('pending_review');
    expect(svc.getLiveApprovedWords()).toHaveLength(0);

    // Non-admin CANNOT approve or reject
    const badApprove = await svc.approveSubmittedWord(submitted.submission!.id, 'user-1');
    expect(badApprove.ok).toBe(false);
    expect(badApprove.errorCode).toBe('UNAUTHORIZED_ADMIN');
    expect(svc.getLiveApprovedWords()).toHaveLength(0);

    // Admin approves -> promoted into live word pool
    const approved = await svc.approveSubmittedWord(submitted.submission!.id, 'admin-uid-999');
    expect(approved.ok).toBe(true);
    expect(approved.submission?.status).toBe('approved');
    expect(svc.getLiveApprovedWords()).toHaveLength(1);
    expect(svc.getLiveApprovedWords()[0].civilianWord).toBe('Burj Khalifa');
  });
});

describe('Chat Sanitizer, Rate Limiter, Integrity Guard & Env Config', () => {
  it('blocks XSS, SQL patterns, null bytes, prototype pollution, and caps length at 120', () => {
    expect(sanitizeChatMessage('<script>alert(1)</script>').ok).toBe(false);
    expect(sanitizeChatMessage('DROP TABLE rooms; --').ok).toBe(false);
    expect(sanitizeChatMessage('hi\0there').ok).toBe(false);
    expect(isPrototypePollutionKey('__proto__')).toBe(true);
    expect(isPrototypePollutionKey('constructor')).toBe(true);

    const longMsg = sanitizeChatMessage('a'.repeat(160));
    expect(longMsg.ok).toBe(true);
    expect(longMsg.value.length).toBe(120);
  });

  it('blocks outgoing chat messages containing the player\'s assigned secret word (case-insensitive & multi-word)', () => {
    expect(checkChatLeaksSecretWord('I think it is coffee', 'Coffee').blocked).toBe(true);
    expect(checkChatLeaksSecretWord('COFFEE!', 'Coffee').blocked).toBe(true);
    expect(checkChatLeaksSecretWord('looks like burj   khalifa to me', 'Burj Khalifa').blocked).toBe(true);
    expect(checkChatLeaksSecretWord('I am on your team', 'Tea').blocked).toBe(false);
    expect(checkChatLeaksSecretWord('hot drink served in mugs', 'Coffee').blocked).toBe(false);
    expect(checkChatLeaksSecretWord('coffee', null).blocked).toBe(false);
  });

  it('persists authenticated session across restoreSession() until explicit signOut()', async () => {
    const auth = new MockAuthenticationService();
    const user = await auth.signInGuest('Kabir');
    expect(user.displayName).toBe('Kabir');

    // Simulate fresh app restart service instance reading persisted session
    const restarted = new MockAuthenticationService();
    const restored = await restarted.restoreSession();
    expect(restored?.displayName).toBe('Kabir');

    // Explicit sign-out clears persisted session
    await restarted.signOut();
    const afterSignOut = new MockAuthenticationService();
    expect(await afterSignOut.restoreSession()).toBeNull();
  });

  it('tracks install welcome flag independently of sign-out or returning account IDs', async () => {
    resetInstallWelcomeForTests();
    expect(await hasSeenInstallWelcome()).toBe(false);

    // First login on fresh install (even for a returning/old account) triggers welcome once
    await markInstallWelcomeSeen();
    expect(await hasSeenInstallWelcome()).toBe(true);

    // Signing out and clearing session does NOT reset the per-install welcome flag
    await clearPersistedSession();
    expect(await hasSeenInstallWelcome()).toBe(true);
  });

  it('blocks abusive profanity, supports UGC report/block, and persists daily task state', async () => {
    expect(checkProfanity('hello friend').ok).toBe(true);
    expect(checkProfanity('what a chutiya').ok).toBe(false);
    expect(sanitizeChatMessage('f4ck off').ok).toBe(true); // non-listed token stays safe
    expect(sanitizeChatMessage('total asshole').ok).toBe(false);

    clearSafetyStateForTests();
    await blockUser('u1', 'bad-u2');
    expect(isUserBlocked('bad-u2')).toBe(true);
    await unblockUser('u1', 'bad-u2');
    expect(isUserBlocked('bad-u2')).toBe(false);

    const badReport = await submitSafetyReport({
      reporterId: 'u1',
      targetId: 'bad-u2',
      targetName: 'BadUser',
      context: 'game_room',
      reason: 'x',
    });
    expect(badReport.ok).toBe(false);

    const goodReport = await submitSafetyReport({
      reporterId: 'u1',
      targetId: 'bad-u2',
      targetName: 'BadUser',
      context: 'game_room',
      roomCode: 'MROOM1',
      reason: 'Abusive voice language during turn',
    });
    expect(goodReport.ok).toBe(true);
    expect(getLocalReportCount()).toBe(1);

    await saveDailyTasksState({
      dateKey: '2026-12-26',
      roundsPlayed: 3,
      wins: 2,
      friendsAction: 1,
      activeness: 40,
      claimedTaskIds: ['daily-login'],
      claimedMilestones: [10],
    });
    const loaded = await loadDailyTasksState('2026-12-26');
    expect(loaded?.roundsPlayed).toBe(3);
    expect(loaded?.wins).toBe(2);
    expect(loaded?.activeness).toBe(40);
    expect(loaded?.claimedMilestones).toEqual([10]);
  });

  it('enforces sliding-window rate limit (1 msg per 1.5s)', () => {
    const rl = new SlidingWindowRateLimiter();
    expect(rl.check('chat:u1', RATE_LIMIT_POLICIES.chat, 1000).allowed).toBe(true);
    expect(rl.check('chat:u1', RATE_LIMIT_POLICIES.chat, 1800).allowed).toBe(false);
    expect(rl.check('chat:u1', RATE_LIMIT_POLICIES.chat, 2600).allowed).toBe(true);
  });

  it('falls back safely in Expo mock mode and flags rooted/Frida signals', async () => {
    const safeReport = await runDeviceIntegrityCheck();
    expect(safeReport.allowed).toBe(true);
    expect(safeReport.source).toBe('expo_mock_fallback');

    const tampered = evaluateIntegritySignals(
      { isRootedOrMagisk: true, hasFridaOrXposed: true },
      'native_hook',
      true,
    );
    expect(tampered.allowed).toBe(false);
    expect(tampered.flags).toContain('ROOT_OR_MAGISK');
    expect(tampered.flags).toContain('FRIDA_OR_XPOSED_HOOK');
  });

  it('uses Google test AdMob IDs in __DEV__, production IDs in prod, and never exposes LiveKit secret', () => {
    const devCfg = resolveEnvConfig(true);
    expect(devCfg.admob.bannerUnitId).toBe(OFFICIAL_GOOGLE_TEST_AD_UNITS.banner);
    expect(devCfg.admob.rewardedUnitId).toBe(OFFICIAL_GOOGLE_TEST_AD_UNITS.rewarded);
    expect(devCfg.admob.isTestMode).toBe(true);

    const prodCfg = resolveEnvConfig(false);
    expect(prodCfg.admob.androidAppId).toBe('ca-app-pub-3756046847365600~3822282086');
    expect(prodCfg.admob.bannerUnitId).toBe('ca-app-pub-3756046847365600/4512547223');
    expect(prodCfg.admob.rewardedUnitId).toBe('ca-app-pub-3756046847365600/3926544661');
    expect(prodCfg.admob.bannerUnitId).toBe(PRODUCTION_ADMOB_DEFAULTS.bannerUnitId);
    expect(prodCfg.admob.rewardedUnitId).toBe(PRODUCTION_ADMOB_DEFAULTS.rewardedUnitId);
    expect(prodCfg.firebase.projectId).toBe('hackathon-2026-dec');
    expect(prodCfg.livekit.url).toBe('wss://spyvoice-fstrv9j1.livekit.cloud');
    expect('apiSecret' in prodCfg.livekit).toBe(false);
    expect('apiKey' in prodCfg.livekit).toBe(false);

    // Malformed AdMob Unit ID (e.g. App ID with "~" pasted in unit slot) falls back to valid production unit ID
    const prevRew = process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID;
    process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID = 'ca-app-pub-3756046847365600~3822282086';
    expect(resolveEnvConfig(false).admob.rewardedUnitId).toBe(
      'ca-app-pub-3756046847365600/3926544661',
    );
    if (prevRew === undefined) {
      delete process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID;
    } else {
      process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID = prevRew;
    }
  });

  it('validates all 4 required production env vars and seeds zero fake game rooms when useMock=false', () => {
    const emptyProd = resolveEnvConfig(false);
    emptyProd.firebase.androidAppId = '';
    emptyProd.firebase.androidApiKey = '';
    emptyProd.firebase.googleWebClientId = '';
    emptyProd.livekit.tokenEndpoint = '';

    const missingCheck = validateProductionEnv(emptyProd);
    expect(missingCheck.ok).toBe(false);
    expect(missingCheck.missing).toEqual([
      'EXPO_PUBLIC_FIREBASE_ANDROID_APP_ID',
      'EXPO_PUBLIC_FIREBASE_ANDROID_API_KEY',
      'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID',
      'EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT',
    ]);

    const completeProd = resolveEnvConfig(false);
    completeProd.firebase.androidAppId = '1:537948170023:android:2559dcbfd71dee445a6b02';
    completeProd.firebase.androidApiKey = 'test_api_key_placeholder';
    completeProd.firebase.googleWebClientId = '537948170023-example.apps.googleusercontent.com';
    completeProd.livekit.tokenEndpoint = 'https://token.example.com/api/livekit-token';
    expect(validateProductionEnv(completeProd)).toEqual({ ok: true, missing: [] });

    const prodRoomSvc = new MockGameRoomService(false);
    expect(prodRoomSvc.listActiveRooms()).toHaveLength(0);
  });
});
