interface ScreenOrientationLike {
  lockAsync?: (lock: number) => Promise<void>;
  OrientationLock?: {
    PORTRAIT_UP: number;
    LANDSCAPE: number;
  };
}

function getScreenOrientation(): ScreenOrientationLike | null {
  if (process.env.NODE_ENV === 'test') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-screen-orientation') as ScreenOrientationLike;
  } catch {
    return null;
  }
}

export async function lockTrickstersLandscape(): Promise<boolean> {
  const mod = getScreenOrientation();
  if (!mod?.lockAsync || mod.OrientationLock?.LANDSCAPE === undefined) {
    return false;
  }
  try {
    await mod.lockAsync(mod.OrientationLock.LANDSCAPE);
    return true;
  } catch {
    return false;
  }
}

export async function restorePortraitOrientation(): Promise<boolean> {
  const mod = getScreenOrientation();
  if (!mod?.lockAsync || mod.OrientationLock?.PORTRAIT_UP === undefined) {
    return false;
  }
  try {
    await mod.lockAsync(mod.OrientationLock.PORTRAIT_UP);
    return true;
  } catch {
    return false;
  }
}
