import React, { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { HIDE_AND_SEEK_OVERVIEW_SLIDES } from '@/domain/hideAndSeek';
import HS_HOSPITAL_BG from '../../../assets/images/hs_hospital_bg.jpg';

interface GameOverviewModalProps {
  visible: boolean;
  onConfirm: () => void;
}

/**
 * 5-slide aged-parchment **Game Overview** modal replicating `00:00`–`00:15` verbatim.
 */
export function GameOverviewModal({ visible, onConfirm }: GameOverviewModalProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const { height } = useWindowDimensions();
  if (!visible) return null;
  const previewHeight = Math.max(116, Math.min(156, Math.round(height * 0.42)));

  const slide = HIDE_AND_SEEK_OVERVIEW_SLIDES[slideIdx];
  const isFirst = slideIdx === 0;
  const isLast = slideIdx === HIDE_AND_SEEK_OVERVIEW_SLIDES.length - 1;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.outerWrap}>
          {/* Left diamond chevron */}
          {!isFirst ? (
            <Pressable
              onPress={() => setSlideIdx((i) => Math.max(0, i - 1))}
              accessibilityRole="button"
              accessibilityLabel="Previous overview slide"
              style={[styles.diamondArrow, { left: -34 }]}
            >
              <Ionicons name="caret-back" size={22} color="#FDE7C3" />
            </Pressable>
          ) : null}

          <LinearGradient colors={['#DFC092', '#CCA675']} style={styles.card}>
            {/* Taped kraft-paper top tab */}
            <View style={styles.headerTab}>
              <Text style={styles.headerTabTxt}>Game Overview</Text>
            </View>

            {/* 16:9 Hospital preview viewport */}
            <View style={[styles.previewBox, { height: previewHeight }]}>
              <Image source={HS_HOSPITAL_BG} style={StyleSheet.absoluteFill} resizeMode="cover" />
              <View style={styles.previewShade} />

              {/* Left pink touch indicator ring */}
              <View style={styles.touchRing} />

              {/* Center illustrated role/mechanic emblem */}
              <View style={styles.centerBadge}>
                <Ionicons
                  name={
                    slide.accentKind === 'teams'
                      ? 'people'
                      : slide.accentKind === 'transform'
                        ? 'swap-horizontal'
                        : slide.accentKind === 'counter'
                          ? 'flash'
                          : slide.accentKind === 'radar'
                            ? 'radio'
                            : 'warning'
                  }
                  size={34}
                  color={
                    slide.accentKind === 'radar'
                      ? '#38BDF8'
                      : slide.accentKind === 'attack'
                        ? '#FB7185'
                        : '#FFFFFF'
                  }
                />
                <Text style={styles.centerBadgeTxt}>{slide.title}</Text>
              </View>

              {/* Bottom-right curved hint arrow + ability icon callout matching f_01 / f_02 / f_03 */}
              <View style={styles.abilityCallout}>
                {slide.accentKind === 'radar' ? (
                  <View style={styles.radarTimer}>
                    <Text style={styles.radarTimerTxt}>55s</Text>
                  </View>
                ) : null}
                <Ionicons name="return-down-forward" size={20} color="#FFFFFF" style={{ marginRight: -2 }} />
                <View style={styles.abilityCircle}>
                  <Ionicons
                    name={
                      slide.accentKind === 'attack'
                        ? 'hand-left'
                        : slide.accentKind === 'radar'
                          ? 'eye'
                          : 'sparkles'
                    }
                    size={22}
                    color="#EC4899"
                  />
                </View>
              </View>
            </View>

            {/* Caption + Confirm button on final slide */}
            <View style={styles.captionWrap}>
              <Text style={styles.captionTxt}>{slide.caption}</Text>
              {slide.secondaryCaption ? (
                <Text style={styles.subCaptionTxt}>{slide.secondaryCaption}</Text>
              ) : null}
            </View>

            {isLast ? (
              <Pressable
                onPress={onConfirm}
                accessibilityRole="button"
                accessibilityLabel="Confirm Game Overview"
                style={({ pressed }) => [styles.confirmBtn, { opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={styles.confirmTxt}>Confirm</Text>
              </Pressable>
            ) : null}
          </LinearGradient>

          {/* Right diamond chevron (hidden on final slide where Confirm appears) */}
          {!isLast ? (
            <Pressable
              onPress={() =>
                setSlideIdx((i) => Math.min(HIDE_AND_SEEK_OVERVIEW_SLIDES.length - 1, i + 1))
              }
              accessibilityRole="button"
              accessibilityLabel="Next overview slide"
              style={[styles.diamondArrow, { right: -34 }]}
            >
              <Ionicons name="caret-forward" size={22} color="#FDE7C3" />
            </Pressable>
          ) : null}

          {/* 5-dot pagination strip */}
          <View style={styles.dotsRow}>
            {HIDE_AND_SEEK_OVERVIEW_SLIDES.map((s, idx) => (
              <Pressable
                key={s.id}
                onPress={() => setSlideIdx(idx)}
                style={[styles.dot, idx === slideIdx && styles.dotActive]}
              />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(12,10,9,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 46,
  },
  outerWrap: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8B683E',
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 14,
    alignItems: 'center',
    gap: 10,
  },
  headerTab: {
    position: 'absolute',
    top: -12,
    backgroundColor: '#ECD5AA',
    borderWidth: 1,
    borderColor: '#A98455',
    paddingHorizontal: 18,
    paddingVertical: 4,
    borderRadius: 3,
  },
  headerTabTxt: {
    color: '#5C4327',
    fontSize: 15,
    fontWeight: '800',
  },
  previewBox: {
    width: '100%',
    height: 146,
    borderRadius: 3,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#4A3620',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18,32,38,0.45)',
  },
  touchRing: {
    position: 'absolute',
    left: 24,
    bottom: 22,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: '#EC4899',
  },
  centerBadge: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(15,23,42,0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  centerBadgeTxt: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '800',
  },
  abilityCallout: {
    position: 'absolute',
    right: 12,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  radarTimer: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(15,23,42,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarTimerTxt: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  abilityCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionWrap: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 12 },
  captionTxt: {
    color: '#5C4327',
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 17,
  },
  subCaptionTxt: {
    color: '#6E5030',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 2,
  },
  confirmBtn: {
    backgroundColor: '#E8AC7E',
    borderWidth: 1.5,
    borderColor: '#9C6B43',
    paddingHorizontal: 32,
    paddingVertical: 8,
    borderRadius: 4,
  },
  confirmTxt: { color: '#3F2A16', fontSize: 14, fontWeight: '900' },
  diamondArrow: {
    position: 'absolute',
    top: '44%',
    width: 28,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  dot: {
    width: 14,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(229,201,158,0.45)',
  },
  dotActive: { backgroundColor: '#F3D2A2', width: 20 },
});
