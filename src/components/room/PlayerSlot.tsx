import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AvatarBadge } from '@/components/ui';
import { resolveNameStyleColor, resolveTitleTag } from '@/domain/cosmeticStyles';
import { Colors, Radii, Typography } from '@/theme';
import type { GamePhase, RoomPlayer } from '@/types';

interface PlayerSlotProps {
  player: RoomPlayer;
  isLocal: boolean;
  phase: GamePhase;
  columnSide: 'left' | 'right';
  isVoteTarget: boolean;
  canSelectToVote: boolean;
  isCurrentTurnSpeaker?: boolean;
  hasFinishedTurn?: boolean;
  floatingEmoji?: string | null;
  frameId?: string;
  nameStyleId?: string;
  titleId?: string;
  reactionBadge?: 'egg' | 'rose' | null;
  onPress: () => void;
  /** Opens the compact public-profile preview modal on DP tap */
  onAvatarPress: () => void;
}

/**
 * Clean bare circular DP directly on the royal-blue stage (matching UI reference 3):
 * - Zero oversized white box/card overlapping the chatbox below.
 * - Compact numbered seat badge on top-left (blue on left seats, amber on right seats).
 * - Soft glowing cyan halo ring + floating mic bubble beside the active speaker.
 * - Crisp white name label directly beneath the circle.
 */
