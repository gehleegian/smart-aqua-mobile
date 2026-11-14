/**
 * SmartAqua Pro mobile theme tokens.
 */

import '@/global.css';

import { Platform } from 'react-native';
import { lightPalette } from './light-palette';

// Same palette as the web app: sky blue (#54b6f2) accent; white cards on a
// light page in light mode, black in dark mode. Filled sky-blue surfaces use
// navy text (`onAccent`), because white on this blue is hard to read.
export const Colors = {
  light: lightPalette,
  dark: {
    text: '#f4f4f5',
    background: '#000000',
    backgroundElement: '#1c1c21',
    backgroundSelected: '#2a2a30',
    textSecondary: '#a1a1aa',
    accent: '#54b6f2',
    accentStrong: '#54b6f2',
    accentSoft: '#0b2a3d',
    onAccent: '#082f49',
    success: '#34d399',
    warning: '#fbbf24',
    danger: '#f87171',
    dangerStrong: '#7f1d1d',
    border: '#2a2a30',
    panel: '#121215',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80, web: 88 }) ?? 0;
export const MaxContentWidth = 680;
