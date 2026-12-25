import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';

interface QuickActionRowProps {
  onOpenRanking: () => void;
  onDailyCheckIn: () => void;
  isDailyClaimed: boolean;
  onOpenFriends: () => void;
  friendCount: number;
  onOpenJoinCode: () => void;
}

export function QuickActionRow({
  onOpenRanking,
  onDailyCheckIn,
  isDailyClaimed,
  onOpenFriends,
  friendCount,
  onOpenJoinCode,
}: QuickActionRowProps) {
  return (
    <View style={styles.row}>
      <QuickTile
        label="Ranking"
        status="Top 6"
        icon="trophy"
        iconColor={Colors.goldDark}
        iconBg={Colors.goldSoft}
        onPress={onOpenRanking}
      />
      <QuickTile
        label="Check-in"
        status={isDailyClaimed ? 'Done' : '+100'}
        icon={isDailyClaimed ? 'checkmark-circle' : 'calendar'}
        iconColor={isDailyClaimed ? Colors.successDark : Colors.primaryDark}
        iconBg={isDailyClaimed ? Colors.successSoft : Colors.primarySoft}
        highlight={!isDailyClaimed}
        onPress={onDailyCheckIn}
      />
      <QuickTile
        label="Friends"
        status={`${friendCount} added`}
        icon="people"
        iconColor={Colors.primaryDark}
        iconBg={Colors.primarySoft}
        onPress={onOpenFriends}
      />
      <QuickTile
        label="Join"
        status="Rooms"
        icon="enter"
        iconColor={Colors.successDark}
        iconBg={Colors.successSoft}
        onPress={onOpenJoinCode}
      />
    </View>
  );
}

interface QuickTileProps {
  label: string;
  status: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
  highlight?: boolean;
  onPress: () => void;
}

function QuickTile({
  label,
  status,
  icon,
  iconColor,
  iconBg,
  highlight = false,
  onPress,
}: QuickTileProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${status}`}
      style={({ pressed }) => [
        styles.tile,
        Shadows.card,
        highlight && styles.tileHighlight,
        { opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={18} color={iconColor} />
      </View>
      <Text style={[Typography.caption, styles.label]} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={[
          Typography.micro,
          styles.status,
          highlight && { color: Colors.primaryDark },
        ]}
        numberOfLines={1}
      >
        {status}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 6,
  },
  tile: {
    flex: 1,
    minHeight: TouchTarget.control + 20,
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: 3,
    gap: 2,
  },
  tileHighlight: {
    borderColor: Colors.primaryLight,
    backgroundColor: '#F5FAFF',
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 1,
  },
  label: {
    color: Colors.textPrimary,
    fontSize: 11.5,
  },
  status: {
    color: Colors.textMuted,
    fontSize: 10,
  },
});
