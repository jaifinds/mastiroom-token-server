/**
 * Standalone LiveKit Audio-Only Token Endpoint (SERVER-ONLY).
 *
 * Ready for FREE deployment on Vercel Serverless Functions (`api/livekit-token.ts`, `api/health.ts`),
 * Render, or Railway.
 * NEVER import this file into the React Native client or expose LIVEKIT_API_SECRET
 * in any EXPO_PUBLIC_* variable.
 *
 * Project: MastiRoom / SpyVoice (p_67rps8dczbw) | Region: EU Frankfurt | Codec: Opus + Audio RED
 */
import { createHmac } from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';

const REQUIRED_ENV = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'] as const;
const PROTO_TOKENS = new Set(['__proto__', 'constructor', 'prototype']);
const RATE_LIMIT_MAX_PER_MIN = 15;
const RATE_LIMIT_WINDOW_MS = 60_000;

const requestBuckets = new Map<string, number[]>();

function cleanEnvValue(raw: string | undefined): string {
  if (!raw) return '';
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

export function getMissingServerEnv(): string[] {
  const missing: string[] = [];
  for (const key of REQUIRED_ENV) {
    const val = cleanEnvValue(process.env[key]);
    if (val.length === 0) {
      missing.push(key);
    }
  }
  return missing;
}

function assertServerEnv(): { url: string; apiKey: string; apiSecret: string } {
  const missing = getMissingServerEnv();
  if (missing.length > 0) {
    throw new Error(`Missing required server environment variable(s): ${missing.join(', ')}`);
  }
  const url = cleanEnvValue(process.env.LIVEKIT_URL);
  if (!/^wss?:\/\/.+/i.test(url)) {
    throw new Error('LIVEKIT_URL must be a valid wss:// or ws:// URL.');
  }
  return {
    url,
    apiKey: cleanEnvValue(process.env.LIVEKIT_API_KEY),
    apiSecret: cleanEnvValue(process.env.LIVEKIT_API_SECRET),
  };
}

function stripCtrl(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      out += raw[i];
    }
  }
  return out;
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function checkTokenRateLimit(key: string, nowMs: number = Date.now()): boolean {
  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const active = (requestBuckets.get(key) ?? []).filter((ts) => ts > cutoff);
  if (active.length >= RATE_LIMIT_MAX_PER_MIN) {
    requestBuckets.set(key, active);
    return false;
  }
  active.push(nowMs);
  requestBuckets.set(key, active);
  return true;
}

export function resetTokenRateLimits(): void {
  requestBuckets.clear();
}

export interface LiveKitTokenRequest {
  roomName: string;
  participantIdentity: string;
  participantName: string;
  identity?: string;
  name?: string;
  canPublish?: boolean;
  ttlSeconds?: number;
}

export function sanitizeTokenInput(req: LiveKitTokenRequest): {
  room: string;
  identity: string;
  name: string;
} {
  const room = stripCtrl(req.roomName)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  const identity = stripCtrl(req.participantIdentity)
    .trim()
    .replace(/[^a-zA-Z0-9_.:-]/g, '')
    .slice(0, 64);
  const name = stripCtrl(req.participantName).trim().slice(0, 32) || 'Player';

  if (room.length < 4 || identity.length < 2) {
    throw new Error('Invalid roomName (min 4 chars) or participantIdentity (min 2 chars).');
  }
  if (PROTO_TOKENS.has(room.toLowerCase()) || PROTO_TOKENS.has(identity.toLowerCase())) {
    throw new Error('Disallowed identifier.');
  }
  return { room, identity, name };
}

/**
 * Mints an HS256 LiveKit AccessToken JWT using Node crypto (zero external deps,
 * zero ESM/CJS mismatch crashes on Vercel Serverless / Node).
 * Strictly audio-only microphone publishing (`canPublishSources: ['microphone']`).
 */
export function mintLiveKitAudioToken(req: LiveKitTokenRequest): string {
  const { apiKey, apiSecret } = assertServerEnv();
  const { room, identity, name } = sanitizeTokenInput(req);

  const nowSec = Math.floor(Date.now() / 1000);
  const ttl = Math.min(3600, Math.max(60, req.ttlSeconds ?? 1800));

  const header = { alg: 'HS256', typ: 'JWT' };
  const payload = {
    iss: apiKey,
    sub: identity,
    name,
    nbf: nowSec - 5,
    iat: nowSec,
    exp: nowSec + ttl,
    video: {
      roomJoin: true,
      room,
      canPublish: req.canPublish ?? true,
      canPublishData: true,
      canSubscribe: true,
      canPublishSources: ['microphone'],
    },
  };

  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const signature = createHmac('sha256', apiSecret).update(signingInput).digest();
  return `${signingInput}.${base64Url(signature)}`;
}

function sendJson(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  if (!res.headersSent) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
  }
  res.end(JSON.stringify(body));
}

function parseJsonStringSafe(raw: string): Promise<Partial<LiveKitTokenRequest>> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return Promise.reject(new Error('Empty JSON request body.'));
  }
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return Promise.reject(new Error('JSON request body must be an object.'));
    }
    return Promise.resolve(parsed as Partial<LiveKitTokenRequest>);
  } catch {
    return Promise.reject(new Error('Invalid JSON payload.'));
  }
}

