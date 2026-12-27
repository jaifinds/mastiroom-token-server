import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

interface HideAndSeekExitModalProps {
  visible: boolean;
  isMidGame: boolean;
  penaltyCoins: number;
  onConfirmExit: () => void;
  onCancel: () => void;
}

/**
 * Parchment **Exit** confirmation dialog replicating `s_exit` (`02:00`).
 */
export function HideAndSeekExitModal({
  visible,
  isMidGame,
  penaltyCoins,
  onConfirmExit,
  onCancel,
}: HideAndSeekExitModalProps) {
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <LinearGradient colors={['#E2C59B', '#CFA978']} style={styles.card}>
          <View style={styles.headerTab}>
            <Text style={styles.headerTxt}>Exit</Text>
          </View>

          <Text style={styles.body}>
            {isMidGame
              ? `Leaving mid-game will disrupt other players' gaming experience and deduct ${penaltyCoins} Gold. Are you sure you want to leave?`
              : 'Are you sure you want to leave this Hide and Seek room?'}
          </Text>

          <View style={styles.btnRow}>
            <Pressable
              onPress={onConfirmExit}
              accessibilityRole="button"
              style={styles.exitBtn}
            >
              <Text style={styles.exitTxt}>Exit</Text>
              <View style={styles.pinkStrip} />
            </Pressable>

            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelTxt}>Cancel</Text>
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
    backgroundColor: 'rgba(10,10,12,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8B683E',
    paddingHorizontal: 22,
    paddingTop: 36,
    paddingBottom: 18,
    alignItems: 'center',
    gap: 18,
  },
  headerTab: {
    position: 'absolute',
    top: -12,
    backgroundColor: '#ECD5AA',
    borderWidth: 1,
    borderColor: '#A98455',
    paddingHorizontal: 20,
    paddingVertical: 4,
    borderRadius: 3,
  },
  headerTxt: { color: '#5C4327', fontSize: 15, fontWeight: '900' },
  body: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 18,
    textShadowColor: 'rgba(0,0,0,0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  btnRow: { flexDirection: 'row', gap: 14, width: '100%' },
  exitBtn: {
    flex: 1,
    height: 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  exitTxt: { color: '#1F2937', fontSize: 14, fontWeight: '800' },
  pinkStrip: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: '#EC4899',
  },
  cancelBtn: {
    flex: 1,
    height: 40,
    backgroundColor: '#EC4899',
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTxt: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
