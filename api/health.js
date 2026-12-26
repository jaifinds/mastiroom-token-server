'use strict';

const REQUIRED_ENV = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'];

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

/**
 * Self-contained CommonJS Vercel Serverless health endpoint (`/`, `/health`, `/api/health`).
 * Zero ESM syntax, zero external dependencies.
 */
module.exports = function handler(req, res) {
  try {
    if (!res.headersSent) {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', cleanEnvValue(process.env.ALLOWED_ORIGIN) || '*');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    }

    if (req.method === 'OPTIONS') {
      if (!res.headersSent) {
        res.writeHead(204);
      }
      res.end();
      return;
    }

    if (req.method !== 'GET') {
      if (!res.headersSent) {
        res.writeHead(405, { 'Content-Type': 'application/json' });
      }
      res.end(
        JSON.stringify({
          error: `Method ${req.method || 'UNKNOWN'} not allowed. Use GET.`,
          code: 'METHOD_NOT_ALLOWED',
        }),
      );
      return;
    }

    const missingEnv = REQUIRED_ENV.filter((k) => cleanEnvValue(process.env[k]).length === 0);
    const rawUrl = cleanEnvValue(process.env.LIVEKIT_URL);
    const rawKey = cleanEnvValue(process.env.LIVEKIT_API_KEY);
    const urlValid = rawUrl.length === 0 || /^wss?:\/\/.+/i.test(rawUrl);
    const keyFormatValid = rawKey.length === 0 || /^API[a-zA-Z0-9]{8,}$/.test(rawKey);

    if (!res.headersSent) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
    }
    res.end(
      JSON.stringify({
        ok: true,
        service: 'mastiroom-token-server',
        endpoint: '/api/livekit-token',
        envConfigured: missingEnv.length === 0 && urlValid && keyFormatValid,
        missingEnv,
        urlValid,
        keyFormatValid,
      }),
    );
  } catch {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
    }
    res.end(
      JSON.stringify({
        error: 'Health check failed.',
        code: 'INTERNAL_ERROR',
      }),
    );
  }
};
