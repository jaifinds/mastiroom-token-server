import React from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radii, Spacing, TouchTarget, Typography } from '@/theme';
import type { MicPermissionState } from '@/types';

interface MicPermissionBannerProps {
  permission: MicPermissionState;
  errorMessage: string | null;
  onRetry: () => void;
}

export function MicPermissionBanner({
  permission,
  errorMessage,
  onRetry,
}: MicPermissionBannerProps) {
  if (permission === 'granted' && !errorMessage) {
    return null;
  }

  return (
    <View style={styles.banner}>
      <Ionicons name="mic-off-circle" size={20} color={Colors.dangerDark} />
      <Text style={[Typography.caption, styles.text]} numberOfLines={2}>
        {errorMessage ??
          (permission === 'blocked'
            ? 'Mic blocked in Android settings. You can still listen and vote.'
            : 'Mic permission denied. Allow microphone to speak live.')}
      </Text>
      {permission === 'denied' ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Retry microphone permission"
          style={styles.retryBtn}
        >
          <Text style={[Typography.micro, styles.retryText]}>ALLOW</Text>
        </Pressable>
      ) : permission === 'blocked' ? (
        <Pressable
          onPress={() => {
            void Linking.openSettings().catch(() => undefined);
          }}
          accessibilityRole="button"
          accessibilityLabel="Open Android app settings for microphone"
          style={styles.retryBtn}
        >
          <Text style={[Typography.micro, styles.retryText]}>SETTINGS</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.dangerSoft,
    borderWidth: 1,
    borderColor: '#F7B7B7',
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  text: {
    flex: 1,
    color: Colors.dangerDark,
    fontWeight: '600',
  },
  retryBtn: {
    minHeight: TouchTarget.min - 8,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.pill,
    backgroundColor: Colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    color: Colors.textInverse,
  },
});
