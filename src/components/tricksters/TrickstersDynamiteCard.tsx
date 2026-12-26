import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

interface TrickstersDynamiteCardProps {
  targetName: string;
  isTarget: boolean;
  fusesCut: number;
  cutWireIndices: number[];
  exploded: boolean;
  isBusy: boolean;
  onCutWire: (wireIndex: number) => void;
}

const WIRES = [
  { index: 0, label: 'Red', color: '#EF4444', soft: 'rgba(239,68,68,0.28)' },
  { index: 1, label: 'Blue', color: '#3B82F6', soft: 'rgba(59,130,246,0.28)' },
  { index: 2, label: 'Yellow', color: '#EAB308', soft: 'rgba(234,179,8,0.28)' },
] as const;

/**
 * 3D-shaded 3-cylinder dynamite prop matching f_19 & f_25:
 * - Intact lights glow vibrant GREEN (#22C55E).
 * - Armed/selected warning blinks AMBER.
 * - On lethal detonation (`exploded === true`), ALL 3 lights snap SOLID RED (#EF4444)
 *   with an expanding shockwave ring (matching frame f_25!).
 * - Interactive Red / Blue / Yellow wires with animated pliers snip confirmation.
 */
export function TrickstersDynamiteCard({
  targetName,
  isTarget,
  fusesCut,
  cutWireIndices,
  exploded,
  isBusy,
  onCutWire,
}: TrickstersDynamiteCardProps) {
  const [selectedWire, setSelectedWire] = useState<number | null>(null);
  const pliersAnim = useRef(new Animated.Value(0)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;
  const remaining = Math.max(0, 3 - fusesCut);

  useEffect(() => {
    Animated.spring(pliersAnim, {
      toValue: selectedWire !== null ? 1 : 0,
      friction: 6,
      useNativeDriver: true,
    }).start();
  }, [pliersAnim, selectedWire]);

  useEffect(() => {
    if (!exploded) {
      ringAnim.setValue(0);
      return;
    }
    Animated.sequence([
      Animated.timing(ringAnim, { toValue: 1, duration: 480, useNativeDriver: true }),
      Animated.timing(ringAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [exploded, ringAnim]);

  const handleConfirmSnip = () => {
    if (selectedWire === null || cutWireIndices.includes(selectedWire) || isBusy) return;
    const wire = selectedWire;
    setSelectedWire(null);
    onCutWire(wire);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>
        {exploded
          ? `BOOM! ${targetName} eliminated`
          : `${targetName}: Cut 1 Fuse (${remaining}/3)`}
      </Text>

      <View style={styles.bombWrap}>
        {/* Expanding shockwave ring on detonation */}
        {exploded ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.shockRing,
              {
                opacity: ringAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.85] }),
                transform: [
                  { scale: ringAnim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2.2] }) },
                ],
              },
            ]}
          />
        ) : null}

        <View style={styles.bombBox}>
          {/* Curved colored wire loops emerging above the sticks */}
          <View style={styles.wireArcRow}>
            {WIRES.map((wire) => {
              const cut = cutWireIndices.includes(wire.index);
              return (
                <View
                  key={wire.color}
                  style={[
                    styles.wireTopLoop,
                    {
                      borderColor: wire.color,
                      opacity: cut ? 0.2 : 0.95,
                    },
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.sticksRow}>
            {[0, 1, 2].map((i) => (
              <LinearGradient
                key={i}
                colors={['#DC2626', '#991B1B', '#7F1D1D']}
                style={styles.stick}
              />
            ))}
          </View>

          <View style={styles.strap}>
            <View style={styles.lightsRow}>
              {[0, 1, 2].map((i) => (
                <View
                  key={i}
                  style={[
                    styles.light,
                    exploded
                      ? styles.lightBoom
                      : i < remaining
                        ? styles.lightAlive
                        : styles.lightDead,
                  ]}
                />
              ))}
            </View>
          </View>
          <Text style={styles.caption}>
            {exploded ? 'LIVE WIRE CUT!' : '1 live wire • Cut carefully'}
          </Text>
        </View>
      </View>

      {/* Interactive Wire Select Buttons */}
      <View style={styles.wiresRow}>
        {WIRES.map((wire) => {
          const alreadyCut = cutWireIndices.includes(wire.index);
          const isSelected = selectedWire === wire.index;
          return (
            <Pressable
              key={wire.color}
              disabled={!isTarget || alreadyCut || isBusy || exploded}
              onPress={() => setSelectedWire((prev) => (prev === wire.index ? null : wire.index))}
              accessibilityRole="button"
              accessibilityLabel={`Select ${wire.label} wire`}
              style={[
                styles.wireBtn,
                {
                  borderColor: alreadyCut ? 'rgba(255,255,255,0.18)' : wire.color,
                  backgroundColor: isSelected ? wire.soft : 'rgba(20,14,10,0.9)',
                  opacity: alreadyCut ? 0.36 : 1,
                },
              ]}
            >
              <View style={[styles.wireSwatch, { backgroundColor: wire.color }]} />
              <Text style={styles.wireLabel}>{alreadyCut ? 'CUT' : wire.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {isTarget && !exploded ? (
        <Animated.View
          style={[
            styles.cutWrap,
            {
              opacity: pliersAnim.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
              transform: [
                { scale: pliersAnim.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1.02] }) },
              ],
            },
          ]}
        >
          <Pressable
            disabled={selectedWire === null || isBusy}
            onPress={handleConfirmSnip}
            accessibilityRole="button"
            accessibilityLabel="Cut selected wire"
            style={[styles.cutBtn, selectedWire === null && { opacity: 0.5 }]}
          >
            <LinearGradient
              colors={['#FFD54F', '#F59E0B', '#D97706']}
              style={styles.cutBtnInner}
            >
              <Ionicons name="cut" size={18} color="#451A03" />
              <Text style={styles.cutBtnText}>
                {selectedWire === null
                  ? 'Tap a wire to aim pliers'
                  : `Snip ${WIRES[selectedWire].label} Wire`}
              </Text>
            </LinearGradient>
          </Pressable>
        </Animated.View>
      ) : (
        <Text style={styles.waitCopy}>
          {exploded ? 'Transitioning table...' : `Waiting for ${targetName} to snip a wire...`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', alignItems: 'center', gap: 8 },
  heading: { color: '#FFFBEB', fontSize: 13.5, fontWeight: '900', textAlign: 'center' },
  bombWrap: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  shockRing: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 5,
    borderColor: '#FDE047',
  },
  bombBox: {
    width: '100%',
    backgroundColor: 'rgba(15,23,42,0.8)',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(248,113,113,0.48)',
    paddingTop: 14,
    paddingBottom: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  wireArcRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: -4,
    zIndex: 0,
  },
  wireTopLoop: {
    width: 24,
    height: 16,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderWidth: 3,
    borderBottomWidth: 0,
  },
  sticksRow: { flexDirection: 'row', gap: 6, zIndex: 1 },
  stick: {
    width: 26,
    height: 44,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  strap: {
    zIndex: 2,
    marginTop: -29,
    backgroundColor: '#09090B',
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#52525B',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  lightsRow: { flexDirection: 'row', gap: 10 },
  light: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  lightAlive: {
    backgroundColor: '#22C55E',
    borderColor: '#DCFCE7',
    shadowColor: '#22C55E',
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  lightDead: { backgroundColor: '#27272A', borderColor: '#52525B' },
  lightBoom: {
    backgroundColor: '#EF4444',
    borderColor: '#FEF08A',
    shadowColor: '#EF4444',
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 6,
  },
  caption: { color: '#FDE68A', fontSize: 10.5, fontWeight: '800', marginTop: 10 },
  wiresRow: { flexDirection: 'row', gap: 8, width: '100%' },
  wireBtn: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 4,
  },
  wireSwatch: { width: 26, height: 5, borderRadius: 3 },
  wireLabel: { color: '#FFFBEB', fontSize: 11.5, fontWeight: '900' },
  cutWrap: { width: '100%' },
  cutBtn: { borderRadius: 999, overflow: 'hidden' },
  cutBtnInner: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  cutBtnText: { color: '#451A03', fontSize: 13.5, fontWeight: '900' },
  waitCopy: { color: '#E2E8F0', fontSize: 11.5, fontWeight: '700' },
});
