import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';

interface CoinPillProps {
  balance: number;
  onAddPress: () => void;
}

export function CoinPill({ balance, onAddPress }: CoinPillProps) {
  return (
    <Pressable
      onPress={onAddPress}
      accessibilityRole="button"
      accessibilityLabel={`Coin balance ${balance}. Tap to earn or buy coins.`}
      style={({ pressed }) => [
        styles.container,
        Shadows.card,
        { opacity: pressed ? 0.88 : 1 },
      ]}
    >
      <View style={styles.coinIcon}>
        <Ionicons name="sparkles" size={13} color="#5B3800" />
      </View>
      <Text style={[Typography.coinValue, styles.balance]} numberOfLines={1}>
        {balance.toLocaleString()}
      </Text>
      <View style={styles.plusBtn}>
        <Ionicons name="add" size={15} color={Colors.textInverse} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: TouchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.goldSoft,
    borderWidth: 1.5,
    borderColor: Colors.goldLight,
    borderRadius: Radii.pill,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.xs,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
  },
  coinIcon: {
    width: 22,
    height: 22,
    borderRadius: Radii.pill,
    backgroundColor: Colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balance: {
    color: '#623C00',
    minWidth: 32,
  },
  plusBtn: {
    width: 26,
    height: 26,
    borderRadius: Radii.pill,
    backgroundColor: Colors.goldDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
