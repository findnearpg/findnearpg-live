// EAS release builds must never silently fall back to an emulator address.
module.exports = ({ config }) => {
  const profile = process.env.EAS_BUILD_PROFILE;
  if (profile === 'production' || profile === 'preview') {
    const origin = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
    if (
      !origin?.startsWith('https://') ||
      new URL(origin).origin !== origin ||
      /^(localhost|127\.|\[::1\]|10\.0\.2\.2$)/i.test(new URL(origin).hostname)
    ) {
      throw new Error(
        'Set EXPO_PUBLIC_API_URL to the HTTPS API origin without /api for this EAS environment.',
      );
    }
    if (process.env.EXPO_PUBLIC_APP_ENV === 'local') {
      throw new Error('The local inbox cannot be enabled in release builds.');
    }
    // Development tools can use a LAN Metro server and overlay controls.
    // The distributed app uses a public HTTPS API and no biometric prompts.
    const android = config.android ?? {};
    return {
      ...config,
      android: {
        ...android,
        blockedPermissions: [
          ...(android.blockedPermissions ?? []),
          'android.permission.SYSTEM_ALERT_WINDOW',
          'android.permission.ACCESS_LOCAL_NETWORK',
          'android.permission.VIBRATE',
          'android.permission.USE_BIOMETRIC',
          'android.permission.USE_FINGERPRINT',
          'android.permission.READ_EXTERNAL_STORAGE',
          'android.permission.WRITE_EXTERNAL_STORAGE',
        ],
      },
    };
  }
  return config;
};
