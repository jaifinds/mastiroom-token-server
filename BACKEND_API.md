# MastiRoom Backend & Server-Authoritative API

All Vercel endpoints under `api/` are **pure CommonJS** (zero ESM syntax, zero external npm dependencies) so they never trigger `SyntaxError: Cannot use import statement outside a module`.

## Endpoints

1. **`GET /api/health`** (`api/health.js`)
   - Returns `{ ok, service: 'mastiroom-token-server', envConfigured, missingEnv, urlValid, keyFormatValid }`.
2. **`POST /api/livekit-token`** (`api/livekit-token.js`)
   - Validates `roomName` (4–32 chars), `identity` / `participantIdentity`, and `LIVEKIT_URL` (`wss://` or `ws://`).
   - Optionally verifies Firebase ID token (`Authorization: Bearer <token>`) when `VERIFY_FIREBASE_AUTH=true` and `FIREBASE_WEB_API_KEY` are configured in Vercel.
   - Returns `200` `{ token, url, serverUrl, roomName, identity }` or clean JSON `{ error, code }`.
3. **`POST /api/match-authority`** (`api/match-authority.js`)
   - `action: 'assign_round'` — server-authoritative CSPRNG (`crypto.randomInt`) first speaker & Spy HMAC commitment.
   - `action: 'tally_votes'` — validates voters/targets (blocks self-voting & duplicates), handles ties cleanly, returns exact `2×` win / `0` loss payouts (`classic: 5→10`, `ranked: 10→20`).
   - `action: 'validate_economy_action'` — validates entry fees (`5`/`10`) and early-exit penalty (`10`, floored at `0`).
   - `action: 'admin_ping'` — verifies `ajjubhaifree4@gmail.com` or `ADMIN_UID`.

## Required Vercel Environment Variables
- `LIVEKIT_URL` = `wss://spyvoice-fstrv9j1.livekit.cloud`
- `LIVEKIT_API_KEY` = active key from LiveKit Cloud project `p_67rps8dczbw`
- `LIVEKIT_API_SECRET` = matching secret from LiveKit Cloud project `p_67rps8dczbw`
- *(Recommended security hardening)*:
  - `VERIFY_FIREBASE_AUTH` = `true`
  - `FIREBASE_WEB_API_KEY` = Web API Key from Firebase project `hackathon-2026-dec`
  - `ADMIN_EMAIL` = `ajjubhaifree4@gmail.com`
  - `ADMIN_UID` = `8pgbu7dmhJcAZV8EIskTK9Sgvin2`
  - `MATCH_SIGNING_SECRET` = random 32+ char hex string
