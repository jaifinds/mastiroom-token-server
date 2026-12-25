import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';

interface ModeCardProps {
  title: string;
  subtitle: string;
  iconName: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconColor: string;
  badgeText?: string;
  badgeColor?: string;
  badgeTextColor?: string;
  onPress: () => void;
  disabled?: boolean;
}

export function ModeCard({
  title,
  subtitle,
  iconName,
  iconBg,
  iconColor,
  badgeText,
  badgeColor = Colors.primarySoft,
  badgeTextColor = Colors.primaryDark,
  onPress,
  disabled = false,
}: ModeCardProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      style={({ pressed }) => [
        styles.card,
        Shadows.card,
        {
          opacity: disabled ? 0.6 : pressed ? 0.94 : 1,
          transform: [{ scale: pressed && !disabled ? 0.985 : 1 }],
        },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
        <Ionicons name={iconName} size={24} color={iconColor} />
      </View>

      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={[Typography.cardTitle, styles.title]} numberOfLines={1}>
            {title}
          </Text>
          {badgeText ? (
            <View style={[styles.badge, { backgroundColor: badgeColor }]}>
              <Text style={[Typography.micro, { color: badgeTextColor }]} numberOfLines={1}>
                {badgeText}
              </Text>
            </View>
          ) : null}
        </View>
        <Text style={[Typography.caption, styles.subtitle]} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>

      <Ionicons name="chevron-forward" size={20} color={Colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: TouchTarget.control + 16,
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: 2,
    flexWrap: 'wrap',
  },
  title: {
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  badge: {
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontWeight: '500',
  },
});
