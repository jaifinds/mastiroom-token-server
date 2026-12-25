import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';

type ButtonVariant = 'primary' | 'success' | 'danger' | 'gold' | 'secondary' | 'ghost';

interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  fullWidth?: boolean;
  compact?: boolean;
}

const VARIANT_COLORS: Record<
  ButtonVariant,
  { bg: string; border: string; text: string; pressedBg: string }
> = {
  primary: {
    bg: Colors.primary,
    border: Colors.primaryDark,
    text: Colors.textInverse,
    pressedBg: Colors.primaryDark,
  },
  success: {
    bg: Colors.success,
    border: Colors.successDark,
    text: Colors.textInverse,
    pressedBg: Colors.successDark,
  },
  danger: {
    bg: Colors.danger,
    border: Colors.dangerDark,
    text: Colors.textInverse,
    pressedBg: Colors.dangerDark,
  },
  gold: {
    bg: Colors.gold,
    border: Colors.goldDark,
    text: '#3A2300',
    pressedBg: '#E19D04',
  },
  secondary: {
    bg: Colors.surface,
    border: Colors.border,
    text: Colors.textPrimary,
    pressedBg: Colors.surfaceTint,
  },
  ghost: {
    bg: 'rgba(255,255,255,0.18)',
    border: 'rgba(255,255,255,0.38)',
    text: Colors.textInverse,
    pressedBg: 'rgba(255,255,255,0.28)',
  },
};

export function AppButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  style,
  accessibilityLabel,
  fullWidth = false,
  compact = false,
}: AppButtonProps) {
  const palette = VARIANT_COLORS[variant];
  const isBlocked = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isBlocked}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.regular,
        fullWidth && styles.fullWidth,
        {
          backgroundColor: pressed && !isBlocked ? palette.pressedBg : palette.bg,
          borderColor: palette.border,
          opacity: isBlocked ? 0.56 : 1,
          transform: [{ scale: pressed && !isBlocked ? 0.98 : 1 }],
        },
        variant !== 'ghost' && Shadows.button,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : (
        <View style={styles.content}>
          {icon ? <View style={styles.icon}>{icon}</View> : null}
          <Text
            numberOfLines={1}
            style={[
              compact ? Typography.caption : Typography.bodyBold,
              styles.label,
              { color: palette.text },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: TouchTarget.min,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  regular: {
    minHeight: TouchTarget.control,
    paddingVertical: Spacing.sm,
  },
  compact: {
    minHeight: TouchTarget.min,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  fullWidth: {
    width: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    marginRight: Spacing.xs,
  },
  label: {
    letterSpacing: 0.2,
  },
});