function readJsonBody(
  req: IncomingMessage & { body?: unknown },
): Promise<Partial<LiveKitTokenRequest>> {
  // Vercel Serverless Functions may pre-parse req.body as object, string, or Buffer.
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      return parseJsonStringSafe(req.body.toString('utf8'));
    }
    if (typeof req.body === 'string') {
      return parseJsonStringSafe(req.body);
    }
    if (typeof req.body === 'object' && !Array.isArray(req.body)) {
      return Promise.resolve(req.body as Partial<LiveKitTokenRequest>);
    }
    return Promise.reject(new Error('JSON request body must be an object.'));
  }

  if (typeof req.on !== 'function') {
    return Promise.reject(new Error('Empty JSON request body.'));
  }

  return new Promise((resolve, reject) => {
    let rawBody = '';
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      rawBody += String(chunk);
      if (rawBody.length > 8192) {
        settled = true;
        reject(new Error('Request body too large.'));
        if (typeof req.destroy === 'function') {
          req.destroy();
        }
      }
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      void parseJsonStringSafe(rawBody).then(resolve, reject);
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

function normalizePathname(rawUrl: string | undefined): string {
  try {
    const parsed = new URL(rawUrl ?? '/', 'http://localhost');
    const trimmed = parsed.pathname.replace(/\/+$/, '');
    return trimmed || '/';
  } catch {
    return '/';
  }
}

/**
 * Universal Node / Render / Railway / Vercel HTTP request handler.
 * Handles:
 * - OPTIONS * (CORS preflight) -> 204
 * - GET / | /health | /api/health | /api/livekit-token -> 200 health JSON
 * - POST /api/livekit-token | / -> 200 { token, url, serverUrl, roomName, identity }
 */
export async function handleRequest(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
): Promise<void> {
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

    const pathname = normalizePathname(req.url);
    const isHealthRoute =
      pathname === '/' ||
      pathname === '/health' ||
      pathname === '/api/health' ||
      pathname === '/api/livekit-token';

    if (req.method === 'GET' && isHealthRoute) {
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

    const isTokenRoute = pathname === '/api/livekit-token' || pathname === '/';
    if (!isTokenRoute) {
      sendJson(res, 404, { error: `Route not found: ${pathname}`, code: 'NOT_FOUND' });
      return;
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, {
        error: `Method ${req.method ?? 'UNKNOWN'} not allowed. Use POST.`,
        code: 'METHOD_NOT_ALLOWED',
      });
      return;
    }

    const missingEnv = getMissingServerEnv();
    if (missingEnv.length > 0) {
      sendJson(res, 503, {
        error: `Token server is missing environment variable(s): ${missingEnv.join(', ')}`,
        code: 'MISSING_ENV',
      });
      return;
    }

    let env: { url: string; apiKey: string; apiSecret: string };
    try {
      env = assertServerEnv();
    } catch (err) {
      sendJson(res, 503, {
        error: err instanceof Error ? err.message : 'LiveKit server configuration is invalid.',
        code: 'INVALID_ENV',
      });
      return;
    }

    const forwarded = req.headers?.['x-forwarded-for'];
    const clientIp = Array.isArray(forwarded)
      ? forwarded[0]
      : (forwarded?.split(',')[0]?.trim() || req.socket?.remoteAddress || 'unknown');

    if (!checkTokenRateLimit(`ip:${clientIp}`)) {
      sendJson(res, 429, {
        error: 'Too many token requests. Try again shortly.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    let parsed: Partial<LiveKitTokenRequest>;
    try {
      parsed = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : 'Unable to parse JSON request body.',
        code: 'INVALID_JSON',
      });
      return;
    }

    try {
      const rawRoom = String(parsed.roomName ?? '');
      const rawIdentity = String(parsed.participantIdentity ?? parsed.identity ?? '');
      const rawName = String(parsed.participantName ?? parsed.name ?? rawIdentity);
      const { room, identity, name } = sanitizeTokenInput({
        roomName: rawRoom,
        participantIdentity: rawIdentity,
        participantName: rawName,
      });
      const token = mintLiveKitAudioToken({
        roomName: room,
        participantIdentity: identity,
        participantName: name,
        canPublish: parsed.canPublish !== false,
      });
      sendJson(res, 200, {
        token,
        url: env.url,
        serverUrl: env.url,
        roomName: room,
        identity,
      });
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : 'Unable to mint LiveKit token.',
        code: 'INVALID_INPUT',
      });
    }
  } catch {
    // Final safety barrier: never crash unhandled or leak secrets/stack traces
    sendJson(res, 500, { error: 'Internal token server error.', code: 'INTERNAL_ERROR' });
  }
}

export default handleRequest;

// Only start standalone HTTP server when invoked directly via Node CLI (never on Vercel)
if (
  typeof require !== 'undefined' &&
  typeof module !== 'undefined' &&
  require.main === module
) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const http = require('http') as typeof import('http');
  const port = Number(process.env.PORT ?? 8787);
  const server = http.createServer(handleRequest);
  server.listen(port, () => {
    console.warn(`MastiRoom LiveKit token server listening on :${port}/api/livekit-token`);
  });
}
