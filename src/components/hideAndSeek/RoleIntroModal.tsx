import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import type { HideAndSeekRole } from '@/types/hideAndSeek';
import HS_HOSPITAL_BG from '../../../assets/images/hs_hospital_bg.jpg';

interface RoleIntroModalProps {
  visible: boolean;
  role: HideAndSeekRole;
  onClose: () => void;
}

/**
 * Replicates `00:57`–`00:59`:
 * 1) Brief kraft-paper crimson circular **Stamp Transition** (`ROUND START`)
 * 2) Transitions smoothly into the 3-panel aged-parchment **Role Briefing Card**
 *    (`You are the Hider` / `You are the Seeker`).
 */
export function RoleIntroModal({ visible, role, onClose }: RoleIntroModalProps) {
  const { height } = useWindowDimensions();
  const [showStamp, setShowStamp] = useState(true);
  const stampScale = useRef(new Animated.Value(2.1)).current;

  useEffect(() => {
    if (!visible) {
      setShowStamp(true);
      return;
    }
    setShowStamp(true);
    stampScale.setValue(2.1);
    Animated.spring(stampScale, {
      toValue: 1,
      friction: 6,
      tension: 110,
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(() => setShowStamp(false), 950);
    return () => clearTimeout(timer);
  }, [stampScale, visible]);

  if (!visible) return null;
  const isHider = role === 'hider';
  const panelHeight = Math.max(118, Math.min(160, Math.round(height * 0.42)));

  const panels = isHider
    ? [
        { icon: 'cube-outline' as const, label: 'Transform into object', color: '#38BDF8' },
        { icon: 'walk-outline' as const, label: 'Avoid being hunted', color: '#FDE047' },
        { icon: 'time-outline' as const, label: 'Survive until time runs out to win', color: '#C084FC' },
      ]
    : [
        { icon: 'radio-outline' as const, label: 'Use Radar to track Hiders', color: '#38BDF8' },
        { icon: 'search-outline' as const, label: 'Spot disguised objects', color: '#FDE047' },
        { icon: 'flash-outline' as const, label: 'Eliminate all Hiders to win', color: '#FB7185' },
      ];

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent>
      {showStamp ? (
        <View style={styles.stampBackdrop}>
          <Animated.View
            style={[
              styles.stampOuterRing,
              { transform: [{ scale: stampScale }, { rotate: '-10deg' }] },
            ]}
          >
            <View style={styles.stampInnerRing}>
              <Ionicons
                name={isHider ? 'walk' : 'search'}
                size={46}
                color="#C93B2B"
              />
              <Text style={styles.stampTxt}>
                {isHider ? 'HIDER' : 'SEEKER'}
              </Text>
              <Text style={styles.stampSub}>HIDE & SEEK</Text>
            </View>
          </Animated.View>
        </View>
      ) : (
        <View style={styles.backdrop}>
          <LinearGradient colors={['#DFC092', '#C9A472']} style={styles.card}>
            <View style={styles.headerTab}>
              <Text style={styles.headerTxt}>
                {isHider ? 'You are the Hider' : 'You are the Seeker'}
              </Text>
            </View>

            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close role briefing"
              style={styles.closeTab}
            >
              <Ionicons name="close" size={18} color="#FDE7C3" />
            </Pressable>

            <View style={styles.panelsRow}>
              {panels.map((panel) => (
                <View key={panel.label} style={styles.panelCol}>
                  <View style={[styles.panelFrame, { height: panelHeight }]}>
                    <Image source={HS_HOSPITAL_BG} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    <View style={styles.panelTint} />
                    <View style={[styles.panelIconRing, { borderColor: panel.color }]}>
                      <Ionicons name={panel.icon} size={30} color={panel.color} />
                    </View>
                  </View>
                  <Text style={styles.panelCaption}>{panel.label}</Text>
                </View>
              ))}
            </View>
          </LinearGradient>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  stampBackdrop: {
    flex: 1,
    backgroundColor: '#D2B48C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampOuterRing: {
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 6,
    borderColor: '#C93B2B',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(201,59,43,0.08)',
  },
  stampInnerRing: {
    width: 162,
    height: 162,
    borderRadius: 81,
    borderWidth: 2.5,
    borderStyle: 'dashed',
    borderColor: '#C93B2B',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  stampTxt: {
    color: '#C93B2B',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },
  stampSub: {
    color: '#991B1B',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10,10,12,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 38,
  },
  card: {
    width: '100%',
    maxWidth: 540,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#8B683E',
    paddingTop: 34,
    paddingBottom: 16,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  headerTab: {
    position: 'absolute',
    top: -12,
    backgroundColor: '#ECD5AA',
    borderWidth: 1,
    borderColor: '#A98455',
    paddingHorizontal: 18,
    paddingVertical: 5,
    borderRadius: 3,
  },
  headerTxt: { color: '#5C4327', fontSize: 15, fontWeight: '900' },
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
  panelsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  panelCol: { flex: 1, alignItems: 'center', gap: 6 },
  panelFrame: {
    width: '100%',
    height: 150,
    borderRadius: 3,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#3D2E1D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,28,0.58)',
  },
  panelIconRing: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  panelCaption: {
    color: '#5C4327',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 14,
  },
});
