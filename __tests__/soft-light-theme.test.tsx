import { act } from 'react';
import { create } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lightPalette } from '@/constants/light-palette';
import { getThemeMode, loadTheme, setThemeMode, subscribeTheme } from '@/services/appearance';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from '@/components/themed-text';

jest.mock('@/global.css', () => ({}));
function luminance(hex: string) {
  const rgb = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}
function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
it('light surfaces (white cards on a sky-tinted page) keep text, status colours and outlines readable', () => {
  expect(lightPalette.panel).toBe('#ffffff');
  for (const surface of [lightPalette.background, lightPalette.panel, lightPalette.backgroundElement, lightPalette.accentSoft, lightPalette.backgroundSelected]) {
    for (const text of [lightPalette.text, lightPalette.textSecondary, lightPalette.accent, lightPalette.success, lightPalette.warning, lightPalette.danger]) expect(contrast(text, surface)).toBeGreaterThanOrEqual(4.5);
  }
  // Text on the sky-blue fill is navy: white on #54b6f2 is only about 2.3:1.
  expect(contrast(lightPalette.onAccent, lightPalette.accentStrong)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(lightPalette.border, lightPalette.background)).toBeGreaterThanOrEqual(3);
});
it('restores saved appearance and notifies every subscriber when changed', async () => {
  await AsyncStorage.setItem('smartAquaTheme', 'light');
  await loadTheme();
  expect(getThemeMode()).toBe('light');
  const update = jest.fn(); const stop = subscribeTheme(update);
  setThemeMode('dark');
  expect(update).toHaveBeenCalledTimes(1);
  await Promise.resolve(); expect(await AsyncStorage.getItem('smartAquaTheme')).toBe('dark');
  stop(); setThemeMode('light'); expect(update).toHaveBeenCalledTimes(1);
});
it('shared themed surfaces/text react to the preference and switching back keeps dark colors', async () => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  function Probe() { const theme = useTheme(); return <ThemedText testID="theme" style={{ backgroundColor: theme.background }}>Readable</ThemedText>; }
  let tree: ReturnType<typeof create>;
  await act(async () => { setThemeMode('light'); tree = create(<Probe />); });
  expect(JSON.stringify(tree!.toJSON())).toContain('#eef7fd');
  expect(JSON.stringify(tree!.toJSON())).toContain('#0f172a');
  await act(async () => setThemeMode('dark'));
  expect(JSON.stringify(tree!.toJSON())).toContain('#000000');
  await act(async () => tree!.unmount());
});
