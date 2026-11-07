// plugins/with-release-signing.js: the release build type uses the team's
// keystore from SMARTAQUA_RELEASE_* (never committed), the debug key otherwise.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { applyReleaseSigning } = require('../plugins/with-release-signing.js');

// The relevant part of the Expo SDK template app/build.gradle.
const TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            // Caution! In production, you need to generate your own keystore file.
            signingConfig signingConfigs.debug
            minifyEnabled enableMinifyInReleaseBuilds
        }
    }
}
`;

describe('release signing config plugin', () => {
  const out: string = applyReleaseSigning(TEMPLATE);

  it('adds a release signingConfig read only from the environment', () => {
    expect(out).toContain("def releaseStoreFile = System.getenv('SMARTAQUA_RELEASE_STORE_FILE')");
    for (const name of ['SMARTAQUA_RELEASE_STORE_PASSWORD', 'SMARTAQUA_RELEASE_KEY_ALIAS', 'SMARTAQUA_RELEASE_KEY_PASSWORD']) {
      expect(out).toContain(`System.getenv('${name}')`);
    }
  });

  it('signs release with it when configured, and keeps debug signing for debug builds', () => {
    expect(out).toContain("signingConfig System.getenv('SMARTAQUA_RELEASE_STORE_FILE') ? signingConfigs.release : signingConfigs.debug");
    const debugType = out.slice(out.indexOf('buildTypes {'), out.indexOf('release {', out.indexOf('buildTypes {')));
    expect(debugType).toContain('signingConfig signingConfigs.debug');
  });

  it('puts no keystore path or password in the file', () => {
    expect(out).not.toMatch(/\.jks|smartaqua-keys/);
    expect(out.match(/storePassword '/g)).toHaveLength(1); // only the template debug key
  });

  it('is idempotent and fails loudly on an unexpected template', () => {
    expect(applyReleaseSigning(out)).toBe(out);
    expect(() => applyReleaseSigning('android {}')).toThrow(/signingConfigs.debug block not found/);
  });
});
