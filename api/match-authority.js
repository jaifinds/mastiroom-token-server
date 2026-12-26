'use strict';

const crypto = require('crypto');

const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || 'ajjubhaifree4@gmail.com')
  .trim()
  .toLowerCase();
const ADMIN_UID = String(process.env.ADMIN_UID || '8pgbu7dmhJcAZV8EIskTK9Sgvin2').trim();

const STAKES = {
  classic: { entryFee: 5, winPayout: 10 },
  ranked: { entryFee: 10, winPayout: 20 },
};
const EARLY_EXIT_PENALTY = 10;

function cleanEnvValue(raw) {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function sendJson(res, status, body) {
  if (!res.headersSent) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
  }
  res.end(JSON.stringify(body));
}

function parseBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      return Promise.resolve(req.body);
    }
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
    try {
      return Promise.resolve(JSON.parse(raw));
    } catch {
      return Promise.reject(new Error('Invalid JSON payload.'));
    }
  }
  if (typeof req.on !== 'function') {
    return Promise.reject(new Error('Empty request body.'));
  }
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += String(chunk);
      if (raw.length > 16384) {
        reject(new Error('Body too large.'));
        if (typeof req.destroy === 'function') req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

function verifyFirebaseAuthIfConfigured(req) {
  const enforce = cleanEnvValue(process.env.VERIFY_FIREBASE_AUTH).toLowerCase() === 'true';
  if (!enforce) {
    return Promise.resolve({ ok: true, verified: false, uid: null, email: null });
  }
  const webApiKey = cleanEnvValue(process.env.FIREBASE_WEB_API_KEY);
  if (!webApiKey) {
    return Promise.resolve({
      ok: false,
      verified: false,
      error: 'Server auth verification is misconfigured (missing FIREBASE_WEB_API_KEY).',
    });
  }
  const authHeader = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const match = /^Bearer\s+(.+)$/i.exec(String(authHeader).trim());
  if (!match || !match[1]) {
    return Promise.resolve({ ok: false, verified: false, error: 'Missing Authorization Bearer token.' });
  }
  return fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: match[1].trim() }),
    },
  )
    .then(async (r) => {
      if (!r.ok) return { ok: false, verified: false, error: 'Invalid or expired Firebase ID token.' };
      const data = await r.json();
      const user = data && Array.isArray(data.users) ? data.users[0] : null;
      if (!user || !user.localId) return { ok: false, verified: false, error: 'User not found.' };
      return {
        ok: true,
        verified: true,
        uid: String(user.localId),
        email: typeof user.email === 'string' ? user.email.trim().toLowerCase() : null,
      };
    })
    .catch(() => ({ ok: false, verified: false, error: 'Failed to verify authentication.' }));
}

function isAuthorizedAdmin(identity) {
  if (!identity) return false;
  const email = typeof identity.email === 'string' ? identity.email.trim().toLowerCase() : '';
  const uid = typeof identity.uid === 'string' ? identity.uid.trim() : '';
  return (Boolean(email) && email === ADMIN_EMAIL) || (Boolean(uid) && uid === ADMIN_UID);
}

/**
 * Self-contained CommonJS Vercel Serverless Endpoint for authoritative MastiRoom
 * game math, Spy assignment commitments, vote tallies, and economy validation.
 * Zero ESM syntax, zero external npm dependencies.
 */
