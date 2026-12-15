// Local QA builds reach the developer API through adb reverse. Limit the
// cleartext exception to loopback. This plugin is never in an EAS profile.
/* eslint-disable @typescript-eslint/no-require-imports -- Expo loads this plugin synchronously as CommonJS. */
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

module.exports = function withUsbApi(config) {
  const manifest = withAndroidManifest(config, entry => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(entry.modResults);
    app.$['android:networkSecurityConfig'] = '@xml/local_usb_network';
    return entry;
  });
  return withDangerousMod(manifest, ['android', async entry => {
    const dir = path.join(entry.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'local_usb_network.xml'), `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">127.0.0.1</domain>
  </domain-config>
</network-security-config>
`);
    return entry;
  }]);
};
