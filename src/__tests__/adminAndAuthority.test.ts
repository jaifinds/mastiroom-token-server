import type { IncomingMessage, ServerResponse } from 'http';
import { isAdminUser, resolveEnvConfig } from '@/config';
import {
  FirebaseWordSubmissionService,
  fetchModerationReports,
  type FirebaseClientBundle,
} from '@/services/firebase';
import { MockGameEngineService, MockGameRoomService, MockWordSubmissionService } from '@/services/mock';

type HandlerFn = (
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) => void | Promise<void>;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const matchAuthorityHandler = require('../../api/match-authority.js') as HandlerFn;

function invokeMatchApi(
  method: string,
  body?: unknown,
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve) => {
    let status = 200;
    const req = {
      method,
      url: '/api/match-authority',
      headers: {},
      body,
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
    void matchAuthorityHandler(req, res);
  });
}

describe('Admin Identity Gate (ajjubhaifree4@gmail.com)', () => {
  it('normalizes email and grants admin strictly to ajjubhaifree4@gmail.com or ADMIN_UID (never guests/users)', () => {
    const cfg = resolveEnvConfig(false);
    expect(cfg.adminEmail).toBe('ajjubhaifree4@gmail.com');

    expect(isAdminUser({ id: 'random-uid', email: '  AjjuBhaiFree4@GMAIL.com  ', isGuest: false }, cfg)).toBe(true);
    expect(isAdminUser({ id: '8pgbu7dmhJcAZV8EIskTK9Sgvin2', email: null, isGuest: false }, cfg)).toBe(true);
    expect(isAdminUser({ id: 'random-uid', email: 'ajjubhaifree4@gmail.com', isGuest: true }, cfg)).toBe(false);
    expect(isAdminUser({ id: 'other-uid', email: 'player@gmail.com', isGuest: false }, cfg)).toBe(false);
    expect(isAdminUser(null, cfg)).toBe(false);
  });

  it('denies moderation report reads to non-admin users', async () => {
    expect(await fetchModerationReports(false)).toEqual([]);
  });
});

describe('Server-Authoritative Match Authority Endpoint (api/match-authority.js)', () => {
  it('handles assign_round, tally_votes (2x win / 0 loss / tie), economy validation, and admin_ping', async () => {
    const health = await invokeMatchApi('GET');
    expect(health.status).toBe(200);
    expect(health.json.service).toBe('mastiroom-match-authority');

    const tooFew = await invokeMatchApi('POST', {
      action: 'assign_round',
      playerIds: ['p1', 'p2'],
    });
    expect(tooFew.status).toBe(400);

    const assigned = await invokeMatchApi('POST', {
      action: 'assign_round',
      roomId: 'R1',
      roundNumber: 1,
      playerIds: ['p1', 'p2', 'p3', 'p4'],
      isWordlessSpy: true,
    });
    expect(assigned.status).toBe(200);
    expect(typeof assigned.json.roundCommitment).toBe('string');
    expect(['p1', 'p2', 'p3', 'p4']).toContain(assigned.json.firstSpeakerPlayerId);

    // Classic 5c -> 10c win, 0c loss (self-vote ignored)
    const caught = await invokeMatchApi('POST', {
      action: 'tally_votes',
      playerIds: ['p1', 'p2', 'p3'],
      spyPlayerId: 'p2',
      stake: 'classic',
      votes: { p1: 'p2', p3: 'p2', p2: 'p2' },
    });
    expect(caught.status).toBe(200);
    expect(caught.json.spyCaught).toBe(true);
    expect(caught.json.payouts).toEqual({ p1: 10, p2: 0, p3: 10 });

    // Tie -> Spy wins 20c (ranked), Civilians get 0c
    const tie = await invokeMatchApi('POST', {
      action: 'tally_votes',
      playerIds: ['p1', 'p2', 'p3', 'p4'],
      spyPlayerId: 'p4',
      stake: 'ranked',
      votes: { p1: 'p2', p2: 'p1', p3: 'p4', p4: 'p3' },
    });
    expect(tie.json.isTie).toBe(true);
    expect(tie.json.spyCaught).toBe(false);
    expect(tie.json.payouts).toEqual({ p1: 0, p2: 0, p3: 0, p4: 20 });

    // Economy checks: penalty floored at 0 & entry fee insufficient funds
    const pen = await invokeMatchApi('POST', {
      action: 'validate_economy_action',
      kind: 'early_exit_penalty',
      currentBalance: 4,
    });
    expect(pen.json.deduction).toBe(4);
    expect(pen.json.balanceAfter).toBe(0);

    const lowEntry = await invokeMatchApi('POST', {
      action: 'validate_economy_action',
      kind: 'entry_fee',
      stake: 'ranked',
      currentBalance: 5,
    });
    expect(lowEntry.status).toBe(400);
    expect(lowEntry.json.code).toBe('INSUFFICIENT_FUNDS');

    // Admin ping strictly enforces ajjubhaifree4@gmail.com / ADMIN_UID
    const deniedAdmin = await invokeMatchApi('POST', {
      action: 'admin_ping',
      uid: 'u-normal',
      email: 'regular@gmail.com',
    });
    expect(deniedAdmin.status).toBe(403);

    const okAdmin = await invokeMatchApi('POST', {
      action: 'admin_ping',
      uid: 'any-uid',
      email: 'ajjubhaifree4@gmail.com',
    });
    expect(okAdmin.status).toBe(200);
    expect(okAdmin.json.admin).toBe(true);
  });
});

