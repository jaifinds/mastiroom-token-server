import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Radii, Shadows, Spacing, TouchTarget } from '@/theme';

const DRAWER_WIDTH = 286;

interface RoomSidebarDrawerProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  isMicEnabled: boolean;
  isSpeakerEnabled: boolean;
  leaveLabel: string;
  onClose: () => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onOpenRules?: () => void;
  onShareInvite?: () => void;
  onCopyCode?: () => void;
  onOpenSubmitWords?: () => void;
  onOpenSafetyReport?: () => void;
  onRequestLeave: () => void;
}

/**
 * Tactile animated left-edge Side Drawer opened by the in-game `≡` button.
 * Never exits the room directly — "Leave Room" routes through the exit confirmation modal.
 */
export function RoomSidebarDrawer({
  visible,
  title,
  subtitle,
  isMicEnabled,
  isSpeakerEnabled,
  leaveLabel,
  onClose,
  onToggleMic,
  onToggleSpeaker,
  onOpenRules,
  onShareInvite,
  onCopyCode,
  onOpenSubmitWords,
  onOpenSafetyReport,
  onRequestLeave,
}: RoomSidebarDrawerProps) {
  const slideX = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (visible) {
      slideX.setValue(-DRAWER_WIDTH);
      Animated.spring(slideX, {
        toValue: 0,
        damping: 22,
        stiffness: 240,
        mass: 0.9,
        useNativeDriver: true,
      }).start();
    }
  }, [slideX, visible]);

  const animateCloseThen = (callback?: () => void) => {
    Animated.timing(slideX, {
      toValue: -DRAWER_WIDTH,
      duration: 160,
      useNativeDriver: true,
    }).start(() => {
      onClose();
      callback?.();
    });
  };

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent>
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={() => animateCloseThen()}
          accessibilityRole="button"
          accessibilityLabel="Close room menu"
        />

        <Animated.View
          style={[
            styles.drawer,
            Shadows.hero,
            { transform: [{ translateX: slideX }] },
          ]}
        >
          <LinearGradient
            colors={['#1D4ED8', '#103582', '#0A225A']}
            style={[
              styles.drawerInner,
              {
                paddingTop: Math.max(48, insets.top + 12),
                paddingBottom: Math.max(Spacing.xl, insets.bottom + Spacing.md),
              },
            ]}
          >
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={styles.title} numberOfLines={1}>
                  {title}
                </Text>
                {subtitle ? (
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => animateCloseThen()}
                accessibilityRole="button"
                accessibilityLabel="Resume room"
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
              <DrawerItem
                icon="play-circle"
                label="Resume / Close Menu"
                accent="#4ADE80"
                onPress={() => animateCloseThen()}
              />

              <Text style={styles.sectionLabel}>LIVE VOICE</Text>
              <DrawerItem
                icon={isMicEnabled ? 'mic' : 'mic-off'}
                label={isMicEnabled ? 'Microphone: ON' : 'Microphone: Muted'}
                accent={isMicEnabled ? '#4ADE80' : '#F87171'}
                rightPill={isMicEnabled ? 'ON' : 'OFF'}
                rightPillActive={isMicEnabled}
                onPress={onToggleMic}
              />
              <DrawerItem
                icon={isSpeakerEnabled ? 'volume-high' : 'volume-mute'}
                label={isSpeakerEnabled ? 'Speaker: ON' : 'Speaker: Deafened'}
                accent={isSpeakerEnabled ? '#38BDF8' : '#F87171'}
                rightPill={isSpeakerEnabled ? 'ON' : 'OFF'}
                rightPillActive={isSpeakerEnabled}
                onPress={onToggleSpeaker}
              />

              <Text style={styles.sectionLabel}>ROOM ACTIONS</Text>
              {onOpenRules ? (
                <DrawerItem
                  icon="book-outline"
                  label="Game Rules / How to Play"
                  accent="#FDE047"
                  onPress={() => animateCloseThen(onOpenRules)}
                />
              ) : null}
              {onShareInvite ? (
                <DrawerItem
                  icon="share-social-outline"
                  label="Share Room Invite"
                  accent="#BAE6FD"
                  onPress={() => animateCloseThen(onShareInvite)}
                />
              ) : null}
              {onCopyCode ? (
                <DrawerItem
                  icon="copy-outline"
                  label="Copy Room Code"
                  accent="#BAE6FD"
                  onPress={() => animateCloseThen(onCopyCode)}
                />
              ) : null}
              {onOpenSubmitWords ? (
                <DrawerItem
                  icon="create-outline"
                  label="Submit a Word"
                  accent="#FCD34D"
                  onPress={() => animateCloseThen(onOpenSubmitWords)}
                />
              ) : null}
              {onOpenSafetyReport ? (
                <DrawerItem
                  icon="shield-outline"
                  label="Safety & Report"
                  accent="#FCA5A5"
                  onPress={() => animateCloseThen(onOpenSafetyReport)}
                />
              ) : null}
            </ScrollView>

            <View style={styles.footer}>
              <Pressable
                onPress={() => animateCloseThen(onRequestLeave)}
                accessibilityRole="button"
                accessibilityLabel={leaveLabel}
                style={styles.leaveBtn}
              >
                <Ionicons name="exit-outline" size={19} color="#FECACA" />
                <Text style={styles.leaveText}>{leaveLabel}</Text>
              </Pressable>
            </View>
          </LinearGradient>
        </Animated.View>
      </View>
    </Modal>
  );
}

function DrawerItem({
  icon,
  label,
  accent,
  rightPill,
  rightPillActive,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  accent: string;
  rightPill?: string;
  rightPillActive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.item}>
      <Ionicons name={icon} size={19} color={accent} />
      <Text style={styles.itemText} numberOfLines={1}>
        {label}
      </Text>
      {rightPill ? (
        <View
          style={[
            styles.pill,
            { backgroundColor: rightPillActive ? '#16A34A' : '#DC2626' },
          ]}
        >
          <Text style={styles.pillText}>{rightPill}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4,12,38,0.62)',
  },
  drawer: {
    width: DRAWER_WIDTH,
    height: '100%',
    borderTopRightRadius: Radii.xl,
    borderBottomRightRadius: Radii.xl,
    overflow: 'hidden',
    borderRightWidth: 1.5,
    borderColor: 'rgba(147,197,253,0.45)',
  },
  drawerInner: {
    flex: 1,
    paddingTop: 48,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
    justifyContent: 'space-between',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.16)',
  },
  headerCopy: { flex: 1, gap: 2 },
  title: { color: '#FEF08A', fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] },
  subtitle: { color: '#BAE6FD', fontSize: 11.5, fontWeight: '700' },
  closeBtn: {
    width: TouchTarget.min - 8,
    height: TouchTarget.min - 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingVertical: Spacing.md,
    gap: 7,
  },
  sectionLabel: {
    color: 'rgba(186,230,253,0.75)',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 8,
    marginBottom: 2,
    paddingHorizontal: 4,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 46,
    borderRadius: Radii.md,
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: Spacing.md,
  },
  itemText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  pill: {
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  footer: {
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
  },
  leaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs + 2,
    minHeight: 48,
    borderRadius: Radii.pill,
    backgroundColor: 'rgba(220,38,38,0.88)',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  leaveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
});
