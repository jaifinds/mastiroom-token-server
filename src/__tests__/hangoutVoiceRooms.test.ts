import { rateLimiter } from '@/security';
import { FirebaseHangoutVoiceRoomService } from '@/services/firebase';
import { MockHangoutVoiceRoomService } from '@/services/mock';

const HOST_PROFILE = {
  id: 'u-host-1',
  playerTag: 'SPY-1001',
  displayName: 'Aarya',
  avatarId: 'av-sky',
  badgeId: 'bd-mic',
  rank: 'Gold' as const,
  level: 3,
  age: 24,
  gender: 'female',
};

const GUEST_PROFILE = {
  id: 'u-guest-2',
  playerTag: 'SPY-2002',
  displayName: 'Vikram',
  avatarId: 'av-coral',
  badgeId: 'bd-flame',
  rank: 'Silver' as const,
  level: 2,
  age: 22,
  gender: 'male',
};

describe('Hangout Voice Rooms (Non-Game Tab)', () => {
  beforeEach(() => {
    rateLimiter.reset();
  });

  it('creates hangout room (title + topic), supports Quick Join, mute/speaking sync, chat sanitizer, and host transfer on leave', async () => {
    const svc = new MockHangoutVoiceRoomService(false);
    expect(await svc.listRooms()).toHaveLength(0);

    const emptyQuick = await svc.quickJoin(GUEST_PROFILE);
    expect(emptyQuick.ok).toBe(false);

    const created = await svc.createRoom({
      title: 'Chill Late Night Beats',
      topic: 'music',
      host: HOST_PROFILE,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Zero spy/word/game fields exist on a hangout room
    const serialized = JSON.stringify(created.room);
    expect(serialized).not.toContain('spyPlayerId');
    expect(serialized).not.toContain('assignedWord');
    expect(serialized).not.toContain('dob');

    // Quick Join seats guest cleanly
    const joined = await svc.quickJoin(GUEST_PROFILE);
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;
    expect(joined.room.participants).toHaveLength(2);
    expect(joined.room.participants[1].seatIndex).toBe(1);

    // XSS chat message blocked; normal message accepted (and rapid spam rate-limited)
    const badChat = await svc.sendMessage(created.room.roomId, GUEST_PROFILE.id, 'Vikram', '<script>alert(1)</script>');
    expect(badChat.ok).toBe(false);
    rateLimiter.reset();
    const okChat = await svc.sendMessage(created.room.roomId, GUEST_PROFILE.id, 'Vikram', 'Hey everyone!');
    expect(okChat.ok).toBe(true);
    const spamChat = await svc.sendMessage(created.room.roomId, GUEST_PROFILE.id, 'Vikram', 'Second fast msg');
    expect(spamChat.ok).toBe(false);

    // Mute stops speaking ring
    svc.setSpeakingParticipants(created.room.roomId, [GUEST_PROFILE.id]);
    await svc.setParticipantMuted(created.room.roomId, GUEST_PROFILE.id, true);
    const afterMute = (await svc.listRooms())[0].participants.find((p) => p.id === GUEST_PROFILE.id);
    expect(afterMute?.isMuted).toBe(true);
    expect(afterMute?.isSpeaking).toBe(false);

    // Host leaving transfers host to remaining guest cleanly
    await svc.leaveRoom(created.room.roomId, HOST_PROFILE.id);
    const afterLeave = (await svc.listRooms())[0];
    expect(afterLeave.hostId).toBe(GUEST_PROFILE.id);
    expect(afterLeave.participants).toHaveLength(1);
  });

  it('uses zero seeded fake rooms in production FirebaseHangoutVoiceRoomService', async () => {
    const store = new Map<string, Record<string, unknown>>();
    const fbSvc = new FirebaseHangoutVoiceRoomService({
      getDoc: async <T extends Record<string, unknown>>(p: string) =>
        (store.get(p) as T | undefined) ?? null,
      setDoc: async (p, d, merge) => {
        store.set(p, merge ? { ...(store.get(p) ?? {}), ...d } : d);
      },
      deleteDoc: async (p) => {
        store.delete(p);
      },
      queryCollection: async <T extends Record<string, unknown>>(col: string) => {
        const prefix = `${col}/`;
        const rows: Array<{ id: string; data: T }> = [];
        for (const [k, v] of store.entries()) {
          if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
            rows.push({ id: k.slice(prefix.length), data: v as T });
          }
        }
        return rows;
      },
      onDocSnapshot: () => () => undefined,
    });

    expect(await fbSvc.listRooms()).toHaveLength(0);

    const created = await fbSvc.createRoom({
      title: 'Cricket Talk',
      topic: 'cricket',
      host: HOST_PROFILE,
    });
    expect(created.ok).toBe(true);
    expect(await fbSvc.listRooms()).toHaveLength(1);
  });
});
