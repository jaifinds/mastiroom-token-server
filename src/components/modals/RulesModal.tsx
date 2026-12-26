import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';

interface RulesModalProps {
  visible: boolean;
  onClose: () => void;
}

const RULES = [
  '1. 3 to 6 players join a live voice room and tap Ready. Matches auto-start shortly after everyone is ready.',
  '2. Everyone gets up to 6 seconds to vote for a category (Food, Life, Nature, Entertainment, Desi Culture, or Random).',
  '3. In Who’s the Spy, Civilians share one word and the Spy gets a related word—blind! In Wordless Spy, the Spy receives BLANK (no word).',
  '4. Speak one by one in random turn order without saying your secret word (chat also blocks leaking your own word!).',
  '5. After all speaking turns finish, voting starts automatically. Tap your suspect’s DP and press Confirm Vote.',
  '6. Winners earn 2× coins; losing earns 0 coins. Leaving mid-game deducts an early-exit penalty.',
];

export function RulesModal({ visible, onClose }: RulesModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, Shadows.hero]}>
          <View style={styles.header}>
            <Text style={[Typography.screenTitle, styles.title]}>How to Play</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close rules"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.list}>
            {RULES.map((rule) => (
              <Text key={rule} style={[Typography.body, styles.rule]}>
                {rule}
              </Text>
            ))}
          </View>

          <AppButton label="Got It!" variant="primary" fullWidth onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.backdrop,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: Spacing.sm,
  },
  rule: {
    color: Colors.textSecondary,
  },
});
