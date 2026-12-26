import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { TRICKSTERS_RULES_SLIDES } from '@/domain/trickstersCafe';
import { TrickstersCardView } from './TrickstersCardView';

interface TrickstersRulesModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * 4-slide Rules Modal matching Rules Slides 1–4 (`02:31`).
 * Uses 100% original Jokoo card & fuse artwork.
 */
export function TrickstersRulesModal({ visible, onClose }: TrickstersRulesModalProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const slide = TRICKSTERS_RULES_SLIDES[slideIndex];

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <LinearGradient colors={['#183244', '#0F212E']} style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>
                RULE {slideIndex + 1} / {TRICKSTERS_RULES_SLIDES.length}
              </Text>
              <Text style={styles.title}>{slide.title}</Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close Tricksters Cafe rules"
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color="#FDE68A" />
            </Pressable>
          </View>

          {/* Visual Illustration Frame per Rule Slide */}
          <View style={styles.visualBox}>
            {slideIndex === 0 ? (
              <View style={styles.cardRow}>
                <TrickstersCardView kind="sun" size="sm" />
                <TrickstersCardView kind="moon" size="sm" />
                <TrickstersCardView kind="star" size="sm" />
                <TrickstersCardView kind="magician" size="sm" />
              </View>
            ) : slideIndex === 1 ? (
              <View style={styles.cardRow}>
                <TrickstersCardView faceDown size="sm" />
                <TrickstersCardView faceDown size="sm" />
                <Ionicons name="help-circle" size={32} color="#F59E0B" />
              </View>
            ) : slideIndex === 2 ? (
              <View style={styles.cardRow}>
                <TrickstersCardView kind="sun" size="sm" revealStatus="match" />
                <TrickstersCardView kind="magician" size="sm" revealStatus="match" />
                <TrickstersCardView kind="moon" size="sm" revealStatus="bluff" />
              </View>
            ) : (
              <View style={styles.fuseDemo}>
                <View style={styles.fuseLights}>
                  <View style={[styles.fuseDot, { backgroundColor: '#22C55E' }]} />
                  <View style={[styles.fuseDot, { backgroundColor: '#22C55E' }]} />
                  <View style={[styles.fuseDot, { backgroundColor: '#22C55E' }]} />
                </View>
                <Text style={styles.fuseLabel}>3/3 Fuses — 1 Live Wire</Text>
                <View style={styles.wireRow}>
                  <View style={[styles.wirePill, { backgroundColor: '#EF4444' }]} />
                  <View style={[styles.wirePill, { backgroundColor: '#3B82F6' }]} />
                  <View style={[styles.wirePill, { backgroundColor: '#EAB308' }]} />
                </View>
              </View>
            )}
          </View>

          <Text style={styles.body}>{slide.body}</Text>

          <View style={styles.chipRow}>
            {slide.highlights.map((chip) => (
              <View key={chip} style={styles.chip}>
                <Text style={styles.chipText}>{chip}</Text>
              </View>
            ))}
          </View>

          <View style={styles.dots}>
            {TRICKSTERS_RULES_SLIDES.map((s, idx) => (
              <Pressable key={s.id} onPress={() => setSlideIndex(idx)}>
                <View style={[styles.dot, idx === slideIndex && styles.dotActive]} />
              </Pressable>
            ))}
          </View>

          <View style={styles.footer}>
            <Pressable
              disabled={slideIndex === 0}
              onPress={() => setSlideIndex((i) => Math.max(0, i - 1))}
              style={[styles.navBtn, slideIndex === 0 && { opacity: 0.4 }]}
            >
              <Text style={styles.navText}>Back</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                if (slideIndex < TRICKSTERS_RULES_SLIDES.length - 1) {
                  setSlideIndex((i) => i + 1);
                } else {
                  setSlideIndex(0);
                  onClose();
                }
              }}
              style={styles.primaryBtnWrap}
            >
              <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.primaryBtn}>
                <Text style={styles.primaryText}>
                  {slideIndex < TRICKSTERS_RULES_SLIDES.length - 1 ? 'Next Rule' : 'Got It'}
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
    backgroundColor: 'rgba(10,6,4,0.82)',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  sheet: {
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(245,158,11,0.45)',
    padding: 18,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  eyebrow: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  title: {
    color: '#FFFBEB',
    fontSize: 19,
    fontWeight: '900',
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualBox: {
    backgroundColor: 'rgba(15,23,42,0.72)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.32)',
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fuseDemo: {
    alignItems: 'center',
    gap: 8,
  },
  fuseLights: {
    flexDirection: 'row',
    gap: 8,
  },
  fuseDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#DCFCE7',
  },
  fuseLabel: {
    color: '#FEF3C7',
    fontSize: 12,
    fontWeight: '800',
  },
  wireRow: {
    flexDirection: 'row',
    gap: 12,
  },
  wirePill: {
    width: 38,
    height: 7,
    borderRadius: 4,
  },
  body: {
    color: '#F5E7D3',
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '500',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    backgroundColor: 'rgba(245,158,11,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.4)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: {
    color: '#FDE68A',
    fontSize: 11,
    fontWeight: '800',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  dotActive: {
    width: 22,
    backgroundColor: '#F59E0B',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
  },
  navBtn: {
    flex: 0.4,
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: {
    color: '#FEF3C7',
    fontWeight: '800',
  },
  primaryBtnWrap: {
    flex: 0.6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  primaryBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#451A03',
    fontWeight: '900',
    fontSize: 14.5,
  },
});
