import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type * as AdMobMod from 'react-native-google-mobile-ads';
import { ENV_CONFIG } from '@/config';
import { services } from '@/services/ServiceContainer';
import { Colors, Radii, Spacing, Typography } from '@/theme';

interface BannerAdSlotProps {
  unitId: string;
  isTestMode: boolean;
}

function getNativeBannerModule(): typeof AdMobMod | null {
  if (ENV_CONFIG.useMockServices || process.env.NODE_ENV === 'test') {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-google-mobile-ads') as typeof AdMobMod;
  } catch {
    return null;
  }
}

/**
 * Persistent bottom Banner Ad slot inside Android safe-area insets.
 * - Uses official Google AdMob anchored adaptive banner when linked in production.
 * - Retries transient load failures cleanly (15s / 45s backoff) and on foreground resume.
 * - Keeps technical error codes strictly in logs (calm copy for users).
 */
export function BannerAdSlot({ unitId, isTestMode }: BannerAdSlotProps) {
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && loadFailed) {
        retryCountRef.current = 0;
        setLoadFailed(false);
        setRetryTick((n) => n + 1);
      }
    });
    return () => {
      sub.remove();
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [loadFailed]);

  const nativeAdMob = !loadFailed ? getNativeBannerModule() : null;

  useEffect(() => {
    if (
      !loadFailed &&
      !nativeAdMob &&
      !ENV_CONFIG.useMockServices &&
      process.env.NODE_ENV !== 'test'
    ) {
      services.ads.reportBannerStatus?.(
        'error',
        'Native BannerAd module unavailable in this build',
      );
    }
  }, [loadFailed, nativeAdMob]);

  if (nativeAdMob) {
    const { BannerAd, BannerAdSize } = nativeAdMob;
    const canPersonalize = services.ads.getConsentState().canRequestPersonalizedAds;
    return (
      <View style={styles.nativeWrap}>
        <BannerAd
          key={`${unitId}-${retryTick}`}
          unitId={unitId}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={{
            requestNonPersonalizedAdsOnly: !canPersonalize,
          }}
          onAdLoaded={() => {
            retryCountRef.current = 0;
            services.ads.reportBannerStatus?.('loaded');
          }}
          onAdFailedToLoad={(err) => {
            const rec =
              err && typeof err === 'object'
                ? (err as { code?: unknown; message?: unknown })
                : {};
            const code = typeof rec.code === 'string' ? rec.code : 'unknown';
            const message = typeof rec.message === 'string' ? rec.message : String(err ?? 'Banner load failed');
            console.warn('[MastiRoom Banner] onAdFailedToLoad', { code, message, unitId });
            services.ads.reportBannerStatus?.('error', `${code}: ${message}`);
            setLoadFailed(true);
            if (retryCountRef.current < 2) {
              const delayMs = retryCountRef.current === 0 ? 15_000 : 45_000;
              retryCountRef.current += 1;
              if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
              retryTimerRef.current = setTimeout(() => {
                setLoadFailed(false);
                setRetryTick((n) => n + 1);
              }, delayMs);
            }
          }}
        />
      </View>
    );
  }

  return (
    <View
      accessibilityLabel="Banner Advertisement Slot"
      style={styles.container}
    >
      <View style={styles.badge}>
        <Text style={[Typography.micro, styles.badgeText]}>
          {isTestMode ? 'TEST AD' : 'SPONSOR'}
        </Text>
      </View>
      <View style={styles.copy}>
        <Text style={[Typography.caption, styles.title]} numberOfLines={1}>
          {loadFailed ? 'Ad temporarily unavailable' : 'Jokoo Sponsor Banner'}
        </Text>
        <Text style={[Typography.micro, styles.unit]} numberOfLines={1}>
          {isTestMode ? unitId : 'Dimag Lagao, Games Khelo!'}
        </Text>
      </View>
      <Ionicons name="shield-checkmark-outline" size={16} color={Colors.textMuted} />
    </View>
  );
}

const styles = StyleSheet.create({
  nativeWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    backgroundColor: Colors.surface,
    borderRadius: Radii.sm,
    overflow: 'hidden',
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    gap: Spacing.sm,
    minHeight: 48,
  },
  badge: {
    backgroundColor: Colors.goldSoft,
    borderWidth: 1,
    borderColor: Colors.goldLight,
    borderRadius: Radii.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    color: Colors.goldDark,
  },
  copy: {
    flex: 1,
  },
  title: {
    color: Colors.textSecondary,
  },
  unit: {
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
});
