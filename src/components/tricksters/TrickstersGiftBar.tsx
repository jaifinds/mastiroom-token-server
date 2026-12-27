import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TRICKSTERS_GIFTS } from '@/domain/trickstersCafe';
import type { TrickstersPlayerSeat } from '@/types/tricksters';

interface TrickstersGiftBarProps {
  opponents: TrickstersPlayerSeat[];
  coinBalance: number;
  onSendGift: (target: TrickstersPlayerSeat, giftId: 'egg' | 'flower' | 'bomb_toast', costCoins: number) => void;
}

/**
 * Right-side compact Gift Bar matching the recording (`u_reveal.jpg`, `u_boom.jpg`, `u_spec.jpg`):
 * `To: <Player> v` dropdown selector + `Egg 50`, `Rose 50`, `Boom 200`.
 * Strictly backed by real CoinEconomyService — zero fake coin mutations.
 */
export function TrickstersGiftBar({
  opponents,
  coinBalance,
  onSendGift,
}: TrickstersGiftBarProps) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  if (opponents.length === 0) return null;

  const target = opponents[selectedIdx % opponents.length];

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => setSelectedIdx((i) => (i + 1) % opponents.length)}
        accessibilityRole="button"
        accessibilityLabel="Switch gift recipient"
        style={styles.recipientRow}
      >
        <Text style={styles.toLbl}>To</Text>
        <Text style={styles.targetName} numberOfLines={1}>
          {target.displayName}
        </Text>
        <Ionicons name="chevron-down" size={13} color="#CBD5E1" />
      </Pressable>

      <View style={styles.giftsRow}>
        {TRICKSTERS_GIFTS.map((gift) => {
          const affordable = coinBalance >= gift.costCoins;
          return (
            <Pressable
              key={gift.id}
              onPress={() => onSendGift(target, gift.id, gift.costCoins)}
              accessibilityRole="button"
              accessibilityLabel={`Send ${gift.label} for ${gift.costCoins} coins`}
              style={[styles.giftBtn, !affordable && { opacity: 0.45 }]}
            >
              <Ionicons name={gift.icon} size={18} color={gift.accent} />
              <Text style={styles.costTxt}>{gift.costCoins}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 6,
    gap: 5,
    width: 148,
  },
  recipientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  toLbl: { color: '#CBD5E1', fontSize: 10.5, fontWeight: '700' },
  targetName: { color: '#FDE68A', fontSize: 11, fontWeight: '900', flex: 1 },
  giftsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  giftBtn: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 8,
    paddingVertical: 4,
    gap: 1,
  },
  costTxt: {
    color: '#FDE047',
    fontSize: 9.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
});
