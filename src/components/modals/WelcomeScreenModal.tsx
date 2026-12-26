import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { BrandEmblem } from '@/components/ui/BrandEmblem';
import { ECONOMY_CONFIG, STAKES_CONFIG } from '@/constants';
import { Radii, Shadows, Spacing } from '@/theme';

interface WelcomeScreenModalProps {
  visible: boolean;
  displayName: string;
  onContinue: () => void;
}

/**
 * Shown strictly ONCE per device/app install after the first successful login
 * (even when signing in with an existing/returning account ID).
 */
export function WelcomeScreenModal({
  visible,
  displayName,
  onContinue,
}: WelcomeScreenModalProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent={false} animationType="fade" statusBarTranslucent>
      <LinearGradient
        colors={['#2563EB', '#1844B0', '#0B2362']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={[
          styles.root,
          {
            paddingTop: Math.max(Spacing.xl, insets.top + Spacing.md),
            paddingBottom: Math.max(Spacing.xl, insets.bottom + Spacing.md),
          },
        ]}
      >
        <View style={styles.orbTop} pointerEvents="none" />
        <View style={styles.orbBottom} pointerEvents="none" />

        <View style={styles.content}>
          <View style={styles.logoWrap}>
            <BrandEmblem size={108} />
          </View>

          <View style={styles.taglinePill}>
            <Text style={styles.taglineText}>Dimag Lagao, Games Khelo!</Text>
          </View>

          <View style={styles.titleBlock}>
            <Text style={styles.welcome}>Welcome to MastiRoom,</Text>
            <Text style={styles.name} numberOfLines={1}>
              {displayName}!
            </Text>
            <Text style={styles.sub}>
              Jump into live voice social deduction or chill hangout rooms with real players.
            </Text>
          </View>

          <View style={styles.highlights}>
            <HighlightRow
              icon="mic"
              iconBg="#38BDF8"
              title="Who's the Spy & Wordless Spy"
              desc="3–6 player turn-by-turn live voice rounds with blind spy privacy."
            />
            <HighlightRow
              icon="trophy"
              iconBg="#FACC15"
              title="Win 2× Coins"
              desc={`Classic ${STAKES_CONFIG.classic.entryFee} Coins & Ranked ${STAKES_CONFIG.ranked.entryFee} Coins stakes • Leaving mid-game costs ${ECONOMY_CONFIG.earlyExitPenaltyCoins} Coins.`}
            />
            <HighlightRow
              icon="people"
              iconBg="#4ADE80"
              title="Live Voice Hangouts"
              desc="Create or quick-join open 8-seat audio rooms anytime."
            />
          </View>

          <Pressable
            onPress={onContinue}
            accessibilityRole="button"
            accessibilityLabel="Get started in MastiRoom"
            style={({ pressed }) => [
              styles.ctaWrap,
              Shadows.hero,
              { opacity: pressed ? 0.92 : 1 },
            ]}
          >
            <LinearGradient
              colors={['#FFD95E', '#F59E0B', '#D97706']}
              style={styles.cta}
            >
              <Text style={styles.ctaText}>Let&apos;s Play!</Text>
              <Ionicons name="arrow-forward" size={20} color="#451A03" />
            </LinearGradient>
          </Pressable>
        </View>
      </LinearGradient>
    </Modal>
  );
}

function HighlightRow({
  icon,
  iconBg,
  title,
  desc,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  title: string;
  desc: string;
}) {
  return (
    <View style={styles.featureCard}>
      <View style={[styles.featureIcon, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={20} color="#0F172A" />
      </View>
      <View style={styles.featureCopy}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureDesc}>{desc}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  orbTop: {
    position: 'absolute',
    top: -60,
    right: -50,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(196,181,253,0.18)',
  },
  orbBottom: {
    position: 'absolute',
    bottom: -70,
    left: -60,
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(56,189,248,0.14)',
  },
  content: {
    alignItems: 'center',
    gap: Spacing.lg,
  },
  logoWrap: {
    width: 112,
    height: 112,
    borderRadius: 34,
    overflow: 'hidden',
    borderWidth: 4,
    borderColor: '#FEF08A',
    backgroundColor: '#1141A5',
    ...Shadows.hero,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  taglinePill: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(254,240,138,0.55)',
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
  },
  taglineText: {
    color: '#FEF08A',
    fontSize: 13.5,
    fontWeight: '900',
  },
  titleBlock: {
    alignItems: 'center',
    gap: 3,
  },
  welcome: {
    color: '#E0F2FE',
    fontSize: 18,
    fontWeight: '700',
  },
  name: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
    textAlign: 'center',
  },
  sub: {
    color: 'rgba(224,242,254,0.88)',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 4,
  },
  highlights: {
    width: '100%',
    gap: Spacing.sm,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(186,230,253,0.32)',
    borderRadius: Radii.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 4,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureCopy: {
    flex: 1,
    gap: 1,
  },
  featureTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  featureDesc: {
    color: '#BAE6FD',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  ctaWrap: {
    width: '100%',
    borderRadius: Radii.pill,
    borderWidth: 2,
    borderColor: '#FFFBEB',
    borderBottomWidth: 5,
    borderBottomColor: '#92400E',
    overflow: 'hidden',
    marginTop: Spacing.xs,
  },
  cta: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    color: '#451A03',
    fontSize: 18,
    fontWeight: '900',
  },
});
