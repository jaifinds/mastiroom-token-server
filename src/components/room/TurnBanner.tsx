import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { VoiceLevelGraph } from './VoiceLevelGraph';
import { Radii, Shadows } from '@/theme';
import type { RoomPlayer, RoomTurnState } from '@/types';

interface TurnBannerProps {
  turnState: RoomTurnState;
  players: RoomPlayer[];
  localPlayerId: string;
  secondsLeft: number;
  voiceAudioLevel?: number;
  isBusy: boolean;
  onDoneSpeaking: () => void;
}

/**
 * Open-stage floating speaking header + glowing tapered waveform matching UI reference 3.
 * STRICT SPEAKER OWNERSHIP: ONLY the active speaker sees the "Done Speaking" button;
 * all other players (including the room owner) cannot end someone else's turn.
 */
export function TurnBanner({
  turnState,
  players,
  localPlayerId,
  secondsLeft,
  voiceAudioLevel = 0,
  isBusy,
  onDoneSpeaking,
}: TurnBannerProps) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const activeSpeaker = turnState.activeSpeakerPlayerId
    ? byId.get(turnState.activeSpeakerPlayerId) ?? null
    : null;

  const isLocalTurn = activeSpeaker?.id === localPlayerId;
  const isLastTurn = turnState.currentTurnIndex >= turnState.turnOrderPlayerIds.length - 1;
  const speakerLabel = isLocalTurn
    ? 'Your turn'
    : activeSpeaker
      ? `Player ${activeSpeaker.seatIndex + 1} is speaking`
      : 'Waiting...';

  return (
    <View style={styles.wrap}>
      <Text style={styles.headline} numberOfLines={1}>
        {speakerLabel}
      </Text>

      <VoiceLevelGraph
        active={Boolean(activeSpeaker)}
        level={voiceAudioLevel}
        color={isLocalTurn ? '#FDE047' : '#7DD3FC'}
      />

      {isLocalTurn ? (
        <Pressable
          onPress={onDoneSpeaking}
          disabled={isBusy}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.btnWrap,
            Shadows.button,
            { opacity: isBusy ? 0.6 : pressed ? 0.9 : 1 },
          ]}
        >
          <LinearGradient
            colors={isLastTurn ? ['#FFD24D', '#F59E0B'] : ['#22C55E', '#15803D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.btn}
          >
            <Ionicons
              name={isLastTurn ? 'hand-left' : 'arrow-forward-circle'}
              size={14}
              color={isLastTurn ? '#451A03' : '#FFFFFF'}
            />
            <Text style={[styles.btnText, isLastTurn && { color: '#451A03' }]}>
              {isLastTurn ? 'Finish → Vote' : `Done (${secondsLeft}s)`}
            </Text>
          </LinearGradient>
        </Pressable>
      ) : (
        <Text style={styles.subText}>
          Turn {turnState.currentTurnIndex + 1}/{turnState.turnOrderPlayerIds.length} • {secondsLeft}s
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
    gap: 5,
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: 'rgba(14,165,233,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  btnWrap: {
    borderRadius: Radii.pill,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.65)',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  subText: {
    color: 'rgba(224,242,254,0.88)',
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
