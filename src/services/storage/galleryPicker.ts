interface ImagePickerLike {
  requestMediaLibraryPermissionsAsync?: () => Promise<{ granted: boolean }>;
  launchImageLibraryAsync?: (opts: Record<string, unknown>) => Promise<{
    canceled: boolean;
    assets?: Array<{ uri?: string }>;
  }>;
  MediaTypeOptions?: { Images: unknown };
}

export interface GalleryPickResult {
  ok: boolean;
  uri?: string;
  message: string;
}

/**
 * OTA-safe wrapper around `expo-image-picker` with square crop & validation.
 * Falls back honestly with a clear message if the native module is not installed
 * in the current build binary (never returns fake placeholder image URIs).
 */
export async function pickCustomGalleryAvatar(): Promise<GalleryPickResult> {
  if (process.env.NODE_ENV === 'test') {
    return {
      ok: false,
      message: 'Gallery picker requires a physical Android/iOS device build.',
    };
  }
  let picker: ImagePickerLike | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    picker = require('expo-image-picker') as ImagePickerLike;
  } catch {
    picker = null;
  }
  if (!picker?.launchImageLibraryAsync || !picker.requestMediaLibraryPermissionsAsync) {
    return {
      ok: false,
      message:
        'Custom gallery photos require installing expo-image-picker in the next APK build. Pick any avatar preset below for now!',
    };
  }
  try {
    const perm = await picker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return {
        ok: false,
        message: 'Photo library permission denied. Allow access in Android Settings to upload a DP.',
      };
    }
    const res = await picker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.72,
      ...(picker.MediaTypeOptions ? { mediaTypes: picker.MediaTypeOptions.Images } : {}),
    });
    if (res.canceled || !res.assets?.[0]?.uri) {
      return { ok: false, message: 'Selection cancelled.' };
    }
    const uri = res.assets[0].uri.trim();
    if (!/^(file|content|https):\/\//i.test(uri)) {
      return { ok: false, message: 'Invalid image URI returned by gallery.' };
    }
    return { ok: true, uri, message: 'Photo selected!' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to open gallery right now.',
    };
  }
}
