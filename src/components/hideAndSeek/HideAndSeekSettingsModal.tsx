import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { ParchmentSlider } from './ParchmentSlider';
import type { HideAndSeekSettings } from '@/types/hideAndSeek';

interface HideAndSeekSettingsModalProps {
  visible: boolean;
  settings: HideAndSeekSettings;
  onChange: (patch: Partial<HideAndSeekSettings>) => void;
  onReturn: () => void;
  onExit: () => void;
}

/**
 * Aged-parchment **Settings** modal replicating `f_24` / `f_25`:
 * `Camera Sensitivity`, `BGM`, `Sound`, `Return`, and `Exit` (with pink bottom stripes).
 */
export function HideAndSeekSettingsModal({
  visible,
  settings,
  onChange,
  onReturn,
  onExit,
}: HideAndSeekSettingsModalProps) {
  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <LinearGradient colors={['#E2C59B', '#CFA978']} style={styles.card}>
          <View style={styles.headerTab}>
            <Ionicons name="settings" size={16} color="#6E5030" />
            <Text style={styles.headerTxt}>Settings</Text>
          </View>

          <Pressable
            onPress={onReturn}
            accessibilityRole="button"
            accessibilityLabel="Close Settings"
            style={styles.closeTab}
          >
            <Ionicons name="close" size={18} color="#FDE7C3" />
          </Pressable>

          <View style={styles.rows}>
            <View style={styles.row}>
              <Text style={styles.label}>Camera{'\n'}Sensitivity</Text>
              <ParchmentSlider
                value={settings.cameraSensitivity}
                accessibilityLabel="Camera Sensitivity"
                onChange={(v) => onChange({ cameraSensitivity: v })}
              />
              <Text style={styles.pctTxt}>{settings.cameraSensitivity}%</Text>
            </View>

            <View style={styles.row}>
              <Text style={styles.label}>BGM</Text>
              <ParchmentSlider
                value={settings.bgmVolume}
                accessibilityLabel="BGM Volume"
                onChange={(v) => onChange({ bgmVolume: v })}
              />
              <Text style={styles.pctTxt}>{settings.bgmVolume}%</Text>
            </View>

            <View style={styles.row}>
              <Text style={styles.label}>Sound</Text>
              <ParchmentSlider
                value={settings.sfxVolume}
                accessibilityLabel="Sound Effects Volume"
                onChange={(v) => onChange({ sfxVolume: v })}
              />
              <Text style={styles.pctTxt}>{settings.sfxVolume}%</Text>
            </View>
          </View>

          <View style={styles.btnRow}>
            <Pressable
              onPress={onReturn}
              accessibilityRole="button"
              style={styles.actionBtn}
            >
              <Text style={styles.actionTxt}>Return</Text>
              <View style={styles.pinkStrip} />
            </Pressable>

            <Pressable
              onPress={onExit}
              accessibilityRole="button"
              style={styles.actionBtn}
            >
              <Text style={styles.actionTxt}>Exit</Text>
              <View style={styles.pinkStrip} />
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
    backgroundColor: 'rgba(10,10,12,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8B683E',
    paddingHorizontal: 22,
    paddingTop: 42,
    paddingBottom: 20,
    gap: 24,
  },
  headerTab: {
    position: 'absolute',
    top: -12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ECD5AA',
    borderWidth: 1,
    borderColor: '#A98455',
    paddingHorizontal: 18,
    paddingVertical: 5,
    borderRadius: 3,
  },
  headerTxt: { color: '#5C4327', fontSize: 16, fontWeight: '900' },
  closeTab: {
    position: 'absolute',
    top: -8,
    right: -10,
    width: 34,
    height: 26,
    borderRadius: 3,
    backgroundColor: '#B5966B',
    borderWidth: 1,
    borderColor: '#8B683E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rows: { gap: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  label: { width: 82, color: '#5C4327', fontSize: 13.5, fontWeight: '800' },
  pctTxt: {
    width: 38,
    textAlign: 'right',
    color: '#5C4327',
    fontSize: 12,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  btnRow: { flexDirection: 'row', gap: 16, marginTop: 4 },
  actionBtn: {
    flex: 1,
    height: 44,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  actionTxt: { color: '#1F2937', fontSize: 15, fontWeight: '800' },
  pinkStrip: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: '#EC4899',
  },
});
