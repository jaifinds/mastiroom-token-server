'use strict';

const crypto = require('crypto');

const REQUIRED_ENV = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'];
const PROTO_TOKENS = new Set(['__proto__', 'constructor', 'prototype']);
const RATE_LIMIT_MAX_PER_MIN = 15;
const RATE_LIMIT_WINDOW_MS = 60000;

const requestBuckets = new Map();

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

function getMissingServerEnv() {
  const missing = [];
  for (let i = 0; i < REQUIRED_ENV.length; i += 1) {
    const key = REQUIRED_ENV[i];
    if (cleanEnvValue(process.env[key]).length === 0) {
      missing.push(key);
    }
  }
  return missing;
}

function assertServerEnv() {
  const missing = getMissingServerEnv();
  if (missing.length > 0) {
    const err = new Error(
      `Token server is missing environment variable(s): ${missing.join(', ')}`,
    );
    err.code = 'MISSING_ENV';
    throw err;
  }
  const url = cleanEnvValue(process.env.LIVEKIT_URL);
  if (!/^wss?:\/\/.+/i.test(url)) {
    const err = new Error('LIVEKIT_URL must be a valid wss:// or ws:// URL.');
    err.code = 'INVALID_ENV';
    throw err;
  }
  return {
    url,
    apiKey: cleanEnvValue(process.env.LIVEKIT_API_KEY),
    apiSecret: cleanEnvValue(process.env.LIVEKIT_API_SECRET),
  };
}

function stripCtrl(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      out += raw[i];
    }
  }
  return out;
}

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function checkRateLimit(key, nowMs) {
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  const active = (requestBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (active.length >= RATE_LIMIT_MAX_PER_MIN) {
    requestBuckets.set(key, active);
    return false;
  }
  active.push(now);
  requestBuckets.set(key, active);
  return true;
}

function sendJson(res, status, body) {
  if (!res.headersSent) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
  }
  res.end(JSON.stringify(body));
}

function parseJsonStringSafe(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    const err = new Error('Empty JSON request body.');
    err.code = 'INVALID_JSON';
    return Promise.reject(err);
  }
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const err = new Error('JSON request body must be an object.');
      err.code = 'INVALID_JSON';
      return Promise.reject(err);
    }
    return Promise.resolve(parsed);
  } catch {
    const err = new Error('Invalid JSON payload.');
    err.code = 'INVALID_JSON';
    return Promise.reject(err);
  }
}

function readJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      return parseJsonStringSafe(req.body.toString('utf8'));
    }
    if (typeof req.body === 'string') {
      return parseJsonStringSafe(req.body);
    }
    if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      return Promise.resolve(req.body);
    }
    const err = new Error('JSON request body must be an object.');
    err.code = 'INVALID_JSON';
    return Promise.reject(err);
  }

  if (typeof req.on !== 'function') {
    const err = new Error('Empty JSON request body.');
    err.code = 'INVALID_JSON';
    return Promise.reject(err);
  }

  return new Promise((resolve, reject) => {
    let rawBody = '';
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      rawBody += String(chunk);
      if (rawBody.length > 8192) {
        settled = true;
        const err = new Error('Request body too large.');
        err.code = 'BODY_TOO_LARGE';
        reject(err);
        if (typeof req.destroy === 'function') {
          req.destroy();
        }
      }
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      parseJsonStringSafe(rawBody).then(resolve, reject);
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function mintToken(params) {
  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = Math.min(3600, Math.max(60, params.ttlSeconds || 1800));

  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: params.apiKey,
    sub: params.identity,
    name: params.name,
    nbf: nowSec - 5,
    iat: nowSec,
    exp: nowSec + ttl,
    video: {
      roomJoin: true,
      room: params.room,
      canPublish: params.canPublish,
      canPublishData: true,
      canSubscribe: true,
      canPublishSources: ['microphone'],
    },
  };

  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const signature = crypto.createHmac('sha256', params.apiSecret).update(signingInput).digest();
  return `${signingInput}.${base64Url(signature)}`;
}

function verifyFirebaseIdTokenIfEnabled(req) {
  const enforce = cleanEnvValue(process.env.VERIFY_FIREBASE_AUTH).toLowerCase() === 'true';
  if (!enforce) {
    return Promise.resolve({ ok: true });
  }
  const webApiKey = cleanEnvValue(process.env.FIREBASE_WEB_API_KEY);
  if (!webApiKey) {
    return Promise.resolve({
      ok: false,
      error: 'Server auth verification is misconfigured (missing FIREBASE_WEB_API_KEY).',
    });
  }
  const authHeader = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
  const match = /^Bearer\s+(.+)$/i.exec(String(authHeader).trim());
  if (!match || !match[1]) {
    return Promise.resolve({ ok: false, error: 'Missing Authorization Bearer Firebase ID token.' });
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
      if (!r.ok) return { ok: false, error: 'Invalid or expired Firebase ID token.' };
      const data = await r.json();
      const uid = data && Array.isArray(data.users) && data.users[0] ? data.users[0].localId : null;
      return uid ? { ok: true, uid } : { ok: false, error: 'Firebase user not found.' };
    })
    .catch(() => ({ ok: false, error: 'Unable to verify Firebase authentication.' }));
}

