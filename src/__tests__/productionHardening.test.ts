import type { IncomingMessage, ServerResponse } from 'node:http';
import { AdMobAdvertisingService } from '@/services/ads';
import {
  FirebaseCoinEconomyService,
  FirebaseFriendsService,
  FirebaseGameRoomService,
  type FirebaseClientBundle,
} from '@/services/firebase';
import { MockGameRoomService } from '@/services/mock';
import { createServiceContainer } from '@/services/ServiceContainer';
import { handleRequest } from '../../server/livekit-token';

function createMemoryFirebase(): {
  bundle: FirebaseClientBundle;
  store: Map<string, Record<string, unknown>>;
} {
  const store = new Map<string, Record<string, unknown>>();
  return {
    store,
    bundle: {
      auth: {
        getCurrentUser: () => null,
        signInAnonymously: async () => ({
          uid: 'real-u1',
          isAnonymous: true,
          email: null,
          phoneNumber: null,
          displayName: 'Host',
        }),
        signInWithGoogleIdToken: async () => ({
          uid: 'real-u1',
          isAnonymous: false,
          email: 'host@example.com',
          phoneNumber: null,
          displayName: 'Host',
        }),
        getIdToken: async () => 'token',
        deleteCurrentUser: async () => undefined,
        signOut: async () => undefined,
      },
      firestore: {
        getDoc: async <T extends Record<string, unknown>>(p: string) =>
          (store.get(p) as T | undefined) ?? null,
        setDoc: async (p, d, merge) => {
          store.set(p, merge ? { ...(store.get(p) ?? {}), ...d } : d);
        },
        deleteDoc: async (p) => {
          store.delete(p);
        },
        queryCollection: async <T extends Record<string, unknown>>(
          col: string,
          filters?: Array<{ field: string; op: '==' | '!='; value: unknown }>,
        ) => {
          const prefix = `${col}/`;
          const rows: Array<{ id: string; data: T }> = [];
          for (const [k, v] of store.entries()) {
            if (!k.startsWith(prefix) || k.slice(prefix.length).includes('/')) continue;
            const match = (filters ?? []).every(
              (f: { field: string; op: '==' | '!='; value: unknown }) =>
                f.op === '==' ? v[f.field] === f.value : v[f.field] !== f.value,
            );
            if (match) rows.push({ id: k.slice(prefix.length), data: v as T });
          }
          return rows;
        },
        onDocSnapshot: () => () => undefined,
      },
    },
  };
}

function invokeHandler(
  method: string,
  url: string,
  body?: unknown,
): Promise<{ status: number; json: Record<string, unknown>; headers: Record<string, string> }> {
  return new Promise((resolve) => {
    const headers: Record<string, string> = {};
    let status = 200;
    const req = {
      method,
      url,
      headers: {},
      socket: { remoteAddress: '127.0.0.1' },
      body,
      on: () => req,
    } as unknown as IncomingMessage & { body?: unknown };

    const res = {
      setHeader: (k: string, v: string) => {
        headers[k.toLowerCase()] = v;
      },
      writeHead: (code: number) => {
        status = code;
      },
      end: (chunk?: string) => {
        resolve({
          status,
          headers,
          json: chunk ? (JSON.parse(chunk) as Record<string, unknown>) : {},
        });
      },
    } as unknown as ServerResponse;

    handleRequest(req, res);
  });
}

