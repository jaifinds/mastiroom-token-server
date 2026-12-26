import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { formatOtaProgressPercent, getOtaBannerMode } from '@/config/otaGuard';
import type { OtaUpdateState } from '@/hooks/useOtaUpdates';
import { Radii, Shadows, Spacing } from '@/theme';

interface OtaUpdateBannerProps {
  ota: OtaUpdateState;
}

/**
 * Slim, non-blocking floating top banner for background Expo EAS OTA updates.
 * - Uses `pointerEvents="box-none"` so users keep interacting with every screen normally.
 * - Downloading: animated indeterminate progress bar (or real % if expo-updates reports
 *   fractional progress — never invents fake MB numbers).
 * - Ready: clean "Update ready — Install & restart now?" banner with Restart Now & Later.
 */
export function OtaUpdateBanner({ ota }: OtaUpdateBannerProps) {
  const insets = useSafeAreaInsets();
  const mode = getOtaBannerMode({
    downloading: ota.downloading,
    updateReady: ota.updateReady,
    dismissed: ota.dismissed,
  });

  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (mode !== 'downloading') {
      sweep.stopAnimation();
      return;
    }
    sweep.setValue(0);
    const loop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: 1350,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [mode, sweep]);

  if (mode === 'hidden') return null;

  const pctLabel = formatOtaProgressPercent(ota.downloadProgress);
  const translateX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, 320],
  });

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { top: Math.max(8, insets.top + 4) }]}
    >
      {mode === 'downloading' ? (
        <View style={[styles.banner, Shadows.card]}>
          <View style={styles.row}>
            <Ionicons name="cloud-download-outline" size={16} color="#7DD3FC" />
            <Text style={styles.text} numberOfLines={1}>
              {pctLabel ? `Downloading update... ${pctLabel}` : 'Downloading update...'}
            </Text>
          </View>
          <View style={styles.track}>
            {pctLabel && ota.downloadProgress !== null ? (
              <View
                style={[
                  styles.determinateFill,
                  { width: `${Math.min(100, Math.round(ota.downloadProgress * 100))}%` },
                ]}
              />
            ) : (
              <Animated.View
                style={[
                  styles.indeterminateFill,
                  { transform: [{ translateX }] },
                ]}
              />
            )}
          </View>
        </View>
      ) : (
        <View style={[styles.banner, styles.bannerReady, Shadows.card]}>
          <View style={styles.row}>
            <Ionicons name="sparkles" size={16} color="#FDE047" />
            <Text style={styles.text} numberOfLines={2}>
              Update ready — Install &amp; restart now?
            </Text>
          </View>
          <View style={styles.actions}>
            <Pressable
              onPress={ota.dismissReadyBanner}
              accessibilityRole="button"
              accessibilityLabel="Install update later"
              style={styles.laterBtn}
            >
              <Text style={styles.laterText}>Later</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                void ota.applyUpdate();
              }}
              accessibilityRole="button"
              accessibilityLabel="Restart now to install update"
              style={styles.restartBtn}
            >
              <Text style={styles.restartText}>Restart Now</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    zIndex: 999,
    elevation: 10,
  },
  banner: {
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(125, 211, 252, 0.5)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    gap: 6,
  },
  bannerReady: {
    borderColor: 'rgba(253, 224, 71, 0.65)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  track: {
    height: 4,
    width: '100%',
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  indeterminateFill: {
    height: 4,
    width: 110,
    borderRadius: 2,
    backgroundColor: '#38BDF8',
  },
  determinateFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#38BDF8',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.xs + 2,
  },
  laterBtn: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '800',
  },
  restartBtn: {
    minHeight: 32,
    paddingHorizontal: 14,
    borderRadius: Radii.pill,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  restartText: {
    color: '#3A2300',
    fontSize: 12,
    fontWeight: '900',
  },
});
