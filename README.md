# SpyVoice — 6-Player Live Voice Social Deduction MVP

An Android-first React Native + TypeScript (Expo) MVP for **SpyVoice**, a playful blue-and-white 6-player "Who's the Spy" party game.

## Features Implemented (Offline Mock v1)
- **Home / Lobby Hub**: Avatar & rank bar, gold Coin balance with `+`, Ranking leaderboard, Daily Check-in (claimed/unclaimed state), Join by Room Code, Quick Play hero card, Ranked Room, Create Custom Room, Avatars & Badges shop, and a clearly labeled bottom test AdMob banner slot.
- **Live 6-Player Voice Room**: Vibrant sky-to-royal blue stage (3 players left, 3 right), copyable Room ID, timer badge, Rules modal, Honor Entry toast for Platinum+ players, pulsing speaking rings, pinned independent **Mic** and **Voice** toggles, graceful Android mic-permission banner, and compact scrolling event log (zero ads inside active gameplay).
- **Strict Finite-State Machine**: `LOBBY -> CATEGORY_VOTE -> WORD_REVEAL -> DISCUSSION -> PLAYER_VOTE -> RESULTS -> NEXT_ROUND` (invalid transitions are rejected).
- **7-Second Category Vote**: Live countdown bar, 5 categories (*Food*, *Life*, *Nature*, *Entertainment*, *Desi Culture*), live vote counts, and selection lock.
- **Blind Spy & Word Privacy**: Civilians receive one word and the Spy receives a closely related decoy (e.g., *Coffee* vs *Tea*) without telling the Spy they are the Spy. Public room state (`GameRoomService`) never carries secret words or `spyPlayerId`.
- **Results Phase & Post-Match Ad Hook**: Reveals the Spy, every player's word, vote breakdown, coin rewards, **Play Next Round**, **Return to Lobby**, and a natural post-match test interstitial hook.
- **Coin Economy & Rewarded Ads**: Idempotency-protected ledger preventing negative balances, duplicate check-ins, and unverified/replayed ad reward credits.

## Run Locally
```bash
# 1. Install dependencies
npm install

# 2. Configure optional environment overrides
cp .env.example .env

# 3. Run verification checks
npm run typecheck
npm run lint
npm test

# 4. Launch on Android emulator or device via Expo
npm run android
```

## Where to Plug In Production Services Later
All services are wired through a single dependency injection container: **[src/services/ServiceContainer.ts](src/services/ServiceContainer.ts)**.

1. **Firebase Auth & Room Sync**
   - Implement `AuthenticationService` (Firebase Auth) and `GameRoomService` (Firestore / Realtime Database).
   - Keep `EXPO_PUBLIC_FIREBASE_*` values in `.env` (never hardcode secrets).
2. **Authoritative Game Engine & Economy (Cloud Functions)**
   - Move `WORD_BANK`, word assignment, vote tallying, Spy identity, and coin ledger writes into server-side Cloud Functions.
   - Return only `PrivatePlayerState` per authenticated player UID.
3. **LiveKit Real-Time Voice**
   - Install `@livekit/react-native` with an Expo dev client (`npx expo prebuild`).
   - Implement `VoiceRoomService` fetching short-lived access tokens from `EXPO_PUBLIC_LIVEKIT_TOKEN_ENDPOINT`.
   - Keep `RECORD_AUDIO` declared in [app.json](app.json).
4. **Google AdMob**
   - Install `react-native-google-mobile-ads` and configure live unit IDs via `EXPO_PUBLIC_ADMOB_*` in `.env`.
   - Current defaults use official Google AdMob Android **test** unit IDs (see [src/constants/adUnits.ts](src/constants/adUnits.ts)).
   - Never trigger ads during active discussion or voting stages.
