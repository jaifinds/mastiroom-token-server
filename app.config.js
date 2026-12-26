const fs = require('fs');
const path = require('path');
const appJson = require('./app.json');

const DEFAULT_ADMOB_ANDROID_APP_ID = 'ca-app-pub-3756046847365600~3822282086';

module.exports = ({ config }) => {
  const baseExpo = appJson.expo ?? config ?? {};
  const androidAppId =
    (process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID || '').trim() || DEFAULT_ADMOB_ANDROID_APP_ID;
  const localGoogleServices = path.join(__dirname, 'google-services.json');
  const googleServicesFile =
    (process.env.GOOGLE_SERVICES_JSON || '').trim() ||
    (fs.existsSync(localGoogleServices) ? './google-services.json' : undefined);

  // Ensure the react-native-google-mobile-ads plugin always receives the exact Android App ID
  // so AndroidManifest.xml com.google.android.gms.ads.APPLICATION_ID is never missing or stale.
  const basePlugins = Array.isArray(baseExpo.plugins) ? baseExpo.plugins : [];
  let updatedAdMobPlugin = false;
  const plugins = basePlugins.map((entry) => {
    if (Array.isArray(entry) && entry[0] === 'react-native-google-mobile-ads') {
      updatedAdMobPlugin = true;
      return [
        'react-native-google-mobile-ads',
        {
          ...(entry[1] || {}),
          androidAppId,
        },
      ];
    }
    return entry;
  });

  if (!updatedAdMobPlugin) {
    plugins.push([
      'react-native-google-mobile-ads',
      {
        androidAppId,
        iosAppId: 'ca-app-pub-3940256099942544~1458002511',
      },
    ]);
  }

  return {
    ...baseExpo,
    plugins,
    android: {
      ...baseExpo.android,
      ...(googleServicesFile ? { googleServicesFile } : {}),
    },
    extra: {
      ...(baseExpo.extra || {}),
      admob: {
        androidAppId,
        bannerUnitId:
          (process.env.EXPO_PUBLIC_ADMOB_BANNER_UNIT_ID || '').trim() ||
          'ca-app-pub-3756046847365600/4512547223',
        rewardedUnitId:
          (process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID || '').trim() ||
          'ca-app-pub-3756046847365600/3926544661',
      },
    },
  };
};
