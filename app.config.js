const fs = require('fs');
const path = require('path');

/**
 * Dynamic Expo config layered over app.json.
 * Keeps Android's Firebase google-services.json setup 100% untouched.
 * On iOS EAS builds without GoogleService-Info.plist (e.g. free Simulator testing),
 * passes a placeholder/env iosUrlScheme so prebuild succeeds without requiring
 * paid Apple/Firebase iOS credentials yet (Bucket B replaces this with GoogleService-Info.plist).
 */
module.exports = ({ config }) => {
  const iosPlistPath = path.join(__dirname, 'GoogleService-Info.plist');
  const hasIosGooglePlist =
    fs.existsSync(iosPlistPath) || Boolean(process.env.GOOGLE_SERVICE_INFO_PLIST);
  const isIosBuild = process.env.EAS_BUILD_PLATFORM === 'ios';

  const iosConfig = {
    ...(config.ios || {}),
    ...(hasIosGooglePlist
      ? {
          googleServicesFile:
            process.env.GOOGLE_SERVICE_INFO_PLIST || './GoogleService-Info.plist',
        }
      : {}),
  };

  const plugins = (config.plugins || []).map((entry) => {
    const pluginName = Array.isArray(entry) ? entry[0] : entry;
    if (pluginName === '@react-native-google-signin/google-signin' && isIosBuild && !hasIosGooglePlist) {
      const iosUrlScheme =
        process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME ||
        'com.googleusercontent.apps.501693234114-ct6nqta4onbchrva331ki5ata23hpbbc';
      return ['@react-native-google-signin/google-signin', { iosUrlScheme }];
    }
    return entry;
  });

  return {
    ...config,
    ios: iosConfig,
    plugins,
  };
};
