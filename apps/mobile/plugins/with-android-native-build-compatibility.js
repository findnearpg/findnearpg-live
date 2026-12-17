const {
  withAppBuildGradle,
  withGradleProperties,
  withProjectBuildGradle,
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Expo app config plugins execute in the CommonJS config runtime.
} = require('@expo/config-plugins');

const CMAKE_VERSION = '3.31.6';
const CMAKE_ARGUMENTS = [
  '-DANDROID_USE_LEGACY_TOOLCHAIN_FILE=OFF',
  '-DCMAKE_SHARED_LINKER_FLAGS=-stdlib=libc++',
];
const APP_GRADLE_MARKER = '// FindNearPG Android C++ runtime compatibility';
const PROJECT_GRADLE_MARKER = '// FindNearPG Android native runtime compatibility';

function patchAppBuildGradle(contents) {
  if (contents.includes(APP_GRADLE_MARKER)) return contents;

  const defaultConfig = /^(\s*defaultConfig\s*\{)/m;
  if (!defaultConfig.test(contents)) {
    throw new Error('Could not add Android C++ runtime arguments: defaultConfig block is missing.');
  }

  const args = CMAKE_ARGUMENTS.map(argument => `"${argument}"`).join(', ');
  const block = `\n        ${APP_GRADLE_MARKER}\n        externalNativeBuild {\n            cmake {\n                arguments(${args})\n            }\n        }\n`;
  return contents.replace(defaultConfig, `$1${block}`);
}

function patchProjectBuildGradle(contents) {
  if (contents.includes(PROJECT_GRADLE_MARKER)) return contents;

  const args = JSON.stringify(CMAKE_ARGUMENTS);
  return `${contents.trimEnd()}\n\n${PROJECT_GRADLE_MARKER}\nsubprojects { nativeProject ->\n    nativeProject.pluginManager.withPlugin("com.android.base") {\n        def nativeAndroid = nativeProject.extensions.findByName("android")\n        def nativeCmake = nativeAndroid?.defaultConfig?.externalNativeBuild?.cmake\n        if (nativeCmake != null) {\n            def nativeArguments = nativeCmake.arguments\n            ${args}.each { nativeArgument ->\n                if (!nativeArguments.contains(nativeArgument)) nativeArguments.add(nativeArgument)\n            }\n        }\n    }\n}\n`;
}

function patchGradleProperties(properties) {
  const key = 'android.cmakeVersion';
  const result = properties.filter(property => {
    return property.type !== 'property' || property.key !== key;
  });
  result.push({ type: 'property', key, value: CMAKE_VERSION });
  return result;
}

function withAndroidNativeBuildCompatibility(config) {
  config = withGradleProperties(config, mod => ({
    ...mod,
    modResults: patchGradleProperties(mod.modResults),
  }));
  config = withAppBuildGradle(config, mod => ({
    ...mod,
    modResults: { ...mod.modResults, contents: patchAppBuildGradle(mod.modResults.contents) },
  }));
  return withProjectBuildGradle(config, mod => ({
    ...mod,
    modResults: { ...mod.modResults, contents: patchProjectBuildGradle(mod.modResults.contents) },
  }));
}

module.exports = withAndroidNativeBuildCompatibility;
module.exports.patchAppBuildGradle = patchAppBuildGradle;
module.exports.patchProjectBuildGradle = patchProjectBuildGradle;
module.exports.patchGradleProperties = patchGradleProperties;
