import { GAME_TIMERS, REWARDED_AD_STREAK_CONFIG } from '@/constants';
import { computeLevelProgress, validateProfileInput } from '@/domain';
import { RATE_LIMIT_POLICIES, SlidingWindowRateLimiter } from '@/security';
import {
  MockAuthenticationService,
  MockFriendsService,
  MockGameEngineService,
  MockGameRoomService,
} from '@/services/mock';

describe('Auto-Start, 6s Max Category Vote, Random First Speaker & Auto-Vote', () => {
  it('auto-starts once all ready, finishes category vote instantly when all pick, picks random first speaker, and auto-votes after last turn', async () => {
    const roomService = new MockGameRoomService();
    // 0.8 selects seat index 2 (Player #3) on a 3-player room instead of always Player #1
    const engine = new MockGameEngineService(roomService, () => 0.8);

    const room = await roomService.createRoom({
      mode: 'custom',
      isPrivate: true,
      customCode: 'TRN300',
      entryFee: 0,
      targetPlayerCount: 3,
      host: {
        id: 'owner-1',
        playerTag: 'SPY-1001',
        displayName: 'Host',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 2,
      },
    });
    expect(room.players).toHaveLength(3);
    expect(GAME_TIMERS.categoryVoteSeconds).toBe(6);

    // Reject start while owner has not pressed Ready yet
    await expect(engine.startCategoryVote(room.roomId)).rejects.toThrow(/ready/i);

    await roomService.setPlayerReady(room.roomId, 'owner-1', true);

    // Any member/auto-start timer can start once all players are Ready
    await engine.startCategoryVote(room.roomId);

    // Bots pre-vote; once the last player picks, category vote finishes IMMEDIATELY to WORD_REVEAL
    const afterVote = await engine.castCategoryVote(room.roomId, 'owner-1', 'food');
    expect(afterVote.phase).toBe('WORD_REVEAL');
    expect(afterVote.activeCategory).not.toBeNull();

    const turn0 = await engine.beginDiscussion(room.roomId);
    expect(turn0.phase).toBe('DISCUSSION');
    expect(turn0.turnState?.currentTurnIndex).toBe(0);
    // Random starting speaker rotated order to start at Player #3 (not always Player #1)
    expect(turn0.turnState?.firstSpeakerPlayerId).toBe(room.players[2].id);
    expect(turn0.turnState?.activeSpeakerPlayerId).toBe(room.players[2].id);
    expect(turn0.turnState?.turnOrderPlayerIds).toEqual([
      room.players[2].id,
      room.players[0].id,
      room.players[1].id,
    ]);

    // Non-speaker (even the room owner!) MUST be rejected from ending another player's turn
    await expect(engine.advanceSpeakerTurn(room.roomId, 'owner-1')).rejects.toThrow(
      /active speaker/i,
    );
    await expect(engine.advanceSpeakerTurn(room.roomId, room.players[1].id)).rejects.toThrow(
      /active speaker/i,
    );
    // Premature timer-based skip MUST be rejected before turnDeadlineMs expires
    await expect(
      engine.advanceSpeakerTurn(room.roomId, undefined, { fromTimer: true }),
    ).rejects.toThrow(/timer has not expired/i);

    // Advance turn 0 -> 1 (strictly by active speaker room.players[2])
    const turn1 = await engine.advanceSpeakerTurn(room.roomId, room.players[2].id);
    expect(turn1.phase).toBe('DISCUSSION');
    expect(turn1.turnState?.currentTurnIndex).toBe(1);
    expect(turn1.turnState?.activeSpeakerPlayerId).toBe(room.players[0].id);
    expect(turn1.turnState?.completedTurnPlayerIds).toEqual([room.players[2].id]);

    // Advance turn 1 -> 2 (strictly by active speaker room.players[0])
    const turn2 = await engine.advanceSpeakerTurn(room.roomId, room.players[0].id);
    expect(turn2.phase).toBe('DISCUSSION');
    expect(turn2.turnState?.currentTurnIndex).toBe(2);
    expect(turn2.turnState?.activeSpeakerPlayerId).toBe(room.players[1].id);

    // Advancing past final speaker by active speaker automatically transitions to PLAYER_VOTE
    const voting = await engine.advanceSpeakerTurn(room.roomId, room.players[1].id);
    expect(voting.phase).toBe('PLAYER_VOTE');
    expect(voting.turnState).toBeNull();
  });

  it('allows timer auto-advance once turnDeadlineMs has expired', async () => {
    const roomService = new MockGameRoomService();
    const engine = new MockGameEngineService(roomService, () => 0.0);
    const room = await roomService.createRoom({
      mode: 'custom',
      isPrivate: true,
      customCode: 'TMR300',
      entryFee: 0,
      targetPlayerCount: 3,
      host: {
        id: 'owner-1',
        playerTag: 'SPY-1001',
        displayName: 'Host',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 2,
      },
    });
    await roomService.setPlayerReady(room.roomId, 'owner-1', true);
    await engine.startCategoryVote(room.roomId);
    await engine.castCategoryVote(room.roomId, 'owner-1', 'food');
    await engine.beginDiscussion(room.roomId);

    // Simulate turn timer expiry
    roomService.updateRoomInternal(room.roomId, (r) => ({
      ...r,
      turnState: r.turnState ? { ...r.turnState, turnDeadlineMs: Date.now() - 1000 } : null,
    }));

    const next = await engine.advanceSpeakerTurn(room.roomId, undefined, { fromTimer: true });
    expect(next.phase).toBe('DISCUSSION');
    expect(next.turnState?.currentTurnIndex).toBe(1);
  });

  it('enforces 3-ad rewarded streak payouts and 60s policy-safe rate limit', () => {
    expect(REWARDED_AD_STREAK_CONFIG.maxAdsPerStreak).toBe(3);
    expect(REWARDED_AD_STREAK_CONFIG.rewardsByStep).toEqual([15, 20, 30]);
    expect(REWARDED_AD_STREAK_CONFIG.cooldownSeconds).toBe(60);

    const rl = new SlidingWindowRateLimiter();
    expect(rl.check('ad:u1', RATE_LIMIT_POLICIES.rewardedAdClaim, 1000).allowed).toBe(true);
    expect(rl.check('ad:u1', RATE_LIMIT_POLICIES.rewardedAdClaim, 3500).allowed).toBe(true);
    expect(rl.check('ad:u1', RATE_LIMIT_POLICIES.rewardedAdClaim, 6000).allowed).toBe(true);
    expect(rl.check('ad:u1', RATE_LIMIT_POLICIES.rewardedAdClaim, 8500).allowed).toBe(false);
    expect(rl.check('ad:u1', RATE_LIMIT_POLICIES.rewardedAdClaim, 62_000).allowed).toBe(true);
  });
});

