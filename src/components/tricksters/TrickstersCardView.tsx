import React, { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, View } from 'react-native';
import type { TrickstersCardKind } from '@/types/tricksters';

import CARD_SUN from '../../../assets/images/tc_card_sun.jpg';
import CARD_MOON from '../../../assets/images/tc_card_moon.jpg';
import CARD_STAR from '../../../assets/images/tc_card_star.jpg';
import CARD_MAGICIAN from '../../../assets/images/tc_card_magician.jpg';
import CARD_BACK from '../../../assets/images/tc_card_back.jpg';

const CARD_SOURCES: Record<TrickstersCardKind, number> = {
  sun: CARD_SUN,
  moon: CARD_MOON,
  star: CARD_STAR,
  magician: CARD_MAGICIAN,
};

interface TrickstersCardViewProps {
  kind?: TrickstersCardKind;
  faceDown?: boolean;
  selected?: boolean;
  revealStatus?: 'match' | 'bluff' | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tiltDeg?: number;
  onPress?: () => void;
}

/**
 * High-craft illustrated Tricksters Cafe playing card with:
 * - Real 2D/3D painted artwork (Sun, Moon, Star, Magician Wild, Ornate Gold Card Back).
 * - Smooth spring lift + scale + gold halo when selected in hand.
 * - Animated 3D flip (`rotateY` perspective) between faceDown and faceUp.
 * - Green (#22C55E) / Red (#EF4444) glowing rim during Question Reveal.
 */
export function TrickstersCardView({
  kind = 'sun',
  faceDown = false,
  selected = false,
  revealStatus = null,
  size = 'md',
  tiltDeg = 0,
  onPress,
}: TrickstersCardViewProps) {
  const liftAnim = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const flipAnim = useRef(new Animated.Value(faceDown ? 0 : 1)).current;

  useEffect(() => {
    Animated.spring(liftAnim, {
      toValue: selected ? 1 : 0,
      friction: 6,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [liftAnim, selected]);

  useEffect(() => {
    Animated.timing(flipAnim, {
      toValue: faceDown ? 0 : 1,
      duration: 280,
      useNativeDriver: true,
    }).start();
  }, [faceDown, flipAnim]);

  const dims =
    size === 'xs'
      ? { w: 32, h: 46, r: 6 }
      : size === 'sm'
        ? { w: 46, h: 66, r: 8 }
        : size === 'lg'
          ? { w: 80, h: 116, r: 12 }
          : { w: 64, h: 94, r: 10 };

  const borderColor =
    revealStatus === 'match'
      ? '#22C55E'
      : revealStatus === 'bluff'
        ? '#EF4444'
        : selected
          ? '#FDE047'
          : faceDown
            ? '#B45309'
            : '#FDE68A';

  const translateY = liftAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
  const scale = liftAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] });
  const frontScaleX = flipAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] });
  const backScaleX = flipAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] });

  const inner = (
    <Animated.View
      style={[
        styles.wrapper,
        {
          width: dims.w,
          height: dims.h,
          transform: [
            { rotate: `${tiltDeg}deg` },
            { translateY },
            { scale },
          ],
        },
        revealStatus === 'match' && styles.glowGreen,
        revealStatus === 'bluff' && styles.glowRed,
        selected && styles.glowGold,
      ]}
    >
      {/* Card Back */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.face,
          {
            borderRadius: dims.r,
            borderColor,
            borderWidth: selected || revealStatus ? 2.5 : 1.5,
            transform: [{ scaleX: backScaleX }],
          },
        ]}
      >
        <Image source={CARD_BACK} style={styles.img} resizeMode="cover" />
      </Animated.View>

      {/* Card Front */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.face,
          {
            borderRadius: dims.r,
            borderColor,
            borderWidth: selected || revealStatus ? 3 : 1.5,
            transform: [{ scaleX: frontScaleX }],
          },
        ]}
      >
        <Image source={CARD_SOURCES[kind]} style={styles.img} resizeMode="cover" />
        {revealStatus ? (
          <View
            style={[
              styles.tintOverlay,
              {
                backgroundColor:
                  revealStatus === 'match' ? 'rgba(34,197,94,0.22)' : 'rgba(239,68,68,0.28)',
              },
            ]}
          />
        ) : null}
      </Animated.View>
    </Animated.View>
  );

  if (!onPress) return inner;
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      {inner}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
  },
  face: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
    backgroundColor: '#1E140E',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  tintOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  glowGold: {
    shadowColor: '#FDE047',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 10,
    elevation: 8,
  },
  glowGreen: {
    shadowColor: '#22C55E',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 10,
    elevation: 8,
  },
  glowRed: {
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 10,
    elevation: 8,
  },
});
