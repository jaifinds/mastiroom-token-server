import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  resolveChatBubbleStyle,
  resolveNameStyleColor,
  resolveTitleTag,
} from '@/domain/cosmeticStyles';
import { sanitizePublicCosmetics } from '@/domain/publicCosmetics';
import { isUserBlocked } from '@/services/firebase';
import { Radii, Spacing } from '@/theme';
import type { EventLogEntry, RoomPlayer } from '@/types';

interface EventLogProps {
  entries: EventLogEntry[];
  players?: RoomPlayer[];
  localPlayerId?: string;
  chatBubbleId?: string;
  nameStyleId?: string;
  titleId?: string;
}

function getKindMeta(kind: EventLogEntry['kind']): {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  label: string;
  labelColor: string;
} {
  switch (kind) {
    case 'join':
    case 'honor':
    case 'system':
      return { icon: 'notifications', iconColor: '#FACC15', label: 'System', labelColor: '#FDE047' };
    case 'phase':
      return { icon: 'notifications', iconColor: '#FBBF24', label: 'Judge', labelColor: '#BAE6FD' };
    case 'turn':
      return { icon: 'chatbubble-ellipses', iconColor: '#7DD3FC', label: 'Turn', labelColor: '#7DD3FC' };
    case 'vote':
      return { icon: 'hand-left', iconColor: '#FDE047', label: 'Vote', labelColor: '#FDE68A' };
    case 'chat':
      return { icon: 'chatbubble-ellipses', iconColor: '#93C5FD', label: 'Chat', labelColor: '#93C5FD' };
    case 'error':
      return { icon: 'alert-circle', iconColor: '#FCA5A5', label: 'Alert', labelColor: '#FCA5A5' };
  }
}

/**
 * Always-visible, readable, scrollable dark translucent chat log matching UI reference 3.
 */
export function EventLog({
  entries,
  players = [],
  localPlayerId,
  chatBubbleId,
  nameStyleId,
  titleId,
}: EventLogProps) {
  const scrollRef = useRef<ScrollView>(null);
  const localBubble = resolveChatBubbleStyle(chatBubbleId);
  const localNameColor = nameStyleId ? resolveNameStyleColor(nameStyleId) : null;
  const localTitle = resolveTitleTag(titleId);
  const playerMap = new Map<string, RoomPlayer>();
  for (const p of players) playerMap.set(p.id, p);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [entries.length]);

  const visibleEntries = entries.filter(
    (entry) => !(entry.kind === 'chat' && entry.senderId && isUserBlocked(entry.senderId)),
  );

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        {visibleEntries.length === 0 ? (
          <Text style={styles.empty}>Room messages and game updates appear here.</Text>
        ) : (
          visibleEntries.map((entry) => {
            const meta = getKindMeta(entry.kind);
            const isLocalChat =
              entry.kind === 'chat' && Boolean(localPlayerId && entry.senderId === localPlayerId);
            const sender = entry.kind === 'chat' && entry.senderId ? playerMap.get(entry.senderId) : undefined;
            const senderCosmetics = sanitizePublicCosmetics(sender?.equippedCosmetics);
            const bubbleStyle =
              entry.kind === 'chat'
                ? isLocalChat
                  ? localBubble ?? resolveChatBubbleStyle(senderCosmetics.equippedChatBubbleId)
                  : resolveChatBubbleStyle(senderCosmetics.equippedChatBubbleId)
                : null;
            const senderNameColor =
              entry.kind === 'chat'
                ? isLocalChat
                  ? localNameColor ??
                    (senderCosmetics.equippedNameStyleId
                      ? resolveNameStyleColor(senderCosmetics.equippedNameStyleId)
                      : null)
                  : senderCosmetics.equippedNameStyleId
                    ? resolveNameStyleColor(senderCosmetics.equippedNameStyleId)
                    : null
                : null;
            const senderTitle =
              entry.kind === 'chat'
                ? isLocalChat
                  ? localTitle ?? resolveTitleTag(senderCosmetics.equippedTitleId)
                  : resolveTitleTag(senderCosmetics.equippedTitleId)
                : null;
            const useCustomBubble = Boolean(bubbleStyle);
            return (
              <View
                key={entry.id}
                style={[
                  styles.line,
                  useCustomBubble && {
                    backgroundColor: bubbleStyle!.bg,
                    borderWidth: 1,
                    borderColor: bubbleStyle!.border,
                    borderRadius: 10,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                  },
                ]}
              >
                <Ionicons name={meta.icon} size={13} color={meta.iconColor} style={styles.icon} />
                <Text
                  style={[
                    styles.message,
                    useCustomBubble && { color: bubbleStyle!.textColor },
                  ]}
                >
                  <Text
                    style={[
                      styles.tag,
                      {
                        color:
                          senderNameColor && senderNameColor !== '#FFFFFF'
                            ? senderNameColor
                            : meta.labelColor,
                      },
                    ]}
                  >
                    {senderTitle ? `[${senderTitle.text}] ` : ''}
                    {meta.label}:{' '}
                  </Text>
                  {entry.message}
                </Text>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: Spacing.md,
    height: 112,
    flexShrink: 0,
    backgroundColor: 'rgba(6,24,72,0.58)',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(147,197,253,0.22)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
  },
  content: {
    gap: 5,
    paddingBottom: 4,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  icon: {
    marginTop: 2,
  },
  message: {
    flex: 1,
    color: '#F1F5F9',
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
  },
  tag: {
    fontWeight: '800',
  },
  empty: {
    color: 'rgba(226,232,240,0.65)',
    fontSize: 12,
  },
});
