import { ENV_CONFIG } from '@/config';
import { AdMobAdvertisingService, type AdMobClientDriver } from '@/services/ads';
import {
  FirebaseAuthenticationService,
  FirebaseGameRoomService,
  FirebaseHangoutVoiceRoomService,
  FirebaseWordSubmissionService,
  type FirebaseClientBundle,
} from '@/services/firebase';
import type {
  AdvertisingService,
  AuthenticationService,
  CoinEconomyService,
  FriendsService,
  GameEngineService,
  GameRoomService,
  HangoutVoiceRoomService,
  VoiceRoomService,
  WordSubmissionService,
} from '@/services/interfaces';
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
}

/**
 * Single Dependency Injection swap point for SpyVoice.
 *
 * - Default (Expo Go / Jest / EXPO_PUBLIC_USE_MOCK_SERVICES=true): uses offline Mock services.
 * - Production EAS build: pass native drivers via `registerProductionDrivers(...)` to activate
 *   Firebase Auth/Firestore, LiveKit audio-only voice, and AdMob + UMP consent with automatic
 *   graceful fallback if any SDK is unavailable.
 */
export function createServiceContainer(
  drivers: ProductionNativeDrivers = {},
  useMock: boolean = ENV_CONFIG.useMockServices,
): ServiceContainer {
  const mockAuth = new MockAuthenticationService();
  const mockRoom = new MockGameRoomService(useMock);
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
          !useMock,
        )
      : mockAuth;

  const room: GameRoomService =
    !useMock && drivers.firebase
      ? new FirebaseGameRoomService(drivers.firebase.firestore, mockRoom)
      : mockRoom;

  const hangout: HangoutVoiceRoomService =
    !useMock && drivers.firebase
      ? new FirebaseHangoutVoiceRoomService(drivers.firebase.firestore)
      : mockHangout;

  const submissions: WordSubmissionService =
    !useMock && drivers.firebase
      ? new FirebaseWordSubmissionService(drivers.firebase.firestore, mockSubmissions)
      : mockSubmissions;

  const voice: VoiceRoomService =
    !useMock && drivers.livekit
      ? new LiveKitVoiceRoomService({
          driver: drivers.livekit,
          fallback: mockVoice,
          getAuthToken: drivers.firebase
            ? () => drivers.firebase!.auth.getIdToken()
            : undefined,
          strictProduction: !useMock,
        })
      : mockVoice;

  const ads: AdvertisingService =
    !useMock && drivers.admob
      ? new AdMobAdvertisingService(drivers.admob, mockAds)
      : mockAds;

  const friends = new MockFriendsService();
  const engine = new MockGameEngineService(room);
  const economy = new MockCoinEconomyService();

  return { auth, friends, room, hangout, engine, voice, economy, ads, submissions };
}

export const services: ServiceContainer = createServiceContainer();

/**
 * Call once from an EAS dev/prod entrypoint after installing native SDKs to swap
 * active service implementations in place.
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
}
