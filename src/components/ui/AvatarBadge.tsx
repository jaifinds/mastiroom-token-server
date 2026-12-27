import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { getCosmeticById } from '@/constants';
import { Colors, Radii, Typography } from '@/theme';

interface AvatarBadgeProps {
  avatarId: string;
  dpUri?: string | null;
  badgeId?: string;
  frameId?: string;
  size?: number;
  showBadge?: boolean;
  ringColor?: string;
  level?: number;
  reactionBadge?: 'egg' | 'rose' | null;
}

export function AvatarBadge({
  avatarId,
  dpUri,
  badgeId,
  frameId,
  size = 48,
  showBadge = true,
  ringColor,
  level,
  reactionBadge = null,
}: AvatarBadgeProps) {
  const avatar = getCosmeticById(avatarId);
  const badge = badgeId ? getCosmeticById(badgeId) : null;
  const frame = frameId ? getCosmeticById(frameId) : null;
  const isAnimatedFrame = Boolean(frame?.animatedStyle);
  const isAnimatedAvatar = Boolean(avatar.animatedStyle);
  const shouldAnimate = isAnimatedFrame || isAnimatedAvatar || reactionBadge !== null;

  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!shouldAnimate) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: frame?.animatedStyle === 'electric' ? 520 : 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: frame?.animatedStyle === 'electric' ? 520 : 950,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [frame?.animatedStyle, pulse, shouldAnimate]);

  const effectiveBorderColor = ringColor ?? (frame && frame.id !== 'fr-classic' ? frame.accentColor : Colors.surface);
  const avatarScale = isAnimatedAvatar
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.09] })
    : 1;
  const ringScale = isAnimatedFrame
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] })
    : 1;
  const ringOpacity = isAnimatedFrame
    ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.32, 0.85] })
    : 0;

  return (
    <View style={{ width: size, height: size }}>
      {/* Animated glowing frame halo for prestige/animated Gold frames */}
      {isAnimatedFrame ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.haloRing,
            {
              width: size + 8,
              height: size + 8,
              borderRadius: (size + 8) / 2,
              borderColor: frame!.accentColor,
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        />
      ) : null}

      <Animated.View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: avatar.accentColor,
            borderColor: effectiveBorderColor,
            borderWidth: ringColor || (frame && frame.id !== 'fr-classic') ? 3 : 2,
            transform: [{ scale: avatarScale }],
          },
        ]}
      >
        {dpUri ? (
          <Image source={{ uri: dpUri }} style={{ width: size, height: size }} resizeMode="cover" />
        ) : (
          <Text style={{ fontSize: Math.round(size * 0.52) }}>{avatar.symbol}</Text>
        )}
      </Animated.View>

      {/* Active Egg splat or Rose sparkle overlay badge on target DP */}
      {reactionBadge ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.reactionPin,
            reactionBadge === 'egg' ? styles.reactionEgg : styles.reactionRose,
            {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }),
              transform: [
                {
                  scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.15] }),
                },
              ],
            },
          ]}
        >
          <Text style={{ fontSize: Math.max(12, Math.round(size * 0.3)) }}>
            {reactionBadge === 'egg' ? '🥚' : '🌹'}
          </Text>
        </Animated.View>
      ) : null}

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
  haloRing: {
    position: 'absolute',
    left: -4,
    top: -4,
    borderWidth: 2.5,
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  reactionPin: {
    position: 'absolute',
    top: -6,
    right: -6,
    borderRadius: 999,
    padding: 2,
    borderWidth: 1.5,
    zIndex: 8,
  },
  reactionEgg: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  reactionRose: {
    backgroundColor: '#FFE4E6',
    borderColor: '#F43F5E',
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
