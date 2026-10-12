/**
 * SmartAqua Pro mobile theme tokens.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#edf5fb',
    background: '#0b1b2d',
    backgroundElement: '#11283f',
    backgroundSelected: '#1b3a59',
    textSecondary: '#6ea4c9',
    accent: '#22d3ee',
    accentStrong: '#0891b2',
    accentSoft: '#2a5275',
    success: '#059669',
    warning: '#d97706',
    danger: '#dc2626',
    border: '#2a5275',
    panel: '#11283f',
  },
  dark: {
    text: '#edf5fb',
    background: '#0b1b2d',
    backgroundElement: '#11283f',
    backgroundSelected: '#1b3a59',
    textSecondary: '#6ea4c9',
    accent: '#22d3ee',
    accentStrong: '#0891b2',
    accentSoft: '#2a5275',
    success: '#34d399',
    warning: '#f59e0b',
    danger: '#f87171',
    border: '#2a5275',
    panel: '#11283f',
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

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
