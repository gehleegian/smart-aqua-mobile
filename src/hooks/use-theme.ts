/**
 * Light or dark, from the Appearance choice in Settings (saved on the phone).
 * https://docs.expo.dev/guides/color-schemes/
 */
import { Colors } from '@/constants/theme';
import { useEffect, useSyncExternalStore } from 'react';
import { getThemeMode, loadTheme, setThemeMode, subscribeTheme } from '@/services/appearance';

export function useAppearance() {
  const mode = useSyncExternalStore(subscribeTheme, getThemeMode, () => 'dark' as const);
  useEffect(() => { void loadTheme(); }, []);
  return { mode, setMode: setThemeMode };
}

export function useTheme() {
  return Colors[useAppearance().mode];
}