describe('Vercel Token Server Routing & Health Checks', () => {
  const prevUrl = process.env.LIVEKIT_URL;
  const prevKey = process.env.LIVEKIT_API_KEY;
  const prevSecret = process.env.LIVEKIT_API_SECRET;

  beforeAll(() => {
    process.env.LIVEKIT_URL = 'wss://spyvoice-fstrv9j1.livekit.cloud';
    process.env.LIVEKIT_API_KEY = 'unit_test_key';
    process.env.LIVEKIT_API_SECRET = 'unit_test_secret_placeholder';
  });

  afterAll(() => {
    process.env.LIVEKIT_URL = prevUrl;
    process.env.LIVEKIT_API_KEY = prevKey;
    process.env.LIVEKIT_API_SECRET = prevSecret;
  });

  it('responds 200 on /, /health, /api/health, and GET /api/livekit-token with CORS headers', async () => {
    for (const path of ['/', '/health', '/api/health', '/api/livekit-token']) {
      const r = await invokeHandler('GET', path);
      expect(r.status).toBe(200);
      expect(r.json.ok).toBe(true);
      expect(r.json.envConfigured).toBe(true);
      expect(r.headers['access-control-allow-origin']).toBe('*');
    }

    const opt = await invokeHandler('OPTIONS', '/api/livekit-token');
    expect(opt.status).toBe(204);
  });

  it('mints token on POST /api/livekit-token with { token, url, roomName, identity } and handles bad JSON/env/404/405 without HTTP 500', async () => {
    const ok = await invokeHandler('POST', '/api/livekit-token', {
      roomName: 'MROOM1',
      participantIdentity: 'uid-real-1',
      participantName: 'Aarya',
    });
    expect(ok.status).toBe(200);
    expect(typeof ok.json.token).toBe('string');
    expect(String(ok.json.token).split('.')).toHaveLength(3);
    expect(ok.json.url).toBe('wss://spyvoice-fstrv9j1.livekit.cloud');
    expect(ok.json.serverUrl).toBe('wss://spyvoice-fstrv9j1.livekit.cloud');
    expect(ok.json.roomName).toBe('MROOM1');
    expect(ok.json.identity).toBe('uid-real-1');

    // Invalid string JSON body must return HTTP 400 (NOT unhandled HTTP 500!)
    const badJson = await invokeHandler('POST', '/api/livekit-token', '{not-valid-json');
    expect(badJson.status).toBe(400);
    expect(typeof badJson.json.error).toBe('string');

    // Invalid LIVEKIT_URL must return HTTP 503 JSON without leaking secrets
    process.env.LIVEKIT_URL = 'https://wrong-protocol.example.com';
    const badUrl = await invokeHandler('POST', '/api/livekit-token', {
      roomName: 'MROOM1',
      participantIdentity: 'uid-real-1',
    });
    expect(badUrl.status).toBe(503);
    expect(String(badUrl.json.error)).toContain('wss://');
    process.env.LIVEKIT_URL = 'wss://spyvoice-fstrv9j1.livekit.cloud';

    const notFound = await invokeHandler('GET', '/unknown');
    expect(notFound.status).toBe(404);

    const wrongMethod = await invokeHandler('PUT', '/api/livekit-token');
    expect(wrongMethod.status).toBe(405);
  });
});

