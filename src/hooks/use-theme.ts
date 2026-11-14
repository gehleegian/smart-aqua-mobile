/**
 * Light and dark follow the phone's system appearance
 * (app.json userInterfaceStyle: "automatic").
 * https://docs.expo.dev/guides/color-schemes/
 */
import { useColorScheme } from 'react-native';

import { Colors } from '@/constants/theme';

export function useTheme() {
  return useColorScheme() === 'light' ? Colors.light : Colors.dark;
}
