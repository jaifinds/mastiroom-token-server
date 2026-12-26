import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { TrickstersHatId } from '@/types/tricksters';

interface TrickstersAvatarBustProps {
  name: string;
  hatId: TrickstersHatId;
  size?: 'sm' | 'md' | 'lg';
  isActiveTurn?: boolean;
  isEliminated?: boolean;
  isOwner?: boolean;
  fusesRemaining?: number;
  handCount?: number;
  showStats?: boolean;
}

const PERSONA_STYLE: Record<
  TrickstersHatId,
  {
    title: string;
    vest: readonly [string, string];
    accent: string;
    crownIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  fedora: {
    title: 'Velvet Fedora',
    vest: ['#7C2D12', '#451A03'],
    accent: '#F59E0B',
    crownIcon: 'ribbon',
  },
  tophat: {
    title: 'Amber Top Hat',
    vest: ['#1E3A8A', '#0F172A'],
    accent: '#FBBF24',
    crownIcon: 'prism',
  },
  visor: {
    title: 'Cyan Visor',
    vest: ['#0E7490', '#083344'],
    accent: '#38BDF8',
    crownIcon: 'glasses',
  },
  crown: {
    title: 'Starlight Crown',
    vest: ['#581C87', '#2E1065'],
    accent: '#FDE047',
    crownIcon: 'star',
  },
};

/**
 * Original copyright-safe 3D-shaded tavern duelist persona bust (ZERO animalIP).
 * Features layered hat/crest, glowing visor eyes, waistcoat shoulders, subtle breathing
 * idle bob, active-turn spotlight aura, eliminated soot tint, and 3/3 fuse lights.
 */
export function TrickstersAvatarBust({
  name,
  hatId,
  size = 'md',
  isActiveTurn = false,
  isEliminated = false,
  isOwner = false,
  fusesRemaining = 3,
  handCount,
  showStats = true,
}: TrickstersAvatarBustProps) {
  const persona = PERSONA_STYLE[hatId] ?? PERSONA_STYLE.fedora;
  const bobAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bobAnim, { toValue: -3, duration: 1500, useNativeDriver: true }),
        Animated.timing(bobAnim, { toValue: 0, duration: 1500, useNativeDriver: true }),
      ]),
    );
    bobLoop.start();
    return () => bobLoop.stop();
  }, [bobAnim]);

  useEffect(() => {
    if (!isActiveTurn) {
      pulseAnim.setValue(0);
      return;
    }
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [isActiveTurn, pulseAnim]);

  const scale = size === 'lg' ? 1.55 : size === 'sm' ? 0.78 : 1;
  const headSize = Math.round(44 * scale);
  const bodyW = Math.round(66 * scale);
  const bodyH = Math.round(34 * scale);

  return (
    <View style={[styles.wrap, isEliminated && styles.eliminated]}>
      {/* Turn spotlight glow ring */}
      {isActiveTurn ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.glowRing,
            {
              width: headSize + 24,
              height: headSize + 24,
              borderRadius: (headSize + 24) / 2,
              opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.9] }),
              transform: [
                { scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.1] }) },
              ],
            },
          ]}
        />
      ) : null}

      {/* Layered animated character bust */}
      <Animated.View
        style={[
          styles.figure,
          { transform: [{ translateY: isEliminated ? 0 : bobAnim }] },
        ]}
      >
        {/* Stylish hat/crest accent */}
        <View
          style={[
            styles.hatBand,
            {
              borderColor: isEliminated ? '#64748B' : persona.accent,
              paddingHorizontal: Math.round(8 * scale),
              paddingVertical: Math.round(2 * scale),
              marginBottom: -Math.round(8 * scale),
            },
          ]}
        >
          <Ionicons
            name={persona.crownIcon}
            size={Math.round(13 * scale)}
            color={isEliminated ? '#94A3B8' : persona.accent}
          />
        </View>

        {/* Rounded stylized mask head */}
        <LinearGradient
          colors={isEliminated ? ['#475569', '#1E293B'] : ['#FFF8EB', '#E2C9A3']}
          style={[
            styles.head,
            {
              width: headSize,
              height: headSize,
              borderRadius: headSize / 2,
              borderColor: isActiveTurn ? '#FDE047' : isEliminated ? '#64748B' : persona.accent,
            },
          ]}
        >
          <View style={[styles.maskBand, { backgroundColor: isEliminated ? '#1E293B' : '#0F172A' }]}>
            <View
              style={[
                styles.eyeDot,
                { backgroundColor: isEliminated ? '#94A3B8' : persona.accent },
              ]}
            />
            <View
              style={[
                styles.eyeDot,
                { backgroundColor: isEliminated ? '#94A3B8' : persona.accent },
              ]}
            />
          </View>
        </LinearGradient>

        {/* Tavern waistcoat shoulders */}
        <LinearGradient
          colors={isEliminated ? ['#334155', '#0F172A'] : persona.vest}
          style={[
            styles.shoulders,
            {
              width: bodyW,
              height: bodyH,
              borderTopLeftRadius: Math.round(24 * scale),
              borderTopRightRadius: Math.round(24 * scale),
              marginTop: -Math.round(6 * scale),
              borderColor: isEliminated ? '#64748B' : persona.accent,
            },
          ]}
        >
          <View style={styles.lapel} />
        </LinearGradient>
      </Animated.View>

      {/* Player nameplate & 3/3 fuse counter matching f_11 / f_21 */}
      {showStats ? (
        <View style={styles.plate}>
          <View style={styles.nameRow}>
            {isOwner ? (
              <View style={styles.ownerChip}>
                <Text style={styles.ownerChipText}>Owner</Text>
              </View>
            ) : null}
            <Text style={styles.nameText} numberOfLines={1}>
              {name}
            </Text>
          </View>

          <View style={styles.metaRow}>
            {isEliminated ? (
              <Text style={styles.outBadge}>OUT</Text>
            ) : (
              <View style={styles.fusePill}>
                <Ionicons name="flame" size={10} color="#4ADE80" />
                <Text style={styles.fuseText}>{fusesRemaining}/3</Text>
              </View>
            )}
            {typeof handCount === 'number' && !isEliminated ? (
              <View style={styles.cardBadge}>
                <Ionicons name="albums" size={10} color="#FDE68A" />
                <Text style={styles.cardBadgeText}>{handCount}</Text>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
  },
  eliminated: {
    opacity: 0.62,
  },
  glowRing: {
    position: 'absolute',
    top: 4,
    borderWidth: 2.5,
    borderColor: '#FDE047',
    backgroundColor: 'rgba(253,224,71,0.16)',
  },
  figure: {
    alignItems: 'center',
  },
  hatBand: {
    zIndex: 3,
    backgroundColor: '#1E140E',
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  head: {
    zIndex: 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  maskBand: {
    width: '100%',
    height: '38%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 6,
  },
  eyeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  shoulders: {
    borderWidth: 1.5,
    borderBottomWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  lapel: {
    width: 10,
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  plate: {
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    gap: 1,
    maxWidth: 112,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ownerChip: {
    backgroundColor: '#FB923C',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 0.5,
  },
  ownerChipText: {
    color: '#431407',
    fontSize: 8,
    fontWeight: '900',
  },
  nameText: {
    color: '#F8FAFC',
    fontSize: 10.5,
    fontWeight: '800',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  fusePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  fuseText: {
    color: '#86EFAC',
    fontSize: 9.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  outBadge: {
    color: '#FCA5A5',
    fontSize: 9.5,
    fontWeight: '900',
  },
  cardBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  cardBadgeText: {
    color: '#FDE68A',
    fontSize: 9.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
});
