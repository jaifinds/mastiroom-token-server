/**
 * Standalone LiveKit Audio-Only Token Endpoint (SERVER-ONLY).
 *
 * Ready for FREE deployment on Render, Railway, or Vercel Serverless Functions.
 * NEVER import this file into the React Native client or expose LIVEKIT_API_SECRET
 * in any EXPO_PUBLIC_* variable.
 *
 * Project: SpyVoice (p_67rps8dczbw) | Region: EU Frankfurt | Codec: Opus + Audio RED
 */
import crypto from 'node:crypto';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';

const REQUIRED_ENV = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'] as const;
const PROTO_TOKENS = new Set(['__proto__', 'constructor', 'prototype']);
const RATE_LIMIT_MAX_PER_MIN = 15;
const RATE_LIMIT_WINDOW_MS = 60_000;

const requestBuckets = new Map<string, number[]>();

function assertServerEnv(): { url: string; apiKey: string; apiSecret: string } {
  for (const key of REQUIRED_ENV) {
    const val = process.env[key];
    if (!val || val.trim().length === 0) {
      throw new Error(`Missing required server environment variable: ${key}`);
    }
  }
  return {
    url: process.env.LIVEKIT_URL!.trim(),
    apiKey: process.env.LIVEKIT_API_KEY!.trim(),
    apiSecret: process.env.LIVEKIT_API_SECRET!.trim(),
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
    .slice(0, 24);
  const identity = stripCtrl(req.participantIdentity)
    .trim()
    .replace(/[^a-zA-Z0-9_.:-]/g, '')
    .slice(0, 64);
  const name = stripCtrl(req.participantName).trim().slice(0, 32) || 'SpyPlayer';

  if (room.length < 4 || identity.length < 2) {
    throw new Error('Invalid roomName (min 4 chars) or participantIdentity (min 2 chars).');
  }
  if (PROTO_TOKENS.has(room.toLowerCase()) || PROTO_TOKENS.has(identity.toLowerCase())) {
    throw new Error('Disallowed identifier.');
  }
  return { room, identity, name };
}

/**
 * Mints an HS256 LiveKit AccessToken JWT using Node crypto (zero external deps).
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
  const signature = crypto.createHmac('sha256', apiSecret).update(signingInput).digest();
  return `${signingInput}.${base64Url(signature)}`;
}

/**
 * Universal Node / Render / Railway / Vercel HTTP request handler.
 */
export function handleRequest(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN ?? '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true, service: 'spyvoice-livekit-token' }));
    return;
  }

  if (req.method !== 'POST' || req.url !== '/api/livekit-token') {
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp = Array.isArray(forwarded)
    ? forwarded[0]
    : (forwarded?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown');

  if (!checkTokenRateLimit(`ip:${clientIp}`)) {
    res.writeHead(429);
    res.end(JSON.stringify({ error: 'Too many token requests. Try again shortly.' }));
    return;
  }

  let rawBody = '';
  req.on('data', (chunk) => {
    rawBody += String(chunk);
    if (rawBody.length > 4096) {
      req.destroy();
    }
  });

  req.on('end', () => {
    try {
      const parsed = JSON.parse(rawBody) as Partial<LiveKitTokenRequest>;
      const { url } = assertServerEnv();
      const token = mintLiveKitAudioToken({
        roomName: String(parsed.roomName ?? ''),
        participantIdentity: String(parsed.participantIdentity ?? ''),
        participantName: String(parsed.participantName ?? ''),
        canPublish: parsed.canPublish !== false,
      });
      res.writeHead(200);
      res.end(JSON.stringify({ token, serverUrl: url }));
    } catch (err) {
      res.writeHead(400);
      res.end(
        JSON.stringify({
          error: err instanceof Error ? err.message : 'Unable to mint LiveKit token.',
        }),
      );
    }
  });
}

if (typeof require !== 'undefined' && require.main === module) {
  const port = Number(process.env.PORT ?? 8787);
  const server = http.createServer(handleRequest);
  server.listen(port, () => {
    console.warn(`SpyVoice LiveKit token server listening on :${port}/api/livekit-token`);
  });
}