/**
 * Self-contained CommonJS Vercel Serverless handler for `/api/livekit-token`.
 * Zero ESM syntax, zero external dependencies.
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
      if (!res.headersSent) {
        res.writeHead(204);
      }
      res.end();
      return;
    }

    if (req.method === 'GET') {
      const missingEnv = getMissingServerEnv();
      const rawUrl = cleanEnvValue(process.env.LIVEKIT_URL);
      const urlValid = rawUrl.length === 0 || /^wss?:\/\/.+/i.test(rawUrl);
      sendJson(res, 200, {
        ok: true,
        service: 'mastiroom-token-server',
        endpoint: '/api/livekit-token',
        envConfigured: missingEnv.length === 0 && urlValid,
        missingEnv,
        urlValid,
      });
      return;
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, {
        error: `Method ${req.method || 'UNKNOWN'} not allowed. Use POST.`,
        code: 'METHOD_NOT_ALLOWED',
      });
      return;
    }

    let env;
    try {
      env = assertServerEnv();
    } catch (err) {
      sendJson(res, 503, {
        error: err && err.message ? err.message : 'LiveKit server configuration is invalid.',
        code: (err && err.code) || 'INVALID_ENV',
      });
      return;
    }

    const forwarded = req.headers && req.headers['x-forwarded-for'];
    const clientIp = Array.isArray(forwarded)
      ? forwarded[0]
      : (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) ||
        (req.socket && req.socket.remoteAddress) ||
        'unknown';

    if (!checkRateLimit(`ip:${clientIp}`)) {
      sendJson(res, 429, {
        error: 'Too many token requests. Try again shortly.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const authCheck = await verifyFirebaseIdTokenIfEnabled(req);
    if (!authCheck.ok) {
      sendJson(res, 401, {
        error: authCheck.error || 'Unauthorized request.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    let parsed;
    try {
      parsed = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, {
        error: err && err.message ? err.message : 'Unable to parse JSON request body.',
        code: (err && err.code) || 'INVALID_JSON',
      });
      return;
    }

    const room = stripCtrl(String(parsed.roomName || ''))
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);
    const identity = stripCtrl(String(parsed.participantIdentity || parsed.identity || ''))
      .trim()
      .replace(/[^a-zA-Z0-9_.:-]/g, '')
      .slice(0, 64);
    const name =
      stripCtrl(String(parsed.participantName || parsed.name || identity))
        .trim()
        .slice(0, 32) || 'Player';

    if (room.length < 4 || identity.length < 2) {
      sendJson(res, 400, {
        error: 'Invalid roomName (min 4 chars) or participantIdentity (min 2 chars).',
        code: 'INVALID_INPUT',
      });
      return;
    }
    if (PROTO_TOKENS.has(room.toLowerCase()) || PROTO_TOKENS.has(identity.toLowerCase())) {
      sendJson(res, 400, {
        error: 'Disallowed identifier.',
        code: 'INVALID_INPUT',
      });
      return;
    }

    const token = mintToken({
      apiKey: env.apiKey,
      apiSecret: env.apiSecret,
      room,
      identity,
      name,
      canPublish: parsed.canPublish !== false,
    });

    sendJson(res, 200, {
      token,
      url: env.url,
      serverUrl: env.url,
      roomName: room,
      identity,
    });
  } catch {
    sendJson(res, 500, {
      error: 'Internal token server error.',
      code: 'INTERNAL_ERROR',
    });
  }
};
