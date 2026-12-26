import React from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TrickstersPreferences } from '@/types/tricksters';

interface TrickstersSettingsDrawerProps {
  visible: boolean;
  prefs: TrickstersPreferences;
  showMatchAgain?: boolean;
  onUpdatePrefs: (patch: Partial<TrickstersPreferences>) => void;
  onMatchAgain?: () => void;
  onLeave: () => void;
  onClose: () => void;
}

function StepVolumeBar({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
}) {
  const steps = [0, 25, 50, 75, 100];
  return (
    <View style={styles.sliderBlock}>
      <View style={styles.sliderLabelRow}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.valueText}>{value}%</Text>
      </View>
      <View style={styles.stepRow}>
        {steps.map((s) => {
          const active = value >= s;
          return (
            <Pressable
              key={s}
              onPress={() => onChange(s)}
              accessibilityRole="button"
              accessibilityLabel={`${label} ${s}%`}
              style={[styles.stepSeg, active && styles.stepSegActive]}
            />
          );
        })}
      </View>
    </View>
  );
}

/** Dark translucent tavern Settings drawer matching reference screenshot 4. */
export function TrickstersSettingsDrawer({
  visible,
  prefs,
  showMatchAgain = false,
  onUpdatePrefs,
  onMatchAgain,
  onLeave,
  onClose,
}: TrickstersSettingsDrawerProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.drawer,
            { paddingBottom: Math.max(22, insets.bottom + 14) },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <Text style={styles.title}>Settings</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close settings">
              <Ionicons name="close" size={20} color="#FEF3C7" />
            </Pressable>
          </View>

          <StepVolumeBar
            label="Music"
            value={prefs.musicVolume}
            onChange={(v) => onUpdatePrefs({ musicVolume: v })}
          />
          <StepVolumeBar
            label="Game effect"
            value={prefs.sfxVolume}
            onChange={(v) => onUpdatePrefs({ sfxVolume: v })}
          />

          <View style={styles.toggleRow}>
            <Text style={styles.label}>Turn on vibration</Text>
            <Switch
              value={prefs.vibrationEnabled}
              onValueChange={(v) => onUpdatePrefs({ vibrationEnabled: v })}
              trackColor={{ false: '#334155', true: '#22D3EE' }}
              thumbColor="#FFFBEB"
            />
          </View>

          <View style={styles.toggleRow}>
            <Text style={styles.label}>Block bullet comments</Text>
            <Switch
              value={prefs.blockBulletComments}
              onValueChange={(v) => onUpdatePrefs({ blockBulletComments: v })}
              trackColor={{ false: '#334155', true: '#22D3EE' }}
              thumbColor="#FFFBEB"
            />
          </View>

          <View style={styles.footerRow}>
            {showMatchAgain && onMatchAgain ? (
              <Pressable
                onPress={() => {
                  onClose();
                  onMatchAgain();
                }}
                accessibilityRole="button"
                style={styles.matchAgainBtn}
              >
                <Ionicons name="refresh" size={17} color="#E0F2FE" />
                <Text style={styles.matchAgainText}>Match again</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => {
                onClose();
                onLeave();
              }}
              accessibilityRole="button"
              style={[styles.leaveBtn, showMatchAgain && onMatchAgain ? { flex: 1 } : undefined]}
            >
              <Ionicons name="exit-outline" size={18} color="#FECACA" />
              <Text style={styles.leaveText}>Leave</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,16,22,0.52)',
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  drawer: {
    width: 310,
    maxWidth: '88%',
    backgroundColor: 'rgba(12,24,34,0.94)',
    borderTopLeftRadius: 22,
    borderBottomLeftRadius: 22,
    borderLeftWidth: 1.5,
    borderColor: 'rgba(56,189,248,0.4)',
    paddingHorizontal: 18,
    paddingTop: 18,
    gap: 14,
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: '#FFFBEB',
    fontSize: 19,
    fontWeight: '900',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sliderBlock: {
    gap: 8,
  },
  sliderLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  label: {
    color: '#F5E7D3',
    fontSize: 14.5,
    fontWeight: '700',
  },
  valueText: {
    color: '#FDE68A',
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  stepRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stepSeg: {
    flex: 1,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  stepSegActive: {
    backgroundColor: '#22D3EE',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  footerRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  matchAgainBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 999,
    backgroundColor: 'rgba(56,189,248,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.45)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  matchAgainText: {
    color: '#E0F2FE',
    fontSize: 14,
    fontWeight: '900',
  },
  leaveBtn: {
    minHeight: 46,
    borderRadius: 999,
    backgroundColor: 'rgba(239,68,68,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.45)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  leaveText: {
    color: '#FECACA',
    fontSize: 15,
    fontWeight: '900',
  },
});
