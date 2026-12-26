import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { ActiveRoomSummary } from '@/types';

interface JoinCodeModalProps {
  visible: boolean;
  isBusy: boolean;
  activeRooms: ActiveRoomSummary[];
  onClose: () => void;
  onJoin: (code: string) => Promise<{ ok: boolean; error?: string }>;
}

export function JoinCodeModal({
  visible,
  isBusy,
  activeRooms,
  onClose,
  onJoin,
}: JoinCodeModalProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleJoin = async (targetCode: string) => {
    const cleaned = targetCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4 || cleaned.length > 6) {
      setError('Please enter a 4–6 character room code.');
      return;
    }
    setError(null);
    const res = await onJoin(cleaned);
    if (!res.ok) {
      setError(res.error ?? 'Could not join that room.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, Shadows.hero]}>
          <View style={styles.header}>
            <Text style={[Typography.screenTitle, styles.title]}>Join Room</Text>
            <Pressable
              onPress={() => {
                setError(null);
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Close join room modal"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          <Text style={[Typography.caption, styles.subtitle]}>
            Enter a 4–6 character room code or pick an active room below.
          </Text>

          <TextInput
            value={code}
            onChangeText={(text) => {
              setCode(text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
              setError(null);
            }}
            placeholder="ABC123"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="characters"
            maxLength={6}
            style={styles.input}
          />

          {error ? <Text style={[Typography.caption, styles.error]}>{error}</Text> : null}

          <AppButton
            label="Join by Code"
            variant="primary"
            fullWidth
            loading={isBusy}
            onPress={() => {
              void handleJoin(code);
            }}
          />

          {/* Live Active Rooms (zero fake/mock rooms in production) */}
          {activeRooms.length > 0 ? (
            <View style={styles.roomsSection}>
              <Text style={[Typography.micro, styles.sectionTitle]}>ACTIVE PUBLIC ROOMS</Text>
              <ScrollView style={styles.roomsScroll} showsVerticalScrollIndicator={false}>
                <View style={styles.roomsList}>
                  {activeRooms.map((r) => (
                    <View key={r.roomId} style={styles.roomRow}>
                      <View style={styles.roomCopy}>
                        <Text style={[Typography.bodyBold, styles.roomCode]}>{r.roomCode}</Text>
                        <Text style={[Typography.micro, styles.roomMeta]}>
                          Host: {r.hostName} • {r.playerCount}/{r.maxPlayers} players
                        </Text>
                      </View>
                      <AppButton
                        label="Join"
                        variant="success"
                        compact
                        disabled={isBusy || r.playerCount >= r.maxPlayers}
                        onPress={() => {
                          void handleJoin(r.roomCode);
                        }}
                      />
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          ) : (
            <Text style={[Typography.caption, styles.emptyRooms]}>
              No other public rooms are waiting right now. Share a room code or create a new room!
            </Text>
          )}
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
    maxHeight: '82%',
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
  subtitle: {
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  input: {
    minHeight: TouchTarget.control,
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: 2.2,
    textAlign: 'center',
  },
  error: {
    color: Colors.dangerDark,
  },
  emptyRooms: {
    color: Colors.textMuted,
    textAlign: 'center',
    paddingTop: Spacing.xs,
  },
  roomsSection: {
    gap: Spacing.xs,
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.borderSubtle,
  },
  sectionTitle: {
    color: Colors.textMuted,
    letterSpacing: 0.6,
  },
  roomsScroll: {
    maxHeight: 160,
  },
  roomsList: {
    gap: Spacing.xs,
  },
  roomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  roomCopy: {
    flex: 1,
  },
  roomCode: {
    color: Colors.primaryDark,
    fontVariant: ['tabular-nums'],
  },
  roomMeta: {
    color: Colors.textSecondary,
  },
});
