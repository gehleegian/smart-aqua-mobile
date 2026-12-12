// Single source of the app version: app.json -> expo.version (user-facing,
// e.g. 1.0.0) and expo.android.versionCode (integer, must go up by 1 for every
// APK handed out). To bump, edit those two fields in app.json only.
const appJson = require('../app.json');

function appVersion() {
  const version = appJson.expo.version;
  const versionCode = appJson.expo.android?.versionCode;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error('app.json expo.version must look like 1.0.0.');
  }
  if (!Number.isInteger(versionCode) || versionCode < 1) {
    throw new Error('app.json expo.android.versionCode must be a positive integer.');
  }
  return { version, versionCode };
}

// Production: smartaqua-pro-v1.0.0-2.apk. Emulator builds get a suffix so they
// are never mistaken for a release.
function apkFileName(target = 'production') {
  const { version, versionCode } = appVersion();
  const suffix = target === 'production' ? '' : `-${target}`;
  return `smartaqua-pro-v${version}-${versionCode}${suffix}.apk`;
}

module.exports = { appVersion, apkFileName };
