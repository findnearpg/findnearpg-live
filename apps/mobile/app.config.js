// Autolinked expo-notifications, Firebase Messaging and ShortcutBadger add
// these through library manifests even when notification setup is disabled.
const notificationPermissions = [
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'com.google.android.c2dm.permission.RECEIVE',
  'com.sec.android.provider.badge.permission.READ',
  'com.sec.android.provider.badge.permission.WRITE',
  'com.htc.launcher.permission.READ_SETTINGS',
  'com.htc.launcher.permission.UPDATE_SHORTCUT',
  'com.sonyericsson.home.permission.BROADCAST_BADGE',
  'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
  'com.anddoes.launcher.permission.UPDATE_COUNT',
  'com.majeur.launcher.permission.UPDATE_BADGE',
  'com.huawei.android.launcher.permission.CHANGE_BADGE',
  'com.huawei.android.launcher.permission.READ_SETTINGS',
  'com.huawei.android.launcher.permission.WRITE_SETTINGS',
  'android.permission.READ_APP_BADGE',
  'com.oppo.launcher.permission.READ_SETTINGS',
  'com.oppo.launcher.permission.WRITE_SETTINGS',
  'me.everything.badger.permission.BADGE_COUNT_READ',
  'me.everything.badger.permission.BADGE_COUNT_WRITE',
];

// EAS release builds must never silently fall back to an emulator address.
module.exports = ({ config }) => {
  const profile = process.env.EAS_BUILD_PROFILE;
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT ?? 'renter';
  if (!['renter', 'owner'].includes(variant)) throw new Error('Choose renter or owner.');
  const owner = variant === 'owner';
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Expo loads this synchronous config as CommonJS.
  const { name, packageId: identifier } = require('./store-apps.json')[variant];
  const projectId = owner ? process.env.OWNER_EAS_PROJECT_ID : process.env.RENTER_EAS_PROJECT_ID;
  const googleServicesFile = owner ? process.env.OWNER_GOOGLE_SERVICES_FILE : process.env.RENTER_GOOGLE_SERVICES_FILE;
  const push = process.env.EXPO_PUBLIC_ENABLE_PUSH === '1';
  const localUsb = process.env.EXPO_PUBLIC_API_URL === 'http://127.0.0.1:4000' && !profile;
  if (push && (!projectId || (process.env.EAS_BUILD_PLATFORM === 'android' && !googleServicesFile))) {
    throw new Error('Push requires the selected project ID and Android Firebase configuration.');
  }
  config = {
    ...config,
    name,
    slug: owner ? 'findnearpg-owner' : 'findnearpg',
    scheme: owner ? 'findnearpg-owner' : 'findnearpg',
    extra: { ...config.extra, variant, push, ...(projectId && { eas: { projectId } }) },
    ios: {
      ...config.ios,
      bundleIdentifier: identifier,
      infoPlist: { ...config.ios?.infoPlist, ...(!owner && { NSPhotoLibraryUsageDescription: undefined }) },
    },
    android: {
      ...config.android,
      package: identifier,
      adaptiveIcon: { ...config.android?.adaptiveIcon, backgroundColor: owner ? '#FFF0E7' : '#FFF6EB' },
      blockedPermissions: [
        ...(config.android?.blockedPermissions ?? []).filter(name => !push || !name.endsWith('POST_NOTIFICATIONS')),
        'android.permission.ACCESS_BACKGROUND_LOCATION',
        ...(owner ? ['android.permission.ACCESS_FINE_LOCATION', 'android.permission.ACCESS_COARSE_LOCATION'] : []),
      ],
      ...(push && googleServicesFile && { googleServicesFile }),
    },
    plugins: [
      ...(config.plugins ?? []).map(plugin => !owner && Array.isArray(plugin) && plugin[0] === 'expo-image-picker'
        ? [plugin[0], { ...plugin[1], photosPermission: false }] : plugin),
      ['expo-location', {
        locationWhenInUsePermission: owner ? false : 'Use your location to suggest a city or locality for your PG search.',
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        locationFullAccuracyPermission: false,
        motionUsagePermission: false,
        isIosReducedAccuracyByDefault: !owner,
        isAndroidForegroundServiceEnabled: false,
        isAndroidBackgroundLocationEnabled: false,
      }],
      ...(push ? [['expo-notifications', { color: '#BC4321', defaultChannel: 'updates' }]] : []),
      ...(localUsb ? ['./plugins/usb-api'] : []),
      './plugins/with-android-native-build-compatibility',
    ],
  };
  const distributed = profile && /^(production|preview)(-|$)/.test(profile);
  if (distributed) {
    if (profile.endsWith('-owner') !== owner) throw new Error('Mismatched EAS profile and app.');
    if (profile.startsWith('production') && process.env.EXPO_PUBLIC_APP_ENV !== 'production') {
      throw new Error('A production profile requires EXPO_PUBLIC_APP_ENV=production.');
    }
    const origin = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
    if (
      !origin?.startsWith('https://') ||
      new URL(origin).origin !== origin ||
      /(^|\.)localhost\.?$|^127\.|^\[::1\]$|^10\.0\.2\.2$|^0\.0\.0\.0$/i.test(new URL(origin).hostname)
    ) {
      throw new Error(
        'Set EXPO_PUBLIC_API_URL to the HTTPS API origin without /api for this EAS environment.',
      );
    }
    if (process.env.EXPO_PUBLIC_APP_ENV === 'local') {
      throw new Error('The local inbox cannot be enabled in release builds.');
    }
  }
  if (distributed || localUsb) {
    // Development tools can use a LAN Metro server and overlay controls.
    // The distributed app uses a public HTTPS API and no biometric prompts.
    const android = config.android ?? {};
    return {
      ...config,
      android: {
        ...android,
        allowBackup: false,
        blockedPermissions: [
          ...(android.blockedPermissions ?? []),
          ...(!push ? notificationPermissions : []),
          'android.permission.SYSTEM_ALERT_WINDOW',
          'android.permission.ACCESS_LOCAL_NETWORK',
          'android.permission.VIBRATE',
          'android.permission.USE_BIOMETRIC',
          'android.permission.USE_FINGERPRINT',
        ],
      },
    };
  }
  return config;
};
