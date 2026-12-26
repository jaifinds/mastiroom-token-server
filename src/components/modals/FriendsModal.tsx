import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppButton, AvatarBadge, RankChip } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { FriendEntry } from '@/types';

interface FriendsModalProps {
  visible: boolean;
  friends: FriendEntry[];
  suggested: FriendEntry[];
  currentRoomCode: string | null;
  feedback: { kind: 'success' | 'error'; message: string } | null;
  onClearFeedback: () => void;
  onClose: () => void;
  onAddFriend: (tagOrId: string) => void;
  onRemoveFriend: (friendId: string) => void;
  onInviteFriend: (friendId: string, roomCode: string) => void;
  onJoinFriendRoom: (roomCode: string) => void;
}

const STATUS_COLOR: Record<FriendEntry['status'], string> = {
  online: Colors.success,
  in_room: Colors.gold,
  offline: Colors.textMuted,
};

export function FriendsModal({
  visible,
  friends,
  suggested,
  currentRoomCode,
  feedback,
  onClearFeedback,
  onClose,
  onAddFriend,
  onRemoveFriend,
  onInviteFriend,
  onJoinFriendRoom,
}: FriendsModalProps) {
  const [query, setQuery] = useState('');
  const insets = useSafeAreaInsets();

  const handleSubmit = () => {
    if (!query.trim()) return;
    onAddFriend(query.trim());
    setQuery('');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            Shadows.hero,
            { paddingBottom: Math.max(Spacing.xxl, insets.bottom + Spacing.md) },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="people" size={22} color={Colors.primaryDark} />
              <Text style={[Typography.screenTitle, styles.title]}>Friends & Invites</Text>
            </View>
            <Pressable
              onPress={() => {
                onClearFeedback();
                onClose();
              }}
              accessibilityRole="button"
              accessibilityLabel="Close friends modal"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={Colors.textSecondary} />
            </Pressable>
          </View>

          {/* Add by Player Tag */}
          <View style={styles.addRow}>
            <TextInput
              value={query}
              onChangeText={(t) => {
                setQuery(t.toUpperCase());
                onClearFeedback();
              }}
              placeholder="Enter tag (e.g. SPY-2041)"
              placeholderTextColor={Colors.textMuted}
              autoCapitalize="characters"
              style={styles.input}
            />
            <AppButton label="Add" variant="primary" compact onPress={handleSubmit} />
          </View>

          {feedback ? (
            <View
              style={[
                styles.feedback,
                feedback.kind === 'success' ? styles.fbSuccess : styles.fbError,
              ]}
            >
              <Text
                style={[
                  Typography.caption,
                  {
                    color: feedback.kind === 'success' ? Colors.successDark : Colors.dangerDark,
                    flex: 1,
                  },
                ]}
              >
                {feedback.message}
              </Text>
            </View>
          ) : null}

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            <Text style={[Typography.micro, styles.sectionLabel]}>
              YOUR FRIENDS ({friends.length})
            </Text>
            {friends.length === 0 ? (
              <Text style={[Typography.caption, styles.empty]}>
                No friends yet. Add a player by tag or from Suggestions below!
              </Text>
            ) : (
              friends.map((fr) => (
                <View key={fr.id} style={styles.row}>
                  <AvatarBadge avatarId={fr.avatarId} size={40} showBadge={false} level={fr.level} />
                  <View style={styles.info}>
                    <View style={styles.nameLine}>
                      <Text style={[Typography.bodyBold, styles.name]} numberOfLines={1}>
                        {fr.displayName}
                      </Text>
                      <RankChip rank={fr.rank} compact />
                    </View>
                    <View style={styles.statusLine}>
                      <View
                        style={[styles.dot, { backgroundColor: STATUS_COLOR[fr.status] }]}
                      />
                      <Text style={[Typography.micro, styles.statusText]}>
                        {fr.status === 'in_room' && fr.roomCode
                          ? `In Room ${fr.roomCode}`
                          : fr.status.toUpperCase()}
                      </Text>
                      <Text style={[Typography.micro, styles.tagMuted]}>• {fr.playerTag}</Text>
                    </View>
                  </View>

                  <View style={styles.actions}>
                    {fr.status === 'in_room' && fr.roomCode && !currentRoomCode ? (
                      <AppButton
                        label="Join"
                        variant="success"
                        compact
                        onPress={() => onJoinFriendRoom(fr.roomCode!)}
                      />
                    ) : currentRoomCode && fr.status !== 'offline' ? (
                      <AppButton
                        label={fr.invitedRoomCode === currentRoomCode ? 'Sent' : 'Invite'}
                        variant={fr.invitedRoomCode === currentRoomCode ? 'secondary' : 'gold'}
                        disabled={fr.invitedRoomCode === currentRoomCode}
                        compact
                        onPress={() => onInviteFriend(fr.id, currentRoomCode)}
                      />
                    ) : null}
                    <Pressable
                      onPress={() => onRemoveFriend(fr.id)}
                      accessibilityLabel={`Remove ${fr.displayName}`}
                      style={styles.removeBtn}
                    >
                      <Ionicons name="trash-outline" size={16} color={Colors.textMuted} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}

            {suggested.length > 0 ? (
              <>
                <Text style={[Typography.micro, styles.sectionLabel]}>SUGGESTED PLAYERS</Text>
                {suggested.map((sp) => (
                  <View key={sp.id} style={styles.row}>
                    <AvatarBadge
                      avatarId={sp.avatarId}
                      size={38}
                      showBadge={false}
                      level={sp.level}
                    />
                    <View style={styles.info}>
                      <Text style={[Typography.bodyBold, styles.name]} numberOfLines={1}>
                        {sp.displayName}
                      </Text>
                      <Text style={[Typography.micro, styles.tagMuted]}>
                        {sp.playerTag} • {sp.rank}
                      </Text>
                    </View>
                    <AppButton
                      label="Add"
                      variant="secondary"
                      compact
                      onPress={() => onAddFriend(sp.playerTag)}
                    />
                  </View>
                ))}
              </>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.backdrop,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xxl,
    maxHeight: '84%',
    gap: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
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
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: TouchTarget.min,
    backgroundColor: Colors.homeBackgroundAlt,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  feedback: {
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  fbSuccess: { backgroundColor: Colors.successSoft },
  fbError: { backgroundColor: Colors.dangerSoft },
  body: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  sectionLabel: {
    color: Colors.textMuted,
    marginTop: 4,
    letterSpacing: 0.6,
  },
  empty: {
    color: Colors.textSecondary,
    paddingVertical: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.homeBackgroundAlt,
    borderRadius: Radii.lg,
    padding: Spacing.sm + 2,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    color: Colors.textPrimary,
    fontSize: 13,
    flexShrink: 1,
  },
  statusLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    color: Colors.textSecondary,
  },
  tagMuted: {
    color: Colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  removeBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
