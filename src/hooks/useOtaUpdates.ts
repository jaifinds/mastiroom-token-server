import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import Constants from 'expo-constants';
import { shouldRunOtaCheck } from '@/config/otaGuard';

export { shouldRunOtaCheck };

export interface OtaUpdateState {
  isEnabled: boolean;
  checking: boolean;
  updateReady: boolean;
  statusMessage: string | null;
  channel: string;
  runtimeVersion: string;
  appVersion: string;
  checkNow: () => Promise<void>;
  applyUpdate: () => Promise<void>;
}

function getUpdatesModule(): typeof import('expo-updates') | null {
  if (process.env.NODE_ENV === 'test') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-updates') as typeof import('expo-updates');
  } catch {
    return null;
  }
}

export function useOtaUpdates(): OtaUpdateState {
  const updates = getUpdatesModule();
  const isDev = typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : process.env.NODE_ENV !== 'production';
  const isEnabled = Boolean(updates && updates.isEnabled);

  const [checking, setChecking] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const runtimeVersion =
    (updates && typeof updates.runtimeVersion === 'string' && updates.runtimeVersion) ||
    appVersion;
  const channel =
    (updates && typeof updates.channel === 'string' && updates.channel) ||
    (isDev ? 'development' : 'preview');

  const checkNow = useCallback(async () => {
    if (!updates || !shouldRunOtaCheck(isDev, Boolean(updates.isEnabled))) {
      setStatusMessage(isDev ? 'Skipped in dev mode' : 'OTA disabled in this build');
      return;
    }
    setChecking(true);
    setStatusMessage('Checking for updates...');
    try {
      const check = await updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        setStatusMessage('Up to date');
        return;
      }
      setStatusMessage('Downloading update...');
      const fetched = await updates.fetchUpdateAsync();
      if (fetched.isNew) {
        setUpdateReady(true);
        setStatusMessage('New update downloaded — tap to restart');
      } else {
        setStatusMessage('Up to date');
      }
    } catch {
      setStatusMessage('Unable to check updates right now');
    } finally {
      setChecking(false);
    }
  }, [isDev, updates]);

  const applyUpdate = useCallback(async () => {
    if (!updates || !shouldRunOtaCheck(isDev, Boolean(updates.isEnabled))) return;
    try {
      await updates.reloadAsync();
    } catch {
      setStatusMessage('Restart app manually to apply update');
    }
  }, [isDev, updates]);

  useEffect(() => {
    if (!updates || !shouldRunOtaCheck(isDev, Boolean(updates.isEnabled))) return;
    void checkNow();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkNow();
      }
    });
    return () => sub.remove();
  }, [checkNow, isDev, updates]);

  return {
    isEnabled,
    checking,
    updateReady,
    statusMessage,
    channel,
    runtimeVersion,
    appVersion,
    checkNow,
    applyUpdate,
  };
}
