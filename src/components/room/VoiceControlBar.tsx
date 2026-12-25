import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui';
import { Colors, Radii, Shadows, Spacing, TouchTarget, Typography } from '@/theme';
import type { GamePhase } from '@/types';

interface VoiceControlBarProps {
  phase: GamePhase;
  isMicEnabled: boolean;
  isSpeakerEnabled: boolean;
  isReady: boolean;
  isRoomOwner: boolean;
  playerCount: number;
  isTransitioning: boolean;
  hasSelectedVoteTarget: boolean;
  hasVotedPlayer: boolean;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onReadyToggle: () => void;
  onSkipToVote: () => void;
  onConfirmVote: () => void;
}

export function VoiceControlBar({
  phase,
  isMicEnabled,
  isSpeakerEnabled,
  isReady,
  isRoomOwner,
  playerCount,
  isTransitioning,
  hasSelectedVoteTarget,
  hasVotedPlayer,
  onToggleMic,
  onToggleSpeaker,
  onReadyToggle,
  onSkipToVote,
  onConfirmVote,
}: VoiceControlBarProps) {
  return (
    <View style={[styles.bar, Shadows.floating]}>
      {/* Mic Toggle */}
      <Pressable
        onPress={onToggleMic}
        accessibilityRole="button"
        accessibilityLabel={isMicEnabled ? 'Mute microphone' : 'Unmute microphone'}
        style={({ pressed }) => [
          styles.roundToggle,
          isMicEnabled ? styles.toggleOn : styles.toggleOff,
          { opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Ionicons
          name={isMicEnabled ? 'mic' : 'mic-off'}
          size={22}
          color={Colors.textInverse}
        />
        <Text style={[Typography.micro, styles.toggleLabel]}>
          {isMicEnabled ? 'Mic ON' : 'Muted'}
        </Text>
      </Pressable>

      {/* Voice (Others' Audio) Toggle */}
      <Pressable
        onPress={onToggleSpeaker}
        accessibilityRole="button"
        accessibilityLabel={isSpeakerEnabled ? 'Mute other players audio' : 'Unmute other players audio'}
        style={({ pressed }) => [
          styles.roundToggle,
          isSpeakerEnabled ? styles.voiceOn : styles.toggleOff,
          { opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Ionicons
          name={isSpeakerEnabled ? 'volume-high' : 'volume-mute'}
          size={22}
          color={Colors.textInverse}
        />
        <Text style={[Typography.micro, styles.toggleLabel]}>
          {isSpeakerEnabled ? 'Voice ON' : 'Deafen'}
        </Text>
      </Pressable>

      {/* Primary Phase Action */}
      <View style={styles.primarySlot}>
        {phase === 'LOBBY' ? (
          <AppButton
            label={
              isReady
                ? 'Starting...'
                : isRoomOwner
                  ? playerCount >= 3
                    ? `Start Game (${playerCount}/6)`
                    : `Need 3+ (${playerCount}/6)`
                  : 'Ready'
            }
            variant={isReady ? 'primary' : 'success'}
            disabled={isRoomOwner && playerCount < 3}
            loading={isTransitioning}
            fullWidth
            onPress={onReadyToggle}
            icon={
              <Ionicons
                name={isReady ? 'checkmark-circle' : 'play-circle'}
                size={18}
                color={Colors.textInverse}
              />
            }
          />
        ) : phase === 'DISCUSSION' ? (
          <AppButton
            label="Skip to Vote"
            variant="secondary"
            loading={isTransitioning}
            fullWidth
            onPress={onSkipToVote}
            icon={<Ionicons name="hand-left" size={17} color={Colors.textPrimary} />}
          />
        ) : phase === 'PLAYER_VOTE' ? (
          <AppButton
            label={hasVotedPlayer ? 'Vote Locked' : 'Confirm Vote'}
            variant={hasSelectedVoteTarget && !hasVotedPlayer ? 'danger' : 'secondary'}
            disabled={!hasSelectedVoteTarget || hasVotedPlayer}
            loading={isTransitioning}
            fullWidth
            onPress={onConfirmVote}
            icon={
              <Ionicons
                name={hasVotedPlayer ? 'lock-closed' : 'checkmark-done'}
                size={17}
                color={
                  hasSelectedVoteTarget && !hasVotedPlayer
                    ? Colors.textInverse
                    : Colors.textSecondary
                }
              />
            }
          />
        ) : (
          <View style={styles.statusPill}>
            <Text style={[Typography.caption, styles.statusText]} numberOfLines={1}>
              {phase === 'CATEGORY_VOTE'
                ? 'Voting Category...'
                : phase === 'WORD_REVEAL'
                  ? 'Memorize Word...'
                  : 'Round Complete'}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginHorizontal: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.surfaceTint,
  },
  roundToggle: {
    minWidth: 66,
    minHeight: TouchTarget.control,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    gap: 1,
  },
  toggleOn: {
    backgroundColor: Colors.success,
  },
  voiceOn: {
    backgroundColor: Colors.primary,
  },
  toggleOff: {
    backgroundColor: Colors.danger,
  },
  toggleLabel: {
    color: Colors.textInverse,
    fontSize: 10,
  },
  primarySlot: {
    flex: 1,
  },
  statusPill: {
    minHeight: TouchTarget.control,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  statusText: {
    color: Colors.textSecondary,
  },
});
