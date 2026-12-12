import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@/hooks/use-theme';

const paths = {
  back: 'm14 5-7 7 7 7',
  chevron: 'm9 5 7 7-7 7',
  down: 'm6 9 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  temperature: 'M9 14.5V5a3 3 0 0 1 6 0v9.5a5 5 0 1 1-6 0ZM12 8v9',
  water: 'M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12ZM8 15a4 4 0 0 0 4 4',
  waves: 'M3 7c3-4 6 4 9 0s6 4 9 0M3 12c3-4 6 4 9 0s6 4 9 0M3 17c3-4 6 4 9 0s6 4 9 0',
  power: 'M12 2v9M6 5a9 9 0 1 0 12 0',
  chart: 'M4 4v16h16M8 15l4-5 4 2 4-6',
  assessment: 'M9 3h6v3H9ZM9 4H5v17h14V4h-4M8 11h8M8 15h5',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4',
  settings: 'M4 7h16M4 17h16M8 4v6M16 14v6',
  calendar: 'M5 5h14v16H5ZM8 3v4M16 3v4M5 10h14M9 14h1M14 14h1M9 17h1',
  history: 'M3 11a9 9 0 1 1 2 7M3 4v7h7M12 7v5l3 2',
  fish: 'M3 12c5-8 12-8 16 0-4 8-11 8-16 0ZM19 12l3-4v8l-3-4ZM8 10h.01',
  team: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM17 3a4 4 0 0 1 0 8M22 21v-2a4 4 0 0 0-3-3.87',
  check: 'm5 12 4 4L19 6',
  inbox: 'M4 13h5l1 3h4l1-3h5M4 13l3-8h10l3 8v6H4Z',
} as const;

export type AppIconName = keyof typeof paths;

export function AppIcon({ name, size = 20, color }: { name: AppIconName; size?: number; color?: string }) {
  const theme = useTheme();
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? theme.accent}
    strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" accessible={false}>
    <Path d={paths[name]} />
  </Svg>;
}
