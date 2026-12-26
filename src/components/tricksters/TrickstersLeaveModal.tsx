import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

interface TrickstersLeaveModalProps {
  visible: boolean;
  onStay: () => void;
  onConfirmLeave: () => void;
}

/**
 * Clean translucent confirmation dialog matching screenshot 4:
 * "Are you sure to leave?" with dark frosted `Leave` and bright cyan `Stay`.
 */
export function TrickstersLeaveModal({
  visible,
  onStay,
  onConfirmLeave,
}: TrickstersLeaveModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Are you sure to leave?</Text>
          <View style={styles.row}>
            <Pressable
              onPress={onConfirmLeave}
              accessibilityRole="button"
              accessibilityLabel="Confirm leave table"
              style={styles.leaveBtn}
            >
              <Text style={styles.leaveText}>Leave</Text>
            </Pressable>
            <Pressable
              onPress={onStay}
              accessibilityRole="button"
              accessibilityLabel="Stay at table"
              style={styles.stayBtn}
            >
              <Text style={styles.stayText}>Stay</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,6,4,0.72)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  card: {
    backgroundColor: 'rgba(28,22,19,0.96)',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 22,
    paddingVertical: 24,
    gap: 20,
    alignItems: 'center',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 14,
    width: '100%',
  },
  leaveBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveText: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '800',
  },
  stayBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stayText: {
    color: '#082F49',
    fontSize: 15,
    fontWeight: '900',
  },
});
