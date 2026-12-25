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
  '1. Six players join a live voice room and tap Ready.',
  '2. Everyone gets 7 seconds to vote for a category (Food, Life, Nature, Entertainment, or Desi Culture).',
  '3. Five Civilians share one secret word. One Spy receives a closely related decoy word—and is NOT told they are the Spy!',
  '4. Take turns giving short voice clues without saying your word directly.',
  '5. In the Vote phase, tap your suspect and press Confirm Vote.',
  '6. Catch the Spy to win coins! If the Spy survives or the vote ties, the Spy wins.',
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
