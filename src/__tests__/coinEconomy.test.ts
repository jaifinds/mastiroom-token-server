import { ECONOMY_CONFIG } from '@/constants';
import { MockCoinEconomyService } from '@/services/mock';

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
});
