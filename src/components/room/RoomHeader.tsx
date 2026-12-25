import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radii, Spacing, TouchTarget, Typography } from '@/theme';

interface RoomHeaderProps {
  roomCode: string;
  secondsLeft: number;
  phaseLabel: string;
  copied: boolean;
  onCopyCode: () => void;
  onOpenFriends: () => void;
  onOpenRules: () => void;
  onLeaveRoom: () => void;
}

export function RoomHeader({
  roomCode,
  secondsLeft,
  phaseLabel,
  copied,
  onCopyCode,
  onOpenFriends,
  onOpenRules,
  onLeaveRoom,
}: RoomHeaderProps) {
  return (
    <View style={styles.container}>
      {/* Top-left Timer Badge */}
      <View style={styles.timerBadge} accessibilityLabel={`Timer ${secondsLeft} seconds`}>
        <Ionicons
          name="time"
          size={15}
          color={secondsLeft > 0 && secondsLeft <= 5 ? '#FFE08A' : Colors.textInverse}
        />
        <Text
          style={[
            Typography.timer,
            styles.timerText,
            secondsLeft > 0 && secondsLeft <= 5 && styles.timerUrgent,
          ]}
        >
          {secondsLeft > 0 ? `${secondsLeft}s` : phaseLabel}
        </Text>
      </View>

      {/* Center Copyable Room Code */}
      <Pressable
        onPress={onCopyCode}
        accessibilityRole="button"
        accessibilityLabel={`Copy room code ${roomCode}`}
        style={({ pressed }) => [styles.codePill, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Text style={[Typography.micro, styles.codePrefix]}>ID</Text>
        <Text style={[Typography.caption, styles.codeValue]} numberOfLines={1}>
          {roomCode}
        </Text>
        <Ionicons
          name={copied ? 'checkmark' : 'copy-outline'}
          size={14}
          color={copied ? '#7BFFBF' : Colors.textInverse}
        />
      </Pressable>

      {/* Right Icon Actions */}
      <View style={styles.rightActions}>
        <Pressable
          onPress={onOpenFriends}
          accessibilityRole="button"
          accessibilityLabel="Open friends and invite"
          style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="person-add-outline" size={18} color={Colors.textInverse} />
        </Pressable>
        <Pressable
          onPress={onOpenRules}
          accessibilityRole="button"
          accessibilityLabel="Open game rules"
          style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="help-circle-outline" size={20} color={Colors.textInverse} />
        </Pressable>
        <Pressable
          onPress={onLeaveRoom}
          accessibilityRole="button"
          accessibilityLabel="Leave voice room"
          style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="exit-outline" size={19} color={Colors.textInverse} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  timerBadge: {
    minHeight: TouchTarget.min - 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.roomSurfaceOverlay,
    borderWidth: 1,
    borderColor: Colors.roomGlassBorder,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    minWidth: 72,
    justifyContent: 'center',
  },
  timerText: {
    color: Colors.textInverse,
    fontSize: 13,
  },
  timerUrgent: {
    color: Colors.goldLight,
  },
  codePill: {
    minHeight: TouchTarget.min - 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.roomGlassStrong,
    borderWidth: 1,
    borderColor: Colors.roomGlassBorder,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    flexShrink: 1,
  },
  codePrefix: {
    color: Colors.textInverseMuted,
  },
  codeValue: {
    color: Colors.textInverse,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.6,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radii.pill,
    backgroundColor: Colors.roomGlass,
    borderWidth: 1,
    borderColor: Colors.roomGlassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