module.exports = async function handler(req, res) {
  try {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', cleanEnvValue(process.env.ALLOWED_ORIGIN) || '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }

    if (req.method === 'OPTIONS') {
      if (!res.headersSent) res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        service: 'mastiroom-match-authority',
        authVerificationEnabled:
          cleanEnvValue(process.env.VERIFY_FIREBASE_AUTH).toLowerCase() === 'true' &&
          Boolean(cleanEnvValue(process.env.FIREBASE_WEB_API_KEY)),
        actions: ['assign_round', 'tally_votes', 'validate_economy_action', 'admin_ping'],
      });
      return;
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Use POST.', code: 'METHOD_NOT_ALLOWED' });
      return;
    }

    const auth = await verifyFirebaseAuthIfConfigured(req);
    if (!auth.ok) {
      sendJson(res, 401, { error: auth.error || 'Unauthorized.', code: 'UNAUTHORIZED' });
      return;
    }

    let body;
    try {
      body = await parseBody(req);
    } catch (err) {
      sendJson(res, 400, { error: err.message || 'Invalid JSON.', code: 'INVALID_JSON' });
      return;
    }

    const action = String(body.action || '').trim();

    if (action === 'assign_round') {
      const playerIds = Array.isArray(body.playerIds)
        ? Array.from(new Set(body.playerIds.map((p) => String(p).trim()).filter(Boolean)))
        : [];
      if (playerIds.length < 3 || playerIds.length > 6) {
        sendJson(res, 400, {
          error: 'playerIds must contain 3 to 6 unique players.',
          code: 'INVALID_PLAYERS',
        });
        return;
      }
      const spyIdx = crypto.randomInt(0, playerIds.length);
      const firstSpeakerIdx = crypto.randomInt(0, playerIds.length);
      const secret = cleanEnvValue(process.env.MATCH_SIGNING_SECRET) || crypto.randomBytes(16).toString('hex');
      const commitment = crypto
        .createHmac('sha256', secret)
        .update(`${String(body.roomId || '')}:${String(body.roundNumber || 1)}:${playerIds[spyIdx]}`)
        .digest('hex');

      sendJson(res, 200, {
        ok: true,
        roundCommitment: commitment,
        firstSpeakerPlayerId: playerIds[firstSpeakerIdx],
        playerCount: playerIds.length,
        isWordlessSpy: Boolean(body.isWordlessSpy),
      });
      return;
    }

    if (action === 'tally_votes') {
      const playerIds = Array.isArray(body.playerIds)
        ? Array.from(new Set(body.playerIds.map((p) => String(p).trim()).filter(Boolean)))
        : [];
      const spyPlayerId = String(body.spyPlayerId || '').trim();
      const stake = body.stake === 'ranked' ? 'ranked' : 'classic';
      const rawVotes = body.votes && typeof body.votes === 'object' ? body.votes : {};

      if (playerIds.length < 3 || !playerIds.includes(spyPlayerId)) {
        sendJson(res, 400, { error: 'Invalid players or spyPlayerId.', code: 'INVALID_INPUT' });
        return;
      }

      const counts = {};
      for (let i = 0; i < playerIds.length; i += 1) {
        counts[playerIds[i]] = 0;
      }
      for (const [voterId, targetId] of Object.entries(rawVotes)) {
        if (voterId === targetId) continue;
        if (!playerIds.includes(voterId) || !playerIds.includes(String(targetId))) continue;
        counts[String(targetId)] = (counts[String(targetId)] || 0) + 1;
      }

      let maxVotes = 0;
      let leaders = [];
      for (const [pid, c] of Object.entries(counts)) {
        if (c > maxVotes) {
          maxVotes = c;
          leaders = [pid];
        } else if (c === maxVotes && c > 0) {
          leaders.push(pid);
        }
      }
      const isTie = leaders.length !== 1;
      const eliminatedPlayerId = isTie ? null : leaders[0];
      const spyCaught = !isTie && eliminatedPlayerId === spyPlayerId;
      const winPayout = STAKES[stake].winPayout;

      const payouts = {};
      for (const pid of playerIds) {
        const isSpy = pid === spyPlayerId;
        const won = spyCaught ? !isSpy : isSpy;
        payouts[pid] = won ? winPayout : 0;
      }

      sendJson(res, 200, {
        ok: true,
        counts,
        isTie,
        eliminatedPlayerId,
        spyCaught,
        stake,
        payouts,
      });
      return;
    }

    if (action === 'validate_economy_action') {
      const kind = String(body.kind || '');
      const currentBalance = Math.max(0, Math.floor(Number(body.currentBalance) || 0));
      if (kind === 'early_exit_penalty') {
        const deduction = Math.min(currentBalance, EARLY_EXIT_PENALTY);
        sendJson(res, 200, {
          ok: true,
          deduction,
          balanceAfter: Math.max(0, currentBalance - deduction),
        });
        return;
      }
      if (kind === 'entry_fee') {
        const tier = body.stake === 'ranked' ? 'ranked' : 'classic';
        const fee = STAKES[tier].entryFee;
        if (currentBalance < fee) {
          sendJson(res, 400, {
            ok: false,
            code: 'INSUFFICIENT_FUNDS',
            error: `Need ${fee} coins for ${tier}.`,
          });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          deduction: fee,
          balanceAfter: currentBalance - fee,
        });
        return;
      }
      sendJson(res, 400, { error: 'Unknown economy action.', code: 'INVALID_ACTION' });
      return;
    }

    if (action === 'admin_ping') {
      if (!auth.verified) {
        sendJson(res, 401, {
          error: 'Verified Firebase Auth token required for admin actions (enable VERIFY_FIREBASE_AUTH).',
          code: 'AUTH_REQUIRED',
        });
        return;
      }
      if (!isAuthorizedAdmin({ uid: auth.uid, email: auth.email })) {
        sendJson(res, 403, { error: 'Admin access required.', code: 'FORBIDDEN' });
        return;
      }
      sendJson(res, 200, { ok: true, admin: true, email: ADMIN_EMAIL });
      return;
    }

    sendJson(res, 400, { error: `Unknown action: ${action}`, code: 'INVALID_ACTION' });
  } catch {
    sendJson(res, 500, { error: 'Internal server error.', code: 'INTERNAL_ERROR' });
  }
};
