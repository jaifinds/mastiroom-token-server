import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';

interface CreateRoomModalProps {
  visible: boolean;
  isBusy: boolean;
  onClose: () => void;
  onCreate: (options: {
    isPrivate: boolean;
    customCode?: string;
    targetPlayerCount: number;
  }) => void;
}

const PLAYER_COUNT_OPTIONS = [3, 4, 5, 6] as const;

export function CreateRoomModal({ visible, isBusy, onClose, onCreate }: CreateRoomModalProps) {
  const [customCode, setCustomCode] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [targetPlayerCount, setTargetPlayerCount] = useState<number>(6);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = () => {
    const cleaned = customCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length > 0 && (cleaned.length < 4 || cleaned.length > 6)) {
      setValidationError('Use 4–6 letters/numbers, or leave blank for a random code.');
      return;
    }
    setValidationError(null);
    onCreate({
      isPrivate,
      customCode: cleaned.length > 0 ? cleaned : undefined,
      targetPlayerCount,
    });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, Shadows.hero]}>
          <View style={styles.header}>
            <Text style={[Typography.screenTitle, styles.title]}>Create Room</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close create room modal"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <Text style={[Typography.caption, styles.label]}>Room Size (Min 3, Max 6)</Text>
          <View style={styles.countRow}>
            {PLAYER_COUNT_OPTIONS.map((count) => {
              const active = targetPlayerCount === count;
              return (
                <Pressable
                  key={count}
                  onPress={() => setTargetPlayerCount(count)}
                  style={[styles.countPill, active && styles.countPillActive]}
                >
                  <Text
                    style={[
                      Typography.bodyBold,
                      { color: active ? Colors.textInverse : Colors.textSecondary },
                    ]}
                  >
                    {count}
                  </Text>
                  <Text
                    style={[
                      Typography.micro,
                      { color: active ? Colors.textInverseMuted : Colors.textMuted },
                    ]}
                  >
                    players
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[Typography.caption, styles.label]}>Custom Room Code (optional)</Text>
          <TextInput
            value={customCode}
            onChangeText={(text) => {
              setCustomCode(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
              setValidationError(null);
            }}
            placeholder="e.g. SPY420"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="characters"
            maxLength={6}
            style={styles.input}
          />
          {validationError ? (
            <Text style={[Typography.caption, styles.error]}>{validationError}</Text>
          ) : null}

          <View style={styles.switchRow}>
            <View style={styles.switchCopy}>
              <Text style={[Typography.bodyBold, styles.switchTitle]}>Private Room</Text>
              <Text style={[Typography.caption, styles.switchDesc]}>
                Only friends with your code can join.
              </Text>
            </View>
            <Switch
              value={isPrivate}
              onValueChange={setIsPrivate}
              trackColor={{ false: Colors.border, true: Colors.primaryLight }}
              thumbColor={isPrivate ? Colors.primary : Colors.surface}
            />
          </View>

          <AppButton
            label={`Create ${targetPlayerCount}-Player Room`}
            variant="primary"
            fullWidth
            loading={isBusy}
            onPress={handleSubmit}
          />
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
  label: {
    color: Colors.textSecondary,
  },
  countRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  countPill: {
    flex: 1,
    minHeight: 54,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.homeBackgroundAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  input: {
    minHeight: TouchTarget.control,
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 1.6,
  },
  error: {
    color: Colors.dangerDark,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  switchCopy: {
    flex: 1,
  },
  switchTitle: {
    color: Colors.textPrimary,
  },
  switchDesc: {
    color: Colors.textSecondary,
    fontWeight: '500',
  },
});
