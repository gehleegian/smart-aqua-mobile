/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

// google-services.json is never committed. It is read from GOOGLE_SERVICES_JSON
// (a path) or from the gitignored secrets/google-services.json. Without it the
// app still builds; native FCM push is then unavailable (emulator outbox only).
function googleServicesFile() {
  const candidates = [process.env.GOOGLE_SERVICES_JSON, './secrets/google-services.json'].filter(Boolean) as string[];
  return candidates.find((file) => existsSync(path.resolve(__dirname, file)));
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const googleServices = googleServicesFile();
  if (process.env.GOOGLE_SERVICES_JSON && !existsSync(path.resolve(__dirname, process.env.GOOGLE_SERVICES_JSON))) {
    throw new Error('GOOGLE_SERVICES_JSON points to a missing file. Native push requires the correct Firebase Android config.');
  }
  if (googleServices && process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS !== 'true') {
    const nativeConfig = JSON.parse(readFileSync(path.resolve(__dirname, googleServices), 'utf8'));
    const packageName = config.android?.package;
    if (!nativeConfig.client?.some((client: { client_info?: { android_client_info?: { package_name?: string } } }) =>
      client.client_info?.android_client_info?.package_name === packageName)) {
      throw new Error('Firebase Android config does not match this app package.');
    }
    if (process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID && nativeConfig.project_info?.project_id !== process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID) {
      throw new Error('Firebase Android config and JavaScript project do not match.');
    }
  }
  const plugins = [...(config.plugins ?? [])];
  // Cleartext HTTP is only needed to reach the local Firebase emulators.
  if (process.env.EXPO_PUBLIC_USE_FIREBASE_EMULATORS !== 'true') {
    const index = plugins.findIndex((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties');
    if (index >= 0) plugins[index] = ['expo-build-properties', { android: { usesCleartextTraffic: false } }];
  }
  // Release builds are signed with the team's upload keystore when the
  // SMARTAQUA_RELEASE_* variables are set (plugins/with-release-signing.js).
  plugins.push('./plugins/with-release-signing.js');
  return {
    ...config,
    name: config.name ?? 'SmartAqua Pro',
    slug: config.slug ?? 'smart-aqua-mobile',
    plugins,
    android: {
      ...config.android,
      ...(googleServices ? { googleServicesFile: googleServices } : {}),
    },
    extra: {
      ...config.extra,
      nativePushConfigured: Boolean(googleServices),
    },
  };
};
