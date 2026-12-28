const fs = require('fs');
const path = require('path');
const { withAppBuildGradle, withDangerousMod, withGradleProperties } = require('expo/config-plugins');

/** Phones (arm) plus x86_64, which the emulator that tests each release needs. */
const ARCHITECTURES = 'armeabi-v7a,arm64-v8a,x86_64';

/** The app never goes online. Debug keeps the permission to reach the dev server. */
const RELEASE_MANIFEST = `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.INTERNET" tools:node="remove" />
  <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" tools:node="remove" />
  <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" tools:node="remove" />
</manifest>
`;

/** 1.2.3 -> 10203, so each published version can update the one before it. */
function versionCodeOf(version) {
  const match = /^(\d+)\.(\d{1,2})\.(\d{1,2})$/.exec(version ?? '');
  if (!match) throw new Error(`with-android-release: "${version}" is not a version like 1.2.3`);
  const [major, minor, patch] = match.slice(1).map(Number);
  return major * 10_000 + minor * 100 + patch;
}

function withVersionCode(config) {
  config.android = { ...config.android, versionCode: versionCodeOf(config.version) };
  return config;
}

function replaceOnce(source, pattern, replacement) {
  if (!pattern.test(source)) throw new Error(`with-android-release: build.gradle no longer matches ${pattern}`);
  return source.replace(pattern, replacement);
}

/**
 * The template signs releases with the debug key. Without a key Gradle leaves
 * the APK unsigned; the release workflow signs it in a separate job.
 */
function withUnsignedRelease(config) {
  return withAppBuildGradle(config, (mod) => {
    if (!mod.modResults.contents.includes('signed outside Gradle')) {
      mod.modResults.contents = replaceOnce(
        mod.modResults.contents,
        /(buildTypes\s*\{[\s\S]*?\n\s*release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
        '$1// signed outside Gradle, see .github/workflows/release.yml',
      );
    }
    return mod;
  });
}

function withArchitectures(config) {
  return withGradleProperties(config, (mod) => {
    mod.modResults = mod.modResults.filter((entry) => entry.key !== 'reactNativeArchitectures');
    mod.modResults.push({ type: 'property', key: 'reactNativeArchitectures', value: ARCHITECTURES });
    return mod;
  });
}

function withOfflineRelease(config) {
  return withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'release');
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, 'AndroidManifest.xml'), RELEASE_MANIFEST);
      return mod;
    },
  ]);
}

module.exports = (config) => withOfflineRelease(withArchitectures(withUnsignedRelease(withVersionCode(config))));
module.exports.versionCodeOf = versionCodeOf;
