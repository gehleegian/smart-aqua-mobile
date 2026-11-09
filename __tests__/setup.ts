// AsyncStorage has no native module under Jest.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// SDK 57 installs fetch lazily. Resolve the preset's native mock while the
// environment is alive, not when Jest enumerates globals during teardown.
// This only loads the function; it performs no network request.
void globalThis.fetch;