describe('Zero Mock / Zero Bot Production Service Container', () => {
  it('wires ZERO bots, ZERO fake rooms, ZERO seeded friends, ZERO seeded leaderboard when useMock=false', async () => {
    const { bundle, store } = createMemoryFirebase();
    const container = createServiceContainer({ firebase: bundle }, false);

    // Zero fake rooms, zero fake friends, zero fake leaderboard
    expect(container.room.listActiveRooms()).toHaveLength(0);
    expect(await container.hangout.listRooms()).toHaveLength(0);
    expect(container.friends.getFriends()).toHaveLength(0);
    expect(container.friends.getSuggestedPlayers()).toHaveLength(0);

    const lb = container.economy.getLeaderboard({
      id: 'real-u1',
      displayName: 'RealHost',
      avatarId: 'av-sky',
      rank: 'Gold',
      rankPoints: 100,
    });
    expect(lb).toHaveLength(1);
    expect(lb[0].playerId).toBe('real-u1');

    // Creating a room in production adds ONLY the real host (ZERO MOCK_BOTS)
    const created = await container.room.createRoom({
      mode: 'quick',
      stake: 'classic',
      isPrivate: false,
      entryFee: 5,
      targetPlayerCount: 6,
      host: {
        id: 'real-u1',
        playerTag: 'SPY-1111',
        displayName: 'RealHost',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Gold',
        level: 1,
      },
    });
    expect(created.players).toHaveLength(1);
    expect(created.players[0].isBot).toBe(false);

    // Strict AdMob returns explicit error when driver is null (never fake mock coins)
    const adRes = await container.ads.showRewardedAd(15);
    expect(adRes.status).toBe('error');
    expect(adRes.rewardCoins).toBe(0);

    // Strict LiveKit returns error when driver is null
    const voiceRes = await container.voice.connect(created.roomId, 'real-u1', ['real-u1']);
    expect(voiceRes.connectionState).toBe('error');

    // FirebaseFriendsService + FirebaseCoinEconomyService persist strictly to Firestore
    expect(container.friends).toBeInstanceOf(FirebaseFriendsService);
    expect(container.economy).toBeInstanceOf(FirebaseCoinEconomyService);

    await store.set('public_profiles/real-u2', {
      playerTag: 'SPY-2222',
      displayName: 'RealFriend',
      avatarId: 'av-mint',
      badgeId: 'bd-mic',
      rank: 'Silver',
      level: 2,
    });
    await container.friends.hydrateForUser?.('real-u1');
    const added = await container.friends.addFriendByTag('SPY-2222', 'real-u1', 'SPY-1111');
    expect(added.ok).toBe(true);
    expect(container.friends.getFriends()).toHaveLength(1);
  });

  it('preloads rewarded ads and surfaces exact driver failure messages', async () => {
    let preloaded = 0;
    const svc = new AdMobAdvertisingService(
      {
        requestUmpConsent: async () => ({ status: 'obtained', canRequestPersonalizedAds: true }),
        preloadRewarded: async () => {
          preloaded += 1;
          return true;
        },
        showRewarded: async () => ({
          status: 'no_ad',
          errorMessage: 'No fill — ads aren\'t ready right now.',
        }),
        showInterstitial: async () => 'shown',
      },
      null,
      true,
    );

    await svc.requestConsentIfRequired();
    await new Promise((r) => setTimeout(r, 10));
    expect(preloaded).toBeGreaterThanOrEqual(1);

    const res = await svc.showRewardedAd(15);
    expect(res.status).toBe('no_ad');
    expect(res.rewardCoins).toBe(0);
    expect(res.errorMessage).toContain('No fill');
  });

  it('FirebaseGameRoomService.refreshActiveRooms returns real public LOBBY rooms only (zero fake rooms) and joins remote room state', async () => {
    const { bundle, store } = createMemoryFirebase();
    const delegate = new MockGameRoomService(false, false);
    const fbRooms = new FirebaseGameRoomService(bundle.firestore, delegate);

    // Empty Firestore -> strictly 0 rooms (no dummy/seeded rooms)
    expect(await fbRooms.refreshActiveRooms()).toHaveLength(0);

    // Seed one private room, one active DISCUSSION room, and one real public LOBBY room
    await store.set('rooms/priv-1', {
      roomId: 'priv-1',
      roomCode: 'PRIV11',
      ownerPlayerId: 'host-a',
      mode: 'quick',
      isPrivate: true,
      phase: 'LOBBY',
      players: [{ id: 'host-a', displayName: 'Priya' }],
    });
    await store.set('rooms/busy-1', {
      roomId: 'busy-1',
      roomCode: 'BUSY22',
      ownerPlayerId: 'host-b',
      mode: 'ranked',
      isPrivate: false,
      phase: 'DISCUSSION',
      players: [{ id: 'host-b', displayName: 'Riya' }],
    });
    await store.set('rooms/open-1', {
      roomId: 'open-1',
      roomCode: 'LIVE99',
      ownerPlayerId: 'host-c',
      mode: 'quick',
      isPrivate: false,
      phase: 'LOBBY',
      maxPlayers: 6,
      roundNumber: 1,
      activeCategory: null,
      categoryVoteCounts: {},
      phaseDeadlineMs: null,
      turnState: null,
      results: null,
      eventLog: [],
      players: [
        {
          id: 'host-c',
          playerTag: 'SPY-3333',
          displayName: 'Arjun',
          avatarId: 'av-sky',
          badgeId: 'bd-mic',
          rank: 'Gold',
          level: 2,
          seatIndex: 0,
          isHost: true,
          isReady: true,
          isSpeaking: false,
          isMuted: false,
          isConnected: true,
          hasVotedCategory: false,
          hasVotedPlayer: false,
          isBot: false,
        },
      ],
    });

    const active = await fbRooms.refreshActiveRooms();
    expect(active).toHaveLength(1);
    expect(active[0].roomCode).toBe('LIVE99');
    expect(active[0].hostName).toBe('Arjun');

    // Join remote room directly from Firestore and verify getRoomState / setPlayerReady work
    const joined = await fbRooms.joinRoomByCode('LIVE99', {
      id: 'joiner-1',
      playerTag: 'SPY-4444',
      displayName: 'Kavya',
      avatarId: 'av-mint',
      badgeId: 'bd-mic',
      rank: 'Silver',
      level: 1,
    });
    expect(joined.ok).toBe(true);
    expect(fbRooms.getRoomState('open-1')?.players).toHaveLength(2);
    const readyRoom = await fbRooms.setPlayerReady('open-1', 'joiner-1', true);
    expect(readyRoom.players.find((p) => p.id === 'joiner-1')?.isReady).toBe(true);
  });
});
