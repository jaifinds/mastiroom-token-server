import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radii, Spacing, Typography } from '@/theme';
import type { RankTier } from '@/types';

const RANK_STYLE: Record<RankTier, { bg: string; text: string; border: string }> = {
  Bronze: { bg: '#EFE3D7', text: '#6D431E', border: '#D7BCA3' },
  Silver: { bg: '#EAF0F6', text: '#42526B', border: '#C9D6E5' },
  Gold: { bg: Colors.goldSoft, text: '#8C5B00', border: Colors.goldLight },
  Platinum: { bg: '#E3F7F4', text: '#0B6B63', border: '#A7E2D9' },
  Diamond: { bg: '#E3EEFF', text: '#1646A8', border: '#A8CBFF' },
  Legend: { bg: '#FFF0C2', text: '#7A3E00', border: Colors.gold },
};

interface RankChipProps {
  rank: RankTier;
  compact?: boolean;
}

export function RankChip({ rank, compact = false }: RankChipProps) {
  const palette = RANK_STYLE[rank];
  return (
    <View
      style={[
        styles.chip,
        compact && styles.compact,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          compact ? Typography.micro : Typography.caption,
          { color: palette.text, fontWeight: '800' },
        ]}
      >
        {rank.toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  compact: {
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
});