export function PlayerSlot({
  player,
  isLocal,
  phase,
  columnSide,
  isVoteTarget,
  canSelectToVote,
  isCurrentTurnSpeaker = false,
  hasFinishedTurn = false,
  floatingEmoji = null,
  frameId,
  nameStyleId,
  titleId,
  reactionBadge = null,
  onPress,
  onAvatarPress,
}: PlayerSlotProps) {
  const pulse = useRef(new Animated.Value(1)).current;
  const isHighlightedSpeaking = isCurrentTurnSpeaker || (player.isSpeaking && !player.isMuted);
  const seatBg = columnSide === 'right' ? '#F59E0B' : '#3B82F6';
  const styledNameColor = nameStyleId ? resolveNameStyleColor(nameStyleId) : '#FFFFFF';
  const titleTag = resolveTitleTag(titleId);

  useEffect(() => {
    if (!isHighlightedSpeaking) {
      pulse.stopAnimation();
      pulse.setValue(1);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.14, duration: 520, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1.02, duration: 520, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(1);
    };
  }, [isHighlightedSpeaking, pulse]);

  return (
    <Pressable
      onPress={canSelectToVote ? onPress : onAvatarPress}
      accessibilityRole="button"
      accessibilityLabel={`${player.displayName}, seat ${player.seatIndex + 1}${
        isLocal ? ' (You)' : ''
      }${isCurrentTurnSpeaker ? ', speaking now' : ''}${isVoteTarget ? ', selected to vote' : ''}`}
      style={({ pressed }) => [styles.slot, { opacity: pressed ? 0.86 : 1 }]}
    >
      {/* Floating emoji reaction above DP */}
      {floatingEmoji ? (
        <View style={styles.reactionBubble} pointerEvents="none">
          <Text style={styles.reactionEmoji}>{floatingEmoji}</Text>
        </View>
      ) : null}

      {/* Floating Glowing Mic Bubble beside active speaker (facing stage center) */}
      {isHighlightedSpeaking ? (
        <View
          pointerEvents="none"
          style={[
            styles.micBubble,
            columnSide === 'left' ? styles.micBubbleRight : styles.micBubbleLeft,
          ]}
        >
          <Ionicons name="mic" size={18} color="#FFFFFF" />
        </View>
      ) : null}

      {/* Avatar circle area: during active voting, tapping DP selects vote target directly */}
      <Pressable
        onPress={(e) => {
          e.stopPropagation();
          if (canSelectToVote) {
            onPress();
          } else {
            onAvatarPress();
          }
        }}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={
          canSelectToVote
            ? `Vote for ${player.displayName}`
            : `View ${player.displayName}'s profile`
        }
        style={styles.avatarWrap}
      >
        {/* Outer soft speaking halo */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.glowRing,
            {
              opacity: isHighlightedSpeaking ? 0.95 : 0,
              borderColor: isCurrentTurnSpeaker ? '#7DD3FC' : '#38BDF8',
              transform: [{ scale: pulse }],
            },
          ]}
        />

        <AvatarBadge
          avatarId={player.avatarId}
          dpUri={player.dpUri}
          badgeId={player.badgeId}
          frameId={frameId}
          reactionBadge={reactionBadge}
          size={52}
          showBadge={false}
          ringColor={
            isVoteTarget
              ? Colors.danger
              : isHighlightedSpeaking
                ? '#7DD3FC'
                : 'rgba(255,255,255,0.88)'
          }
        />

        {/* Compact Seat Number Badge (top-left) */}
        <View style={[styles.seatBadge, { backgroundColor: seatBg }]}>
          <Text style={styles.seatText}>{player.seatIndex + 1}</Text>
        </View>

        {/* Top-right status pin */}
        {phase === 'LOBBY' && player.isReady ? (
          <View style={styles.readyPin}>
            <Ionicons name="checkmark" size={11} color="#FFFFFF" />
          </View>
        ) : phase === 'DISCUSSION' && hasFinishedTurn ? (
          <View style={styles.donePin}>
            <Ionicons name="checkmark-done" size={10} color="#065F46" />
          </View>
        ) : isVoteTarget ? (
          <View style={styles.targetPin}>
            <Ionicons name="locate" size={11} color="#FFFFFF" />
          </View>
        ) : player.isMuted && !isCurrentTurnSpeaker ? (
          <View style={styles.mutedPin}>
            <Ionicons name="mic-off" size={9} color="#FFFFFF" />
          </View>
        ) : null}

        {phase === 'PLAYER_VOTE' && player.hasVotedPlayer ? (
          <View style={styles.votedPill}>
            <Text style={styles.votedText}>VOTED</Text>
          </View>
        ) : null}
      </Pressable>

      {/* Clean crisp name (+ optional prestige title & color) directly on blue background */}
      <View style={styles.nameRow}>
        {player.isHost ? (
          <Ionicons name="ribbon" size={10} color="#FDE68A" />
        ) : null}
        <Text
          style={[styles.nameText, { color: styledNameColor }]}
          numberOfLines={1}
        >
          {player.displayName}
          {isLocal ? ' (You)' : ''}
        </Text>
        {canSelectToVote ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onAvatarPress();
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Info for ${player.displayName}`}
            style={styles.infoBtn}
          >
            <Ionicons name="information-circle-outline" size={13} color="#BAE6FD" />
          </Pressable>
        ) : null}
      </View>

      {titleTag ? (
        <View style={[styles.titleTag, { backgroundColor: titleTag.bg }]}>
          <Text style={[styles.titleTagText, { color: titleTag.fg }]}>{titleTag.text}</Text>
        </View>
      ) : null}

      {!player.isConnected ? (
        <Text style={[Typography.micro, styles.offlineText]}>OFFLINE</Text>
      ) : null}
    </Pressable>
  );
}

/**
 * Bare dashed circle placeholder directly on the stage for open seats (3–5 player rooms).
 */
export function EmptyPlayerSlot({ seatNumber }: { seatNumber: number }) {
  return (
    <View style={styles.slot} accessibilityLabel={`Seat ${seatNumber} open`}>
      <View style={styles.emptyCircle}>
        <View style={[styles.seatBadge, styles.emptySeatBadge]}>
          <Text style={styles.seatText}>{seatNumber}</Text>
        </View>
        <Ionicons name="person-add-outline" size={20} color="rgba(255,255,255,0.6)" />
      </View>
      <Text style={styles.emptyName}>Open</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    width: '100%',
    minHeight: 74,
  },
  avatarWrap: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowRing: {
    position: 'absolute',
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 3,
    backgroundColor: 'rgba(56,189,248,0.28)',
  },
  seatBadge: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptySeatBadge: {
    top: -2,
    left: -2,
    backgroundColor: 'rgba(59,130,246,0.55)',
  },
  seatText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  readyPin: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#17B978',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donePin: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: '#A7F3D0',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetPin: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#E84545',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mutedPin: {
    position: 'absolute',
    bottom: 2,
    right: 0,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  votedPill: {
    position: 'absolute',
    bottom: -2,
    backgroundColor: '#0EA5E9',
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    paddingHorizontal: 5,
    paddingVertical: 0.5,
  },
  votedText: {
    color: '#FFFFFF',
    fontSize: 7.5,
    fontWeight: '900',
  },
  micBubble: {
    position: 'absolute',
    top: 12,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(14,165,233,0.75)',
    borderWidth: 2,
    borderColor: '#BAE6FD',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  micBubbleRight: {
    right: -12,
  },
  micBubbleLeft: {
    left: -12,
  },
  reactionBubble: {
    position: 'absolute',
    top: -12,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    paddingHorizontal: 6,
    paddingVertical: 1,
    zIndex: 10,
  },
  reactionEmoji: {
    fontSize: 16,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    marginTop: 2,
    maxWidth: 88,
  },
  infoBtn: {
    marginLeft: 1,
  },
  nameText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: 'rgba(4,20,64,0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  emptyCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(255,255,255,0.42)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyName: {
    marginTop: 3,
    color: 'rgba(255,255,255,0.62)',
    fontSize: 10.5,
    fontWeight: '700',
  },
  offlineText: {
    color: '#FCA5A5',
    fontSize: 8.5,
  },
  titleTag: {
    marginTop: 1,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  titleTagText: {
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
});