describe('Auth, Profile Validation, EXP Progression & Friends', () => {
  it('supports Guest, Google & Phone/OTP mock logins and rejects bad OTP', async () => {
    const auth = new MockAuthenticationService();

    const guest = await auth.signInGuest('Zoya');
    expect(guest.authProvider).toBe('guest');
    expect(guest.displayName).toBe('Zoya');

    const google = await auth.signInWithGoogle();
    expect(google.authProvider).toBe('google');
    expect(google.email).toContain('@');

    await expect(auth.signInWithPhoneOtp('9876543210', '12')).rejects.toThrow(/6-digit OTP/i);

    const phone = await auth.signInWithPhoneOtp('9876543210', '123456');
    expect(phone.authProvider).toBe('phone');
    expect(phone.phone).toContain('9876543210');
  });

  it('validates profile DOB (no 18+ restriction), name, and custom gender accurately', async () => {
    expect(validateProfileInput({ displayName: 'A' }).ok).toBe(false);
    expect(validateProfileInput({ dob: '2020-01-01' }).ok).toBe(true); // valid date, NO 18+ blocking
    expect(validateProfileInput({ dob: '2099-01-01' }).ok).toBe(false); // future date rejected
    expect(validateProfileInput({ dob: '2003-02-30' }).ok).toBe(false); // invalid calendar date
    expect(validateProfileInput({ gender: 'custom', customGender: ' ' }).ok).toBe(false);

    expect(
      validateProfileInput({
        displayName: 'Aarya',
        dob: '2000-01-01',
        gender: 'custom',
        customGender: 'Non-binary',
      }).ok,
    ).toBe(true);
  });

  it('awards EXP idempotently, computes level-ups, and blocks invalid amounts', async () => {
    const auth = new MockAuthenticationService();
    await auth.signInGuest('Dev');

    const levelSnap = computeLevelProgress(260);
    // Lv1 needs 100 (rem 160), Lv2 needs 160 (rem 0) -> Lv3!
    expect(levelSnap.level).toBe(3);
    expect(levelSnap.xpIntoLevel).toBe(0);

    const bad = await auth.awardXp('tamper-1', 9999, 'cheat');
    expect(bad.ok).toBe(false);
    expect(bad.errorCode).toBe('INVALID_AMOUNT');

    const award1 = await auth.awardXp('round:r1', 75, 'Win round 1');
    expect(award1.ok).toBe(true);
    expect(award1.leveledUp).toBe(true); // starts at 60 XP -> 135 XP => Lv2
    expect(award1.newLevel).toBe(2);

    const dup = await auth.awardXp('round:r1', 75, 'Replay');
    expect(dup.ok).toBe(false);
    expect(dup.errorCode).toBe('DUPLICATE_REQUEST');
  });

  it('handles Add Friend validation, duplicates, self-add, and invites', async () => {
    const friends = new MockFriendsService();

    const selfAdd = await friends.addFriendByTag('SPY-1001', 'me', 'SPY-1001');
    expect(selfAdd.ok).toBe(false);
    expect(selfAdd.errorCode).toBe('SELF_ADD');

    const added = await friends.addFriendByTag('SPY-2041', 'me', 'SPY-1001');
    expect(added.ok).toBe(true);
    expect(added.friend?.displayName).toBe('Ananya');

    const duplicate = await friends.addFriendByTag('SPY-2041', 'me', 'SPY-1001');
    expect(duplicate.ok).toBe(false);
    expect(duplicate.errorCode).toBe('ALREADY_FRIENDS');

    const invited = await friends.inviteFriendToRoom('bot-ananya', 'CHAI24');
    expect(invited.ok).toBe(true);
    expect(invited.friend?.invitedRoomCode).toBe('CHAI24');

    // Offline friend cannot be invited
    const offlineInvite = await friends.inviteFriendToRoom('fr-rohan', 'CHAI24');
    expect(offlineInvite.ok).toBe(false);
    expect(offlineInvite.errorCode).toBe('OFFLINE');
  });
});
