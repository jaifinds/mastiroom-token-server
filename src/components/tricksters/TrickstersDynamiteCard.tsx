import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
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
  { index: 0, label: 'Red', color: '#EF4444', soft: 'rgba(239,68,68,0.2)' },
  { index: 1, label: 'Blue', color: '#3B82F6', soft: 'rgba(59,130,246,0.2)' },
  { index: 2, label: 'Yellow', color: '#EAB308', soft: 'rgba(234,179,8,0.2)' },
] as const;

/**
 * Original copyright-safe 3-fuse dynamite prop with interactive red/blue/yellow wires,
 * glowing 3/3 indicator lights, pliers snip confirmation, and explosion shake animation.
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
  const remaining = Math.max(0, 3 - fusesCut);

  useEffect(() => {
    Animated.timing(pliersAnim, {
      toValue: selectedWire !== null ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [pliersAnim, selectedWire]);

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
          ? `BOOM! ${targetName} was eliminated`
          : `${targetName}: Cut 1 Fuse (${remaining}/3 left)`}
      </Text>

      {/* 3-Cylinder Dynamite Prop + 3 Fuse Lights */}
      <View style={styles.bombBox}>
        <View style={styles.sticksRow}>
          <View style={styles.stick} />
          <View style={styles.stick} />
          <View style={styles.stick} />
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
        <Text style={styles.caption}>1 of 3 wires is live — nobody knows which!</Text>
      </View>

      {/* 3 Colored Wires (Red / Blue / Yellow) */}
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
                  borderColor: alreadyCut ? 'rgba(255,255,255,0.2)' : wire.color,
                  backgroundColor: isSelected ? wire.soft : '#1A110C',
                  opacity: alreadyCut ? 0.38 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.wireArc,
                  {
                    backgroundColor: wire.color,
                    opacity: alreadyCut ? 0.35 : 1,
                  },
                ]}
              />
              {alreadyCut ? (
                <Text style={styles.snippedTag}>CUT</Text>
              ) : (
                <Text style={styles.wireLabel}>{wire.label}</Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* Animated Pliers Snip Confirmation */}
      {isTarget && !exploded ? (
        <Animated.View
          style={[
            styles.cutActionWrap,
            {
              opacity: pliersAnim.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
              transform: [
                {
                  translateY: pliersAnim.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }),
                },
              ],
            },
          ]}
        >
          <Pressable
            disabled={selectedWire === null || isBusy}
            onPress={handleConfirmSnip}
            accessibilityRole="button"
            accessibilityLabel="Cut selected wire"
            style={[
              styles.cutBtn,
              selectedWire === null && { opacity: 0.5 },
            ]}
          >
            <Ionicons name="cut-outline" size={18} color="#451A03" />
            <Text style={styles.cutBtnText}>
              {selectedWire === null
                ? 'Select a wire to cut'
                : `Snip ${WIRES[selectedWire].label} Wire`}
            </Text>
          </Pressable>
        </Animated.View>
      ) : (
        <Text style={styles.waitCopy}>
          Waiting for {targetName} to choose a wire...
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', alignItems: 'center', gap: 10 },
  heading: { color: '#FEF3C7', fontSize: 14, fontWeight: '900', textAlign: 'center' },
  bombBox: {
    width: '100%',
    backgroundColor: '#1E140E',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(239,68,68,0.45)',
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 6,
  },
  sticksRow: { flexDirection: 'row', gap: 6 },
  stick: {
    width: 24,
    height: 46,
    borderRadius: 6,
    backgroundColor: '#B91C1C',
    borderWidth: 1.5,
    borderColor: '#FCA5A5',
  },
  strap: {
    marginTop: -30,
    backgroundColor: '#18181B',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#52525B',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  lightsRow: { flexDirection: 'row', gap: 10 },
  light: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
  },
  lightAlive: { backgroundColor: '#22C55E', borderColor: '#DCFCE7' },
  lightDead: { backgroundColor: '#27272A', borderColor: '#52525B' },
  lightBoom: { backgroundColor: '#EF4444', borderColor: '#FEF08A' },
  caption: { color: '#D6C4B0', fontSize: 11, fontWeight: '700', marginTop: 10 },
  wiresRow: { flexDirection: 'row', gap: 10, width: '100%' },
  wireBtn: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 5,
  },
  wireArc: { width: 30, height: 6, borderRadius: 3 },
  wireLabel: { color: '#FFFBEB', fontSize: 12, fontWeight: '900' },
  snippedTag: { color: '#94A3B8', fontSize: 11, fontWeight: '900' },
  cutActionWrap: { width: '100%' },
  cutBtn: {
    minHeight: 44,
    borderRadius: 999,
    backgroundColor: '#F59E0B',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cutBtnText: { color: '#451A03', fontSize: 14, fontWeight: '900' },
  waitCopy: { color: '#FDE68A', fontSize: 12, fontWeight: '700' },
});
