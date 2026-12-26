import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface TrickstersTableReactionsProps {
  onSendReaction: (label: string) => void;
}

const REACTIONS = [
  { id: 'bluff', icon: 'flame-outline', label: 'Bluff!', color: '#FB923C' },
  { id: 'nice', icon: 'sparkles-outline', label: 'Nice!', color: '#38BDF8' },
  { id: 'sweat', icon: 'eye-outline', label: 'Sus!', color: '#FDE047' },
] as const;

/**
 * Compact right-edge table taunt/reaction strip echoing frame f_12
 * (free table bullet reactions — zero fake coin deductions!).
 */
export function TrickstersTableReactions({ onSendReaction }: TrickstersTableReactionsProps) {
  return (
    <View style={styles.rail}>
      {REACTIONS.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => onSendReaction(item.label)}
          accessibilityRole="button"
          accessibilityLabel={`Send ${item.label} reaction`}
          style={styles.pill}
        >
          <Ionicons name={item.icon} size={14} color={item.color} />
          <Text style={styles.txt}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.7)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  txt: {
    color: '#F8FAFC',
    fontSize: 10.5,
    fontWeight: '800',
  },
});
