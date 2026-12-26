import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
 * Renders the real Google AdMob anchored adaptive banner when
 * `EXPO_PUBLIC_USE_MOCK_SERVICES=false` and native linking is present,
 * falling back cleanly to a non-intrusive placeholder in mock/test mode.
 */
export function BannerAdSlot({ unitId, isTestMode }: BannerAdSlotProps) {
  const [loadFailed, setLoadFailed] = useState(false);
  const [failCode, setFailCode] = useState<string | null>(null);
  const nativeAdMob = !loadFailed ? getNativeBannerModule() : null;

  if (nativeAdMob) {
    const { BannerAd, BannerAdSize } = nativeAdMob;
    const canPersonalize = services.ads.getConsentState().canRequestPersonalizedAds;
    return (
      <View style={styles.nativeWrap}>
        <BannerAd
          unitId={unitId}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={{
            requestNonPersonalizedAdsOnly: !canPersonalize,
          }}
          onAdFailedToLoad={(err) => {
            const code =
              err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
                ? err.code
                : null;
            setFailCode(code);
            setLoadFailed(true);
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
          {isTestMode ? 'TEST AD' : 'AD'}
        </Text>
      </View>
      <View style={styles.copy}>
        <Text style={[Typography.caption, styles.title]} numberOfLines={1}>
          {loadFailed
            ? `Banner unavailable${failCode ? ` (${failCode})` : ''}`
            : 'AdMob Banner Slot (320×50)'}
        </Text>
        <Text style={[Typography.micro, styles.unit]} numberOfLines={1}>
          {unitId}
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
