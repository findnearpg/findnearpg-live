import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const mobile = new URL('../apps/mobile/', import.meta.url);
const profiles = JSON.parse(readFileSync(new URL('eas.json', mobile))).build;
const require = createRequire(import.meta.url);
const androidNativeBuild = require('../apps/mobile/plugins/with-android-native-build-compatibility.js');
function settings(name) {
  const profile = profiles[name];
  return { ...(profile.extends ? settings(profile.extends) : {}), ...profile.env };
}
function resolve(name, override = {}) {
  const script = "const config = require('./app.config.js')({config: require('./app.json').expo}); process.stdout.write(JSON.stringify(config))";
  return JSON.parse(execFileSync(process.execPath, ['-e', script], {
    cwd: mobile, encoding: 'utf8', windowsHide: true, stdio: 'pipe',
    env: { SystemRoot: process.env.SystemRoot, EXPO_PUBLIC_API_URL: 'https://api.release-qa.invalid',
      ...settings(name), EAS_BUILD_PROFILE: name, ...override },
  }));
}

test('resolves both production roles with distinct identifiers, schemes and permission scopes', () => {
  for (const name of ['production', 'production-owner', 'production-apk', 'production-apk-owner']) {
    const owner = name.endsWith('-owner');
    const app = resolve(name);
    assert.equal(app.scheme, owner ? 'findnearpg-owner' : 'findnearpg');
    assert.equal(app.android.package, owner ? 'in.findnearpg.owner' : 'in.findnearpg.app');
    assert.equal(app.ios.bundleIdentifier, app.android.package);
    assert.equal(app.extra.variant, owner ? 'owner' : 'renter');
    assert.equal(app.extra.push, false);
    assert.equal(app.android.allowBackup, false);
    const blocked = app.android.blockedPermissions;
    assert.equal(blocked.length, new Set(blocked).size);
    assert.ok(blocked.includes('com.google.android.c2dm.permission.RECEIVE'));
    assert.ok(blocked.includes('me.everything.badger.permission.BADGE_COUNT_WRITE'));
    assert.ok(blocked.includes('android.permission.WAKE_LOCK'));
    assert.ok(blocked.includes('android.permission.RECEIVE_BOOT_COMPLETED'));
    for (const permission of ['POST_NOTIFICATIONS', 'ACCESS_BACKGROUND_LOCATION', 'READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO']) {
      assert.ok(blocked.includes('android.permission.' + permission));
    }
    assert.equal(blocked.includes('android.permission.ACCESS_FINE_LOCATION'), owner);
    assert.equal(Boolean(app.ios.infoPlist.NSPhotoLibraryUsageDescription), owner);
    assert.equal(app.plugins.some(plugin => plugin[0] === './plugins/usb-api'), false);
    assert.ok(app.plugins.includes('./plugins/with-android-native-build-compatibility'));
  }
});

test('Android native compatibility plugin pins supported CMake and applies runtime flags idempotently', () => {
  const appGradle = `android {\n    defaultConfig {\n        applicationId 'in.findnearpg.app'\n    }\n}\n`;
  const patchedAppGradle = androidNativeBuild.patchAppBuildGradle(appGradle);
  assert.match(patchedAppGradle, /ANDROID_USE_LEGACY_TOOLCHAIN_FILE=OFF/);
  assert.match(patchedAppGradle, /CMAKE_SHARED_LINKER_FLAGS=-stdlib=libc\+\+/);
  assert.equal(androidNativeBuild.patchAppBuildGradle(patchedAppGradle), patchedAppGradle);

  const projectGradle = androidNativeBuild.patchProjectBuildGradle('apply plugin: "expo-root-project"\n');
  assert.match(projectGradle, /subprojects \{ nativeProject ->/);
  assert.equal(androidNativeBuild.patchProjectBuildGradle(projectGradle), projectGradle);

  const properties = androidNativeBuild.patchGradleProperties([
    { type: 'comment', value: 'keep this setting' },
    { type: 'property', key: 'android.cmakeVersion', value: '3.22.1' },
    { type: 'property', key: 'example.setting', value: 'preserved' },
  ]);
  assert.deepEqual(properties.filter(item => item.type === 'property' && item.key === 'android.cmakeVersion'), [
    { type: 'property', key: 'android.cmakeVersion', value: '3.31.6' },
  ]);
  assert.ok(properties.some(item => item.type === 'comment' && item.value === 'keep this setting'));
  assert.ok(properties.some(item => item.type === 'property' && item.key === 'example.setting'));
});

test('rejects wrong audiences, local endpoints, missing push settings and non-production release flags', () => {
  for (const origin of ['http://example.org', 'https://test.localhost', 'https://127.0.0.1', 'https://example.org/api']) {
    assert.throws(() => resolve('production', { EXPO_PUBLIC_API_URL: origin }), /HTTPS API origin/);
  }
  assert.throws(() => resolve('production-owner', { EXPO_PUBLIC_APP_VARIANT: 'renter' }), /Mismatched/);
  assert.throws(() => resolve('production', { EXPO_PUBLIC_ENABLE_PUSH: '1' }), /Push requires/);
  assert.throws(() => resolve('production', { EXPO_PUBLIC_APP_ENV: 'staging' }), /requires EXPO_PUBLIC_APP_ENV/);
  const push = resolve('production', { EXPO_PUBLIC_ENABLE_PUSH: '1', EAS_BUILD_PLATFORM: 'android',
    RENTER_EAS_PROJECT_ID: 'test-project', RENTER_GOOGLE_SERVICES_FILE: './test-only.json' });
  assert.equal(push.extra.push, true);
  for (const permission of ['POST_NOTIFICATIONS', 'WAKE_LOCK', 'RECEIVE_BOOT_COMPLETED']) {
    assert.equal(push.android.blockedPermissions.includes('android.permission.' + permission), false);
  }
});
