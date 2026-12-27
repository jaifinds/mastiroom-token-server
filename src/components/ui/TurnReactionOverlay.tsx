import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { TurnReactionEvent } from '@/domain/turnReactions';

interface TurnReactionOverlayProps {
  activeEvent: TurnReactionEvent | null;
}

/**
 * Animated flying **Egg** throw (with splat burst) or **Rose** shimmer glow
 * plus an ephemeral auto-fading notice pill (`"<Sender> threw an egg on <Target>"`
 * / `"<Sender> sent a rose to <Target>"`).
 */
export function TurnReactionOverlay({ activeEvent }: TurnReactionOverlayProps) {
  const flight = useRef(new Animated.Value(0)).current;
  const noticeOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!activeEvent) {
      flight.setValue(0);
      noticeOpacity.setValue(0);
      return;
    }

    flight.setValue(0);
    noticeOpacity.setValue(0);
    const anim = Animated.parallel([
      Animated.timing(flight, {
        toValue: 1,
        duration: 1050,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(noticeOpacity, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.delay(3200),
        Animated.timing(noticeOpacity, { toValue: 0, duration: 520, useNativeDriver: true }),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [activeEvent, flight, noticeOpacity]);

  if (!activeEvent) return null;

  const isEgg = activeEvent.kind === 'egg';
  const translateX = flight.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-110, 0, 12] });
  const translateY = flight.interpolate({ inputRange: [0, 0.45, 0.85, 1], outputRange: [90, -56, 8, 0] });
  const spin = flight.interpolate({ inputRange: [0, 1], outputRange: ['0deg', isEgg ? '540deg' : '180deg'] });
  const scale = flight.interpolate({ inputRange: [0, 0.75, 0.9, 1], outputRange: [0.65, 1.25, 1.5, 0.95] });
  const glyphOpacity = flight.interpolate({ inputRange: [0, 0.82, 1], outputRange: [1, 1, 0] });

  return (
    <View pointerEvents="none" style={styles.layer}>
      {/* Flying projectile + splat/shimmer ring */}
      <Animated.View
        style={[
          styles.projectile,
          isEgg ? styles.eggAura : styles.roseAura,
          {
            opacity: glyphOpacity,
            transform: [{ translateX }, { translateY }, { rotate: spin }, { scale }],
          },
        ]}
      >
        <Text style={styles.glyph}>{isEgg ? '🥚' : '🌹'}</Text>
        <Text style={styles.burstTiny}>{isEgg ? '💥' : '✨'}</Text>
      </Animated.View>

      {/* Short-lived ephemeral notice pill */}
      <Animated.View
        style={[
          styles.noticePill,
          isEgg ? styles.noticeEgg : styles.noticeRose,
          { opacity: noticeOpacity },
        ]}
      >
        <Text style={styles.noticeTxt} numberOfLines={1}>
          {isEgg ? '🥚 ' : '🌹 '}
          {activeEvent.noticeText}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
  },
  projectile: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 999,
    borderWidth: 2,
  },
  eggAura: {
    backgroundColor: 'rgba(254,243,199,0.92)',
    borderColor: '#F59E0B',
  },
  roseAura: {
    backgroundColor: 'rgba(255,228,230,0.92)',
    borderColor: '#F43F5E',
  },
  glyph: { fontSize: 34 },
  burstTiny: { fontSize: 18, marginLeft: -4 },
  noticePill: {
    position: 'absolute',
    bottom: '22%',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1.5,
    maxWidth: '90%',
  },
  noticeEgg: {
    backgroundColor: 'rgba(120,53,15,0.92)',
    borderColor: '#FDE047',
  },
  noticeRose: {
    backgroundColor: 'rgba(136,19,55,0.92)',
    borderColor: '#FDA4AF',
  },
  noticeTxt: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
});
