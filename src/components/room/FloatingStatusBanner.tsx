import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { CATEGORY_BY_ID } from '@/constants';
import { formatCleanRoomHeader } from '@/domain/matchmaking';
import { Radii, Shadows, Spacing } from '@/theme';
import type { CategoryId, GamePhase, PrivatePlayerState } from '@/types';

interface FloatingStatusBannerProps {
  roomCode: string;
  roundNumber: number;
  phase: GamePhase;
  activeCategory: CategoryId | null;
  privateState: PrivatePlayerState | null;
  isRanked: boolean;
  prizePool: number;
  copied?: boolean;
  onCopyCode?: () => void;
}

/**
 * Metallic royal-blue hanging room plaque matching UI reference 3:
 * corner gold rivets, ID header, active category, and ONLY local player's secret word.
 */
export function FloatingStatusBanner({
  roomCode,
  roundNumber: _roundNumber,
  phase,
  activeCategory,
  privateState,
  isRanked: _isRanked,
  prizePool: _prizePool,
  copied = false,
  onCopyCode,
}: FloatingStatusBannerProps) {
  const [wordHidden, setWordHidden] = useState(false);
  const category = activeCategory ? CATEGORY_BY_ID[activeCategory] : null;
  const showWord =
    privateState &&
    (phase === 'WORD_REVEAL' || phase === 'DISCUSSION' || phase === 'PLAYER_VOTE');

  return (
    <View style={styles.outerWrap}>
      {/* Gold hanging ropes */}
      <View style={styles.ropes} pointerEvents="none">
        <View style={styles.ropeLeft} />
        <View style={styles.ropeRight} />
      </View>

      <Pressable
        onPress={onCopyCode}
        disabled={!onCopyCode}
        style={[styles.plaqueOuter, Shadows.floating]}
      >
        <LinearGradient
          colors={['#2B7AE8', '#174EB0', '#103B8C']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.plaqueInner}
        >
          {/* Corner brass rivets */}
          <View style={[styles.rivet, styles.rivetTL]} />
          <View style={[styles.rivet, styles.rivetTR]} />
          <View style={[styles.rivet, styles.rivetBL]} />
          <View style={[styles.rivet, styles.rivetBR]} />

          <View style={styles.idRow}>
            <Text style={styles.idText}>{formatCleanRoomHeader(roomCode)}</Text>
            {onCopyCode ? (
              <Ionicons
                name={copied ? 'checkmark-circle' : 'copy-outline'}
                size={13}
                color={copied ? '#6EE7B7' : '#DBEAFE'}
              />
            ) : null}
          </View>

          <View style={styles.divider} />

          {showWord ? (
            <View style={styles.infoWrap}>
              {category ? (
                <Text style={styles.categoryText} numberOfLines={1}>
                  Category: {category.emoji} {category.label}
                </Text>
              ) : null}
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  setWordHidden((v) => !v);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={wordHidden ? 'Reveal secret word' : 'Hide secret word'}
                style={styles.wordToggle}
              >
                <Text style={styles.wordText} numberOfLines={1}>
                  My word:{' '}
                  <Text style={styles.wordStrong}>
                    {wordHidden ? '••••••' : (privateState.assignedWord ?? 'BLANK (No Word)')}
                  </Text>
                </Text>
                <Ionicons
                  name={wordHidden ? 'eye-outline' : 'eye-off-outline'}
                  size={13}
                  color="#DBEAFE"
                />
              </Pressable>
            </View>
          ) : (
            <Text style={styles.statusText} numberOfLines={1}>
              {phase === 'LOBBY'
                ? 'Tap Ready — starts automatically!'
                : phase === 'CATEGORY_VOTE'
                  ? 'Select a category (6s max)'
                  : phase === 'RESULTS'
                    ? 'Round finished — see Spy reveal!'
                    : 'Preparing next round...'}
            </Text>
          )}
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    marginTop: -6,
  },
  ropes: {
    width: '68%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    height: 8,
    paddingHorizontal: 14,
  },
  ropeLeft: {
    width: 3,
    height: 10,
    backgroundColor: '#C59B56',
    borderRadius: 2,
    transform: [{ rotate: '10deg' }],
  },
  ropeRight: {
    width: 3,
    height: 10,
    backgroundColor: '#C59B56',
    borderRadius: 2,
    transform: [{ rotate: '-10deg' }],
  },
  plaqueOuter: {
    width: '86%',
    maxWidth: 320,
    borderRadius: Radii.md + 2,
    borderWidth: 2,
    borderColor: '#7DB4FF',
    backgroundColor: '#0F3680',
    overflow: 'hidden',
  },
  plaqueInner: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    alignItems: 'center',
    gap: 3,
  },
  rivet: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FDE68A',
    borderWidth: 1,
    borderColor: '#92400E',
  },
  rivetTL: { top: 5, left: 6 },
  rivetTR: { top: 5, right: 6 },
  rivetBL: { bottom: 5, left: 6 },
  rivetBR: { bottom: 5, right: 6 },
  idRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  idText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  divider: {
    width: '88%',
    height: 1,
    backgroundColor: 'rgba(186,230,253,0.35)',
  },
  infoWrap: {
    alignItems: 'center',
    gap: 1,
  },
  categoryText: {
    color: '#E0F2FE',
    fontSize: 12,
    fontWeight: '800',
  },
  wordToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  wordText: {
    color: '#BAE6FD',
    fontSize: 12,
    fontWeight: '700',
  },
  wordStrong: {
    color: '#FEF08A',
    fontWeight: '900',
  },
  statusText: {
    color: '#E0F2FE',
    fontSize: 11.5,
    fontWeight: '700',
  },
});
