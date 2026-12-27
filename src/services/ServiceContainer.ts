import { ENV_CONFIG } from '@/config';
import { AdMobAdvertisingService, type AdMobClientDriver } from '@/services/ads';
import {
  FirebaseAuthenticationService,
  FirebaseCoinEconomyService,
  FirebaseFriendsService,
  FirebaseGameRoomService,
  FirebaseGuessDrawingService,
  FirebaseHangoutVoiceRoomService,
  FirebaseHideAndSeekService,
  FirebaseTrickstersCafeService,
  FirebaseWordSubmissionService,
  attachSafetyFirestore,
  type FirebaseClientBundle,
} from '@/services/firebase';
import type {
  AdvertisingService,
  AuthenticationService,
  CoinEconomyService,
  FriendsService,
  GameEngineService,
  GameRoomService,
  GuessDrawingService,
  HangoutVoiceRoomService,
  HideAndSeekService,
  VoiceRoomService,
  WordSubmissionService,
} from '@/services/interfaces';
import type { TrickstersCafeService } from '@/services/interfaces/TrickstersCafeService';
import { LiveKitVoiceRoomService, type LiveKitClientDriver } from '@/services/livekit';
import {
  MockAdvertisingService,
  MockAuthenticationService,
  MockCoinEconomyService,
  MockFriendsService,
  MockGameEngineService,
  MockGameRoomService,
  MockHangoutVoiceRoomService,
  MockVoiceRoomService,
  MockWordSubmissionService,
} from '@/services/mock';

export interface ProductionNativeDrivers {
  firebase?: FirebaseClientBundle;
  googleIdTokenProvider?: () => Promise<string>;
  livekit?: LiveKitClientDriver;
  admob?: AdMobClientDriver;
}

export interface ServiceContainer {
  auth: AuthenticationService;
  friends: FriendsService;
  room: GameRoomService;
  hangout: HangoutVoiceRoomService;
  engine: GameEngineService;
  voice: VoiceRoomService;
  economy: CoinEconomyService;
  ads: AdvertisingService;
  submissions: WordSubmissionService;
  tricksters: TrickstersCafeService | null;
  hideAndSeek: HideAndSeekService | null;
  guessDrawing: GuessDrawingService | null;
}

/**
 * Single Dependency Injection swap point for MastiRoom.
 *
 * - Development / Jest (`EXPO_PUBLIC_USE_MOCK_SERVICES=true`): uses offline Mock services.
 * - Production (`EXPO_PUBLIC_USE_MOCK_SERVICES=false`): wires real Firebase Auth/Firestore,
 *   real Firestore Friends & Economy & Hangout rooms, ZERO seeded rooms, ZERO bot auto-fill,
 *   strict LiveKit audio-only voice, and strict Google AdMob + UMP consent.
 */
export function createServiceContainer(
  drivers: ProductionNativeDrivers = {},
  useMock: boolean = ENV_CONFIG.useMockServices,
): ServiceContainer {
  const mockAuth = new MockAuthenticationService();
  // When useMock=false: seedRooms=false AND fillWithBots=false (zero fake rooms, zero fake players!)
  const mockRoom = new MockGameRoomService(useMock, useMock);
  const mockHangout = new MockHangoutVoiceRoomService(useMock);
  const mockVoice = new MockVoiceRoomService();
  const mockAds = new MockAdvertisingService();
  const mockSubmissions = new MockWordSubmissionService();

  const auth: AuthenticationService =
    !useMock && drivers.firebase
      ? new FirebaseAuthenticationService(
          drivers.firebase,
          mockAuth,
          drivers.googleIdTokenProvider,
          true,
        )
      : mockAuth;

  const room: GameRoomService =
    !useMock && drivers.firebase
      ? new FirebaseGameRoomService(drivers.firebase.firestore, mockRoom)
      : mockRoom;

  attachSafetyFirestore(!useMock && drivers.firebase ? drivers.firebase.firestore : null);

  const hangout: HangoutVoiceRoomService =
    !useMock && drivers.firebase
      ? new FirebaseHangoutVoiceRoomService(drivers.firebase.firestore)
      : mockHangout;

  const friends: FriendsService =
    !useMock && drivers.firebase
      ? new FirebaseFriendsService(drivers.firebase.firestore)
      : new MockFriendsService();

  const economy: CoinEconomyService =
    !useMock && drivers.firebase
      ? new FirebaseCoinEconomyService(drivers.firebase.firestore)
      : new MockCoinEconomyService();

  const submissions: WordSubmissionService =
    !useMock && drivers.firebase
      ? new FirebaseWordSubmissionService(drivers.firebase.firestore, mockSubmissions)
      : mockSubmissions;

  const voice: VoiceRoomService =
    !useMock
      ? new LiveKitVoiceRoomService({
          driver: drivers.livekit ?? null,
          fallback: mockVoice,
          getAuthToken: drivers.firebase
            ? () => drivers.firebase!.auth.getIdToken()
            : undefined,
          strictProduction: true,
        })
      : mockVoice;

  const ads: AdvertisingService =
    !useMock
      ? new AdMobAdvertisingService(drivers.admob ?? null, null, true)
      : mockAds;

  const engine = new MockGameEngineService(room);
  const tricksters: TrickstersCafeService | null =
    !useMock && drivers.firebase
      ? new FirebaseTrickstersCafeService(drivers.firebase.firestore)
      : null;
  const hideAndSeek: HideAndSeekService | null =
    !useMock && drivers.firebase
      ? new FirebaseHideAndSeekService(drivers.firebase.firestore)
      : null;
  const guessDrawing: GuessDrawingService | null =
    !useMock && drivers.firebase
      ? new FirebaseGuessDrawingService(drivers.firebase.firestore)
      : null;

  return {
    auth,
    friends,
    room,
    hangout,
    engine,
    voice,
    economy,
    ads,
    submissions,
    tricksters,
    hideAndSeek,
    guessDrawing,
  };
}

export const services: ServiceContainer = createServiceContainer();

/**
 * Called once from App.tsx on production startup (`EXPO_PUBLIC_USE_MOCK_SERVICES=false`).
 */
export function registerProductionDrivers(drivers: ProductionNativeDrivers): void {
  const next = createServiceContainer(drivers, false);
  services.auth = next.auth;
  services.friends = next.friends;
  services.room = next.room;
  services.hangout = next.hangout;
  services.engine = next.engine;
  services.voice = next.voice;
  services.economy = next.economy;
  services.ads = next.ads;
  services.submissions = next.submissions;
  services.tricksters = next.tricksters;
  services.hideAndSeek = next.hideAndSeek;
  services.guessDrawing = next.guessDrawing;
}
