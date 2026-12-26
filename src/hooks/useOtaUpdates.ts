import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import Constants from 'expo-constants';
import { shouldRunOtaCheck } from '@/config/otaGuard';

export { shouldRunOtaCheck };

export interface OtaUpdateState {
  isEnabled: boolean;
  checking: boolean;
  downloading: boolean;
  downloadProgress: number | null;
  updateReady: boolean;
  dismissed: boolean;
  statusMessage: string | null;
  channel: string;
  runtimeVersion: string;
  appVersion: string;
  checkNow: () => Promise<void>;
  applyUpdate: () => Promise<void>;
  dismissReadyBanner: () => void;
}

const UPDATES_MODULE: typeof import('expo-updates') | null = (() => {
  if (process.env.NODE_ENV === 'test') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-updates') as typeof import('expo-updates');
  } catch {
    return null;
  }
})();

const useNativeUpdatesHook: () => { isDownloading: boolean; downloadProgress?: number } | null =
  UPDATES_MODULE?.useUpdates ?? (() => null);

export function useOtaUpdates(): OtaUpdateState {
  const isDev =
    typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : process.env.NODE_ENV !== 'production';
  const isEnabled = Boolean(UPDATES_MODULE && UPDATES_MODULE.isEnabled);

  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Real fractional progress (0..1) from expo-updates v29 when reported (never faked as MB)
  const nativeUpdateState = useNativeUpdatesHook();
  const downloadProgress =
    nativeUpdateState &&
    nativeUpdateState.isDownloading &&
    typeof nativeUpdateState.downloadProgress === 'number'
      ? nativeUpdateState.downloadProgress
      : null;

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const runtimeVersion =
    (UPDATES_MODULE &&
      typeof UPDATES_MODULE.runtimeVersion === 'string' &&
      UPDATES_MODULE.runtimeVersion) ||
    appVersion;
  const channel =
    (UPDATES_MODULE && typeof UPDATES_MODULE.channel === 'string' && UPDATES_MODULE.channel) ||
    (isDev ? 'development' : 'preview');

  const checkNow = useCallback(async () => {
    if (!UPDATES_MODULE || !shouldRunOtaCheck(isDev, Boolean(UPDATES_MODULE.isEnabled))) {
      setStatusMessage(isDev ? 'Skipped in dev mode' : 'OTA disabled in this build');
      return;
    }
    if (inFlightRef.current || updateReady) return;
    inFlightRef.current = true;
    setChecking(true);
    setStatusMessage('Checking for updates...');

    try {
      const check = await UPDATES_MODULE.checkForUpdateAsync();
      if (!mountedRef.current) return;
      if (!check.isAvailable) {
        setStatusMessage('Up to date');
        return;
      }

      // Silently download in the background so users can keep playing normally.
      setChecking(false);
      setDownloading(true);
      setStatusMessage('Downloading update...');

      const fetched = await UPDATES_MODULE.fetchUpdateAsync();
      if (!mountedRef.current) return;

      if (fetched.isNew) {
        setDismissed(false);
        setUpdateReady(true);
        setStatusMessage('Update ready — Install & restart now?');
      } else {
        setStatusMessage('Up to date');
      }
    } catch {
      if (mountedRef.current) {
        setStatusMessage('Unable to check updates right now');
      }
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setChecking(false);
        setDownloading(false);
      }
    }
  }, [isDev, updateReady]);

  const applyUpdate = useCallback(async () => {
    if (!UPDATES_MODULE || !shouldRunOtaCheck(isDev, Boolean(UPDATES_MODULE.isEnabled))) return;
    try {
      // Branded reload screen eliminates the jarring default white screen + blue spinner!
      await UPDATES_MODULE.reloadAsync({
        reloadScreenOptions: {
          backgroundColor: '#1141A5',
          fade: true,
          spinner: {
            enabled: true,
            color: '#FDE047',
            size: 'large',
          },
        },
      });
    } catch {
      if (mountedRef.current) {
        setStatusMessage('Restart app manually to apply update');
      }
    }
  }, [isDev]);

  const dismissReadyBanner = useCallback(() => {
    setDismissed(true);
  }, []);

  useEffect(() => {
    if (!UPDATES_MODULE || !shouldRunOtaCheck(isDev, Boolean(UPDATES_MODULE.isEnabled))) return;
    void checkNow();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkNow();
      }
    });
    return () => sub.remove();
  }, [checkNow, isDev]);

  return {
    isEnabled,
    checking,
    downloading,
    downloadProgress,
    updateReady,
    dismissed,
    statusMessage,
    channel,
    runtimeVersion,
    appVersion,
    checkNow,
    applyUpdate,
    dismissReadyBanner,
  };
}
