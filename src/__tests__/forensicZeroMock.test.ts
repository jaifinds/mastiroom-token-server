import type { IncomingMessage, ServerResponse } from 'http';
import {
  FirebaseCoinEconomyService,
  FirebaseFriendsService,
  FirebaseGameRoomService,
  attachSafetyFirestore,
  blockUser,
  clearSafetyStateForTests,
  fetchModerationReports,
  hydrateBlockedUsers,
  isUserBlocked,
  submitSafetyReport,
  type FirestoreDriver,
} from '@/services/firebase';
import { LiveKitVoiceRoomService } from '@/services/livekit';
import { MockGameRoomService, MockVoiceRoomService } from '@/services/mock';

type HandlerFn = (
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) => void | Promise<void>;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const livekitTokenHandler = require('../../api/livekit-token.js') as HandlerFn;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const matchAuthorityHandler = require('../../api/match-authority.js') as HandlerFn;

function invokeHandler(
  handler: HandlerFn,
  method: string,
  body?: unknown,
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve) => {
    let status = 200;
    const req = {
      method,
      headers: {},
      body,
      socket: { remoteAddress: '10.0.0.1' },
      on: () => req,
    } as unknown as IncomingMessage & { body?: unknown };
    const res = {
      headersSent: false,
      setHeader: () => undefined,
      writeHead: (code: number) => {
        status = code;
      },
      end: (chunk?: string) => {
        resolve({ status, json: chunk ? (JSON.parse(chunk) as Record<string, unknown>) : {} });
      },
    } as unknown as ServerResponse;
    void handler(req, res);
  });
}

function makeFailingFirestore(overrides?: Partial<FirestoreDriver>): FirestoreDriver {
  return {
    getDoc: async () => {
      throw new Error('Firestore offline');
    },
    setDoc: async () => {
      throw new Error('Firestore write denied');
    },
    deleteDoc: async () => {
      throw new Error('Firestore delete denied');
    },
    queryCollection: async () => {
      throw new Error('Firestore query failed');
    },
    onDocSnapshot: () => () => undefined,
    ...overrides,
  };
}

