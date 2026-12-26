import { ECONOMY_CONFIG, STAKES_CONFIG } from '@/constants';
import {
  MockCoinEconomyService,
  MockGameEngineService,
  MockGameRoomService,
} from '@/services/mock';

describe('CoinEconomyService Security & Validation', () => {
  it('prevents double daily check-in claims on the same date', async () => {
    const economy = new MockCoinEconomyService(200);
    const first = await economy.claimDailyCheckIn('2026-12-25');
    expect(first.ok).toBe(true);
    expect(economy.getWallet().balance).toBe(200 + ECONOMY_CONFIG.dailyCheckInReward);

    const duplicate = await economy.claimDailyCheckIn('2026-12-25');
    expect(duplicate.ok).toBe(false);
    expect(duplicate.errorCode).toBe('ALREADY_CLAIMED');
    expect(economy.getWallet().balance).toBe(200 + ECONOMY_CONFIG.dailyCheckInReward);
  });

  it('prevents negative balances on ranked entry fees and cosmetic purchases', async () => {
    const economy = new MockCoinEconomyService(50);

    const ranked = await economy.deductRankedEntryFee('room-1', 100);
    expect(ranked.ok).toBe(false);
    expect(ranked.errorCode).toBe('INSUFFICIENT_FUNDS');
    expect(economy.getWallet().balance).toBe(50);

    const shop = await economy.purchaseCosmetic('av-indigo'); // costs 300
    expect(shop.ok).toBe(false);
    expect(shop.errorCode).toBe('INSUFFICIENT_FUNDS');
    expect(economy.getWallet().balance).toBe(50);
  });

  it('rejects duplicate ranked fee deductions and unverified/replayed rewarded ads', async () => {
    const economy = new MockCoinEconomyService(300);

    // Ranked fee idempotency
    const fee1 = await economy.deductRankedEntryFee('room-abc', 100);
    const fee2 = await economy.deductRankedEntryFee('room-abc', 100);
    expect(fee1.ok).toBe(true);
    expect(fee2.ok).toBe(false);
    expect(fee2.errorCode).toBe('DUPLICATE_REQUEST');
    expect(economy.getWallet().balance).toBe(200);

    // Invalid short/unverified reward token
    const badAd = await economy.creditRewardedAd(75, 'bad');
    expect(badAd.ok).toBe(false);
    expect(badAd.errorCode).toBe('AD_NOT_VERIFIED');
    expect(economy.getWallet().balance).toBe(200);

    // Verified reward token credits once, replay blocked
    const ad1 = await economy.creditRewardedAd(75, 'admob_verified_token_12345');
    const ad2 = await economy.creditRewardedAd(75, 'admob_verified_token_12345');
    expect(ad1.ok).toBe(true);
    expect(ad2.ok).toBe(false);
    expect(ad2.errorCode).toBe('DUPLICATE_REQUEST');
    expect(economy.getWallet().balance).toBe(275);
  });

  it('rejects buying an already-owned item and equipping an unowned item', async () => {
    const economy = new MockCoinEconomyService(500);

    const buy1 = await economy.purchaseCosmetic('av-coral'); // 150
    expect(buy1.ok).toBe(true);
    expect(economy.getWallet().balance).toBe(350);

    const buy2 = await economy.purchaseCosmetic('av-coral');
    expect(buy2.ok).toBe(false);
    expect(buy2.errorCode).toBe('ALREADY_OWNED');
    expect(economy.getWallet().balance).toBe(350);

    const equipUnowned = await economy.equipCosmetic('bd-crown');
    expect(equipUnowned.ok).toBe(false);
    expect(equipUnowned.errorCode).toBe('NOT_OWNED');
  });

  it('enforces strict 2x win payout, 0 coins on loss, and low starting balance (20c)', async () => {
    expect(ECONOMY_CONFIG.startingBalance).toBe(20);
    expect(ECONOMY_CONFIG.quickParticipationReward).toBe(0);
    expect(ECONOMY_CONFIG.quickCivilianWinReward).toBe(STAKES_CONFIG.classic.entryFee * 2);
    expect(ECONOMY_CONFIG.quickSpyWinReward).toBe(STAKES_CONFIG.classic.entryFee * 2);
    expect(ECONOMY_CONFIG.rankedCivilianWinReward).toBe(STAKES_CONFIG.ranked.entryFee * 2);
    expect(ECONOMY_CONFIG.rankedSpyWinReward).toBe(STAKES_CONFIG.ranked.entryFee * 2);
    expect(ECONOMY_CONFIG.rankedPrizePool).toBe(20);

    // Classic 5c entry: winners get 10c (2x), losers get strictly 0c
    const roomSvc = new MockGameRoomService();
    const engine = new MockGameEngineService(roomSvc, () => 0.0);
    const room = await roomSvc.createRoom({
      mode: 'ranked',
      stake: 'ranked',
      isPrivate: false,
      entryFee: STAKES_CONFIG.ranked.entryFee,
      targetPlayerCount: 4,
      host: {
        id: 'local-u1',
        playerTag: 'SPY-1001',
        displayName: 'Host',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 1,
      },
    });
    await roomSvc.setPlayerReady(room.roomId, 'local-u1', true);
    await engine.startCategoryVote(room.roomId);
    await engine.castCategoryVote(room.roomId, 'local-u1', 'food');
    await engine.beginDiscussion(room.roomId);
    await engine.beginPlayerVote(room.roomId);
    await engine.castPlayerVote(room.roomId, 'local-u1', room.players[1].id);
    const { results } = await engine.finalizePlayerVote(room.roomId, 'local-u1');

    for (const reveal of results.playerReveals) {
      const won = results.spyCaught ? !reveal.isSpy : reveal.isSpy;
      expect(reveal.coinReward).toBe(won ? 20 : 0);
    }
    expect(results.localPlayerReward).toBe(results.localPlayerWon ? 20 : 0);
  });

  it('deducts early-exit penalty idempotently and floors balance at 0 coins', async () => {
    expect(ECONOMY_CONFIG.earlyExitPenaltyCoins).toBe(10);

    const econ = new MockCoinEconomyService(14);
    const first = await econ.deductEarlyExitPenalty('room-x', 1);
    expect(first.ok).toBe(true);
    expect(econ.getWallet().balance).toBe(4);
    expect(econ.getWallet().transactions[0].kind).toBe('early_exit_penalty');
    expect(econ.getWallet().transactions[0].amount).toBe(-10);

    // Duplicate leave on same room+round cannot double-penalize
    const dup = await econ.deductEarlyExitPenalty('room-x', 1);
    expect(dup.ok).toBe(false);
    expect(dup.errorCode).toBe('DUPLICATE_REQUEST');
    expect(econ.getWallet().balance).toBe(4);

    // Round 2 exit when balance (4c) < penalty (10c) floors strictly at 0c
    const floored = await econ.deductEarlyExitPenalty('room-x', 2);
    expect(floored.ok).toBe(true);
    expect(econ.getWallet().balance).toBe(0);

    // Already at 0c succeeds cleanly without going negative
    const atZero = await econ.deductEarlyExitPenalty('room-x', 3);
    expect(atZero.ok).toBe(true);
    expect(econ.getWallet().balance).toBe(0);
  });
});
