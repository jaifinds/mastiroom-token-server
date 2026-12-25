import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { getCosmeticById } from '@/constants';
import { Colors, Radii, Typography } from '@/theme';

interface AvatarBadgeProps {
  avatarId: string;
  dpUri?: string | null;
  badgeId?: string;
  size?: number;
  showBadge?: boolean;
  ringColor?: string;
  level?: number;
}

export function AvatarBadge({
  avatarId,
  dpUri,
  badgeId,
  size = 48,
  showBadge = true,
  ringColor,
  level,
}: AvatarBadgeProps) {
  const avatar = getCosmeticById(avatarId);
  const badge = badgeId ? getCosmeticById(badgeId) : null;

  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: avatar.accentColor,
            borderColor: ringColor ?? Colors.surface,
            borderWidth: ringColor ? 3 : 2,
          },
        ]}
      >
        {dpUri ? (
          <Image source={{ uri: dpUri }} style={{ width: size, height: size }} resizeMode="cover" />
        ) : (
          <Text style={{ fontSize: Math.round(size * 0.52) }}>{avatar.symbol}</Text>
        )}
      </View>

      {level !== undefined ? (
        <View style={styles.levelPin}>
          <Text style={styles.levelText}>L{level}</Text>
        </View>
      ) : null}

      {showBadge && badge ? (
        <View
          style={[
            styles.pin,
            {
              width: Math.max(20, Math.round(size * 0.4)),
              height: Math.max(20, Math.round(size * 0.4)),
              borderRadius: Radii.pill,
              borderColor: Colors.surface,
            },
          ]}
        >
          <Text style={[Typography.micro, { fontSize: Math.max(10, Math.round(size * 0.22)) }]}>
            {badge.symbol}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pin: {
    position: 'absolute',
    right: -3,
    bottom: -2,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelPin: {
    position: 'absolute',
    left: -4,
    bottom: -3,
    backgroundColor: Colors.primaryDark,
    borderWidth: 1.5,
    borderColor: Colors.surface,
    borderRadius: Radii.pill,
    paddingHorizontal: 4,
    paddingVertical: 0.5,
  },
  levelText: {
    color: Colors.textInverse,
    fontSize: 9,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
