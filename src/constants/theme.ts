/**
 * SmartAqua Pro mobile theme tokens.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#edf7f8',
    background: '#071c24',
    backgroundElement: '#102f3b',
    backgroundSelected: '#153f49',
    textSecondary: '#a0b7bd',
    accent: '#5ce1cb',
    accentStrong: '#007b73',
    accentSoft: '#123d43',
    success: '#5edba7',
    warning: '#f4bf6a',
    danger: '#ff8e91',
    border: '#24434d',
    panel: '#0d2a35',
  },
  dark: {
    text: '#edf7f8',
    background: '#071c24',
    backgroundElement: '#102f3b',
    backgroundSelected: '#153f49',
    textSecondary: '#a0b7bd',
    accent: '#5ce1cb',
    accentStrong: '#007b73',
    accentSoft: '#123d43',
    success: '#5edba7',
    warning: '#f4bf6a',
    danger: '#ff8e91',
    border: '#24434d',
    panel: '#0d2a35',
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
