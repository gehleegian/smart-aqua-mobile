import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'light' | 'dark';
const KEY = 'smartAquaTheme';
let mode: ThemeMode = 'dark'; // Preserve the existing default.
let loading: Promise<void> | null = null;
let revision = 0;
const listeners = new Set<() => void>();
export const getThemeMode = () => mode;
export function subscribeTheme(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function loadTheme() {
  if (!loading) {
    const started = revision;
    loading = AsyncStorage.getItem(KEY).then(saved => {
      if (revision === started && (saved === 'light' || saved === 'dark')) {
        mode = saved; listeners.forEach(listener => listener());
      }
    }).catch(() => undefined);
  }
  return loading;
}
export function setThemeMode(next: ThemeMode) {
  revision += 1;
  mode = next;
  listeners.forEach(listener => listener());
  void AsyncStorage.setItem(KEY, next).catch(() => undefined);
}
