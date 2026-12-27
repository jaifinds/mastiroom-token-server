import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ActiveMatchSession } from '@/domain/matchPresence';

interface RejoinMatchModalProps {
  session: ActiveMatchSession | null;
  isBusy?: boolean;
  onRejoin: () => void;
  onLeave: () => void;
}

/**
 * Clean Rejoin Popup shown on app reopen when an active match
 * (Who's The Spy, Tricksters Cafe, Hide and Seek, or Guess My Drawing)
 * is still running with the player's seat intact.
 */
export function RejoinMatchModal({
  session,
  isBusy = false,
  onRejoin,
  onLeave,
}: RejoinMatchModalProps) {
  const insets = useSafeAreaInsets();
  if (!session) return null;

  const isCafe = session.game === 'tricksters';
  const isHideAndSeek = session.game === 'hide_and_seek';
  const isGuessDrawing = session.game === 'guess_drawing';
  const gameTitle = isCafe
    ? 'Tricksters Cafe'
    : isHideAndSeek
      ? 'Hide and Seek'
      : isGuessDrawing
        ? 'Guess My Drawing'
        : "Who's The Spy";

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View
        style={[
          styles.backdrop,
          { paddingBottom: Math.max(24, insets.bottom + 12) },
        ]}
      >
        <LinearGradient
          colors={
            isCafe
              ? ['#183244', '#0F212E']
              : isHideAndSeek
                ? ['#3B2620', '#1B282C']
                : isGuessDrawing
                  ? ['#4B9D34', '#2F6F1F']
                  : ['#1E3A8A', '#0F172A']
          }
          style={styles.card}
        >
          <View style={styles.iconCircle}>
            <Ionicons
              name={
                isCafe
                  ? 'cafe'
                  : isHideAndSeek
                    ? 'search'
                    : isGuessDrawing
                      ? 'color-palette'
                      : 'mic'
              }
              size={28}
              color={isHideAndSeek ? '#EC4899' : '#FDE047'}
            />
          </View>

          <Text style={styles.title}>Return to your active match?</Text>
          <Text style={styles.sub}>
            Your seat is still saved in <Text style={styles.highlight}>{gameTitle}</Text>{' '}
            (Code: <Text style={styles.code}>{session.roomCode}</Text>).
          </Text>

          <View style={styles.row}>
            <Pressable
              disabled={isBusy}
              onPress={onLeave}
              accessibilityRole="button"
              accessibilityLabel="Leave active match"
              style={[styles.leaveBtn, isBusy && { opacity: 0.6 }]}
            >
              <Text style={styles.leaveTxt}>Leave</Text>
            </Pressable>

            <Pressable
              disabled={isBusy}
              onPress={onRejoin}
              accessibilityRole="button"
              accessibilityLabel="Rejoin active match"
              style={[styles.rejoinWrap, isBusy && { opacity: 0.6 }]}
            >
              <LinearGradient
                colors={isCafe ? ['#22D3EE', '#0284C7'] : ['#FDE047', '#F59E0B']}
                style={styles.rejoinBtn}
              >
                <Text style={[styles.rejoinTxt, { color: isCafe ? '#082F49' : '#451A03' }]}>
                  {isBusy ? 'Joining...' : 'Rejoin'}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,16,22,0.78)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(253,224,71,0.48)',
    padding: 22,
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 2,
    borderColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '900',
    textAlign: 'center',
  },
  sub: {
    color: '#E2E8F0',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  highlight: { color: '#FDE047', fontWeight: '900' },
  code: { color: '#38BDF8', fontWeight: '900', fontVariant: ['tabular-nums'] },
  row: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: 6,
  },
  leaveBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveTxt: {
    color: '#FECACA',
    fontSize: 14.5,
    fontWeight: '900',
  },
  rejoinWrap: {
    flex: 1.3,
    borderRadius: 999,
    overflow: 'hidden',
  },
  rejoinBtn: {
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejoinTxt: {
    fontSize: 15,
    fontWeight: '900',
  },
});
