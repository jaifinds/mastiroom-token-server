import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  TRICKSTERS_HATS,
  TRICKSTERS_LEADING_EFFECTS,
  TRICKSTERS_QUESTION_EFFECTS,
} from '@/domain/trickstersCafe';
import type {
  TrickstersHatId,
  TrickstersLeadingEffectId,
  TrickstersPreferences,
  TrickstersQuestionEffectId,
} from '@/types/tricksters';

interface TrickstersShopDrawerProps {
  visible: boolean;
  prefs: TrickstersPreferences;
  onUpdatePrefs: (patch: Partial<TrickstersPreferences>) => void;
  onClose: () => void;
}

/**
 * Customization drawer matching screenshot 5 (`Hat`, `Question Effect`, `Leading Effect`)
 * using 100% original copyright-safe geometric crests (zero animal heads).
 */
export function TrickstersShopDrawer({
  visible,
  prefs,
  onUpdatePrefs,
  onClose,
}: TrickstersShopDrawerProps) {
  const [tab, setTab] = useState<'hat' | 'question' | 'leading'>('hat');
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
            <View style={styles.tabs}>
              <TabPill label="Hat" active={tab === 'hat'} onPress={() => setTab('hat')} />
              <TabPill label="Question Effect" active={tab === 'question'} onPress={() => setTab('question')} />
              <TabPill label="Leading Effect" active={tab === 'leading'} onPress={() => setTab('leading')} />
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close style drawer">
              <Ionicons name="close" size={18} color="#FEF3C7" />
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.grid}>
            {tab === 'hat'
              ? TRICKSTERS_HATS.map((item) => {
                  const selected = prefs.hatId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => onUpdatePrefs({ hatId: item.id as TrickstersHatId })}
                      style={[styles.card, selected && styles.cardSelected]}
                    >
                      <View style={[styles.iconCircle, { borderColor: item.accent }]}>
                        <Ionicons
                          name={item.icon as keyof typeof Ionicons.glyphMap}
                          size={26}
                          color={item.accent}
                        />
                      </View>
                      <Text style={styles.cardLabel}>{item.label}</Text>
                      <Text style={styles.cardSub}>{selected ? 'Equipped' : 'Select'}</Text>
                    </Pressable>
                  );
                })
              : tab === 'question'
                ? TRICKSTERS_QUESTION_EFFECTS.map((item) => {
                    const selected = prefs.questionEffectId === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() =>
                          onUpdatePrefs({ questionEffectId: item.id as TrickstersQuestionEffectId })
                        }
                        style={[styles.card, selected && styles.cardSelected]}
                      >
                        <View style={[styles.iconCircle, { borderColor: item.accent }]}>
                          <Ionicons
                            name={item.icon as keyof typeof Ionicons.glyphMap}
                            size={26}
                            color={item.accent}
                          />
                        </View>
                        <Text style={styles.cardLabel}>{item.label}</Text>
                        <Text style={styles.cardSub}>{selected ? 'Equipped' : 'Select'}</Text>
                      </Pressable>
                    );
                  })
                : TRICKSTERS_LEADING_EFFECTS.map((item) => {
                    const selected = prefs.leadingEffectId === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() =>
                          onUpdatePrefs({ leadingEffectId: item.id as TrickstersLeadingEffectId })
                        }
                        style={[styles.card, selected && styles.cardSelected]}
                      >
                        <View style={[styles.iconCircle, { borderColor: item.accent }]}>
                          <Ionicons
                            name={item.icon as keyof typeof Ionicons.glyphMap}
                            size={26}
                            color={item.accent}
                          />
                        </View>
                        <Text style={styles.cardLabel}>{item.label}</Text>
                        <Text style={styles.cardSub}>{selected ? 'Equipped' : 'Select'}</Text>
                      </Pressable>
                    );
                  })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function TabPill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.tabPill, active && styles.tabPillActive]}>
      <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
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
    width: 350,
    maxWidth: '92%',
    backgroundColor: 'rgba(12,24,34,0.94)',
    borderTopLeftRadius: 22,
    borderBottomLeftRadius: 22,
    borderLeftWidth: 1.5,
    borderColor: 'rgba(56,189,248,0.4)',
    paddingHorizontal: 14,
    paddingTop: 16,
    gap: 12,
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  tabs: {
    flexDirection: 'row',
    gap: 6,
    flex: 1,
    flexWrap: 'wrap',
  },
  tabPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  tabPillActive: {
    backgroundColor: '#F59E0B',
  },
  tabText: {
    color: '#D6C4B0',
    fontSize: 12,
    fontWeight: '800',
  },
  tabTextActive: {
    color: '#451A03',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    gap: 12,
    paddingVertical: 4,
  },
  card: {
    width: 112,
    backgroundColor: '#183244',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    gap: 8,
  },
  cardSelected: {
    borderColor: '#22D3EE',
    backgroundColor: '#0E425B',
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardLabel: {
    color: '#FFFBEB',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  cardSub: {
    color: '#F59E0B',
    fontSize: 10.5,
    fontWeight: '700',
  },
});