describe('Forensic Zero-Mock & No-Fake-Success Regressions', () => {
  afterEach(() => {
    clearSafetyStateForTests();
  });

  it('safetyService never reports fake success when Firestore writes fail and hydrates blocks', async () => {
    attachSafetyFirestore(makeFailingFirestore());

    const repRes = await submitSafetyReport({
      reporterId: 'u1',
      targetId: 'u2',
      targetName: 'BadUser',
      context: 'game_room',
      roomCode: 'MROOM1',
      reason: 'Abusive voice chat',
    });
    expect(repRes.ok).toBe(false);
    expect(repRes.message).toMatch(/could not submit report/i);

    const blkRes = await blockUser('u1', 'u2');
    expect(blkRes.ok).toBe(false);
    expect(isUserBlocked('u2')).toBe(false);

    expect(await fetchModerationReports(true)).toEqual([]);

    // Working Firestore hydrates persisted blocks
    attachSafetyFirestore(
      makeFailingFirestore({
        queryCollection: async <T extends Record<string, unknown>>() => [
          { id: 'u99', data: { blockedUid: 'u99' } as unknown as T },
        ],
      }),
    );
    await hydrateBlockedUsers('u1');
    expect(isUserBlocked('u99')).toBe(true);
  });

  it('FirebaseCoinEconomyService rolls back in-memory balance when Firestore persist fails', async () => {
    const econ = new FirebaseCoinEconomyService(makeFailingFirestore());
    await econ.hydrateForUser('u-test');
    const before = econ.getWallet().balance;

    const failRes = await econ.creditMatchReward('r-fail-1', 50, 'Should rollback');
    expect(failRes.ok).toBe(false);
    expect(failRes.errorCode).toBe('NETWORK_ERROR');
    expect(econ.getWallet().balance).toBe(before);

    // Must also clear idempotency key so a real retry can succeed
    const retryAdmin = await econ.adminSetBalance(999, true, 'Should rollback');
    expect(retryAdmin.ok).toBe(false);
    expect(econ.getWallet().balance).toBe(before);
  });

  it('FirebaseFriendsService surfaces error when recipient invite write fails', async () => {
    const store = new Map<string, Record<string, unknown>>([
      [
        'users_private/u1/friends/u2',
        { id: 'u2', playerTag: 'SPY-2222', displayName: 'Pal', avatarId: 'av-sky', badgeId: 'bd-mic', rank: 'Gold', level: 2 },
      ],
    ]);
    const firestore: FirestoreDriver = {
      getDoc: async () => null,
      setDoc: async (path) => {
        if (path.includes('/invites/')) {
          throw new Error('Invite denied');
        }
      },
      deleteDoc: async () => undefined,
      queryCollection: async <T extends Record<string, unknown>>(col: string) =>
        Array.from(store.entries())
          .filter(([k]) => k.startsWith(`${col}/`))
          .map(([k, v]) => ({ id: k.slice(col.length + 1), data: v as T })),
      onDocSnapshot: () => () => undefined,
    };

    const friends = new FirebaseFriendsService(firestore);
    await friends.hydrateForUser('u1');
    const inv = await friends.inviteFriendToRoom('u2', 'ABCD12');
    expect(inv.ok).toBe(false);
  });

  it('FirebaseGameRoomService surfaces errors, deletes empty owned room on leave, and syncs chat senderId', async () => {
    const failingRoom = new FirebaseGameRoomService(
      makeFailingFirestore(),
      new MockGameRoomService(false, false),
    );
    await expect(
      failingRoom.createRoom({
        mode: 'quick',
        isPrivate: false,
        entryFee: 5,
        host: { id: 'u1', displayName: 'Host', avatarId: 'av-sky', badgeId: 'bd-mic', rank: 'Bronze' },
      }),
    ).rejects.toThrow(/could not create live room/i);

    const joinErr = await failingRoom.joinRoomByCode('ABCD12', {
      id: 'u1',
      displayName: 'Host',
      avatarId: 'av-sky',
      badgeId: 'bd-mic',
      rank: 'Bronze',
    });
    expect(joinErr.ok).toBe(false);
    if (!joinErr.ok) {
      expect(joinErr.error).toMatch(/unable to reach live rooms/i);
    }

    // Working store: chat syncs senderId to room doc AND owner leaving empty room deletes doc
    const store = new Map<string, Record<string, unknown>>();
    const deleted: string[] = [];
    const okFirestore: FirestoreDriver = {
      getDoc: async <T extends Record<string, unknown>>(p: string) =>
        (store.get(p) as T | undefined) ?? null,
      setDoc: async (p, d, merge) => {
        store.set(p, { ...(merge ? store.get(p) ?? {} : {}), ...d });
      },
      deleteDoc: async (p) => {
        deleted.push(p);
        store.delete(p);
      },
      queryCollection: async () => [],
      onDocSnapshot: () => () => undefined,
    };
    const roomSvc = new FirebaseGameRoomService(okFirestore, new MockGameRoomService(false, false));
    const created = await roomSvc.createRoom({
      mode: 'quick',
      isPrivate: false,
      entryFee: 5,
      host: { id: 'u-host', displayName: 'Host', avatarId: 'av-sky', badgeId: 'bd-mic', rank: 'Bronze' },
    });
    roomSvc.appendLog(created.roomId, 'chat', 'Host: Hello world', 'u-host');
    const syncedDoc = store.get(`rooms/${created.roomId}`) as {
      eventLog: Array<{ kind: string; senderId?: string }>;
    };
    expect(syncedDoc.eventLog.some((e) => e.kind === 'chat' && e.senderId === 'u-host')).toBe(true);

    await roomSvc.leaveRoom(created.roomId, 'u-host');
    expect(deleted).toContain(`rooms/${created.roomId}`);
  });

  it('LiveKitVoiceRoomService never delegates to MockVoiceRoomService in strictProduction when driver is missing', async () => {
    const lk = new LiveKitVoiceRoomService({
      driver: null,
      fallback: new MockVoiceRoomService(),
      tokenEndpoint: 'https://token.example.com/api/livekit-token',
      strictProduction: true,
    });
    expect(await lk.requestMicrophonePermission()).toBe('denied');
    const micState = await lk.setMicEnabled(true);
    expect(micState.isMicEnabled).toBe(false);
    expect(micState.errorMessage).toMatch(/unavailable/i);
  });

  it('api/livekit-token.js and api/match-authority.js fail CLOSED if VERIFY_FIREBASE_AUTH=true without FIREBASE_WEB_API_KEY', async () => {
    const prevVerify = process.env.VERIFY_FIREBASE_AUTH;
    const prevApiKey = process.env.FIREBASE_WEB_API_KEY;
    const prevUrl = process.env.LIVEKIT_URL;
    const prevKey = process.env.LIVEKIT_API_KEY;
    const prevSec = process.env.LIVEKIT_API_SECRET;
    try {
      process.env.VERIFY_FIREBASE_AUTH = 'true';
      delete process.env.FIREBASE_WEB_API_KEY;
      process.env.LIVEKIT_URL = 'wss://spyvoice-fstrv9j1.livekit.cloud';
      process.env.LIVEKIT_API_KEY = 'APItestkey12345';
      process.env.LIVEKIT_API_SECRET = 'test_secret_not_real_123456789';

      const lkRes = await invokeHandler(livekitTokenHandler, 'POST', {
        roomName: 'MROOM1',
        identity: 'user-1',
      });
      expect(lkRes.status).toBe(401);
      expect(lkRes.json.code).toBe('UNAUTHORIZED');

      const maRes = await invokeHandler(matchAuthorityHandler, 'POST', {
        action: 'assign_round',
        playerIds: ['p1', 'p2', 'p3'],
      });
      expect(maRes.status).toBe(401);
      expect(maRes.json.code).toBe('UNAUTHORIZED');
    } finally {
      process.env.VERIFY_FIREBASE_AUTH = prevVerify;
      process.env.FIREBASE_WEB_API_KEY = prevApiKey;
      process.env.LIVEKIT_URL = prevUrl;
      process.env.LIVEKIT_API_KEY = prevKey;
      process.env.LIVEKIT_API_SECRET = prevSec;
    }
  });
});