describe('Approved live_words Hydration & Engine Injection', () => {
  it('hydrates remote live_words from Firestore and injects them into MockGameEngineService', async () => {
    const store = new Map<string, Record<string, unknown>>([
      [
        'live_words/live-sub-1',
        { categoryId: 'food', civilianWord: 'Samosa', spyWord: 'Kachori' },
      ],
    ]);
    const firestore: FirebaseClientBundle['firestore'] = {
      getDoc: async () => null,
      setDoc: async (p, d) => {
        store.set(p, d);
      },
      deleteDoc: async (p) => {
        store.delete(p);
      },
      queryCollection: async <T extends Record<string, unknown>>(col: string) => {
        const prefix = `${col}/`;
        return Array.from(store.entries())
          .filter(([k]) => k.startsWith(prefix))
          .map(([k, v]) => ({ id: k.slice(prefix.length), data: v as T }));
      },
      onDocSnapshot: () => () => undefined,
    };

    const wordSvc = new FirebaseWordSubmissionService(
      firestore,
      new MockWordSubmissionService('8pgbu7dmhJcAZV8EIskTK9Sgvin2'),
      '8pgbu7dmhJcAZV8EIskTK9Sgvin2',
    );
    const liveWords = await wordSvc.hydrateLiveWords();
    expect(liveWords).toHaveLength(1);
    expect(liveWords[0].civilianWord).toBe('Samosa');

    const roomSvc = new MockGameRoomService();
    let callCount = 0;
    // First 3 bot picks -> 0 ('food'); wordPair pick -> 0.99 (last item = appended Samosa/Kachori)
    const controlledRng = () => {
      callCount += 1;
      return callCount <= 3 ? 0 : 0.99;
    };
    const engine = new MockGameEngineService(roomSvc, controlledRng);
    engine.setExtraWordPairs(liveWords);
    const room = await roomSvc.createRoom({
      mode: 'quick',
      isPrivate: false,
      entryFee: 5,
      targetPlayerCount: 4,
      host: {
        id: 'u1',
        displayName: 'Host',
        avatarId: 'av-sky',
        badgeId: 'bd-mic',
        rank: 'Bronze',
      },
    });
    await roomSvc.setPlayerReady(room.roomId, 'u1', true);
    await engine.startCategoryVote(room.roomId);
    const afterVote = await engine.castCategoryVote(room.roomId, 'u1', 'food');
    expect(afterVote.activeCategory).toBe('food');
    const priv = engine.getPrivateState(room.roomId, 'u1');
    expect(['Samosa', 'Kachori']).toContain(priv?.assignedWord);
  });
});
