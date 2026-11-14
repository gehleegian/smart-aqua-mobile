// The palette must stay readable in both themes (WCAG 4.5:1 for text).
// Parsed from the source so the test does not load the CSS import in theme.ts.
import { readFileSync } from 'fs';
import { join } from 'path';

const theme = readFileSync(join(__dirname, '../src/constants/theme.ts'), 'utf8');
const light = readFileSync(join(__dirname, '../src/constants/light-palette.ts'), 'utf8');
function palette(name: 'light' | 'dark') {
  // Light colours live in light-palette.ts; dark ones in theme.ts.
  const source = name === 'light' ? light : theme;
  const start = name === 'light' ? source.indexOf('{') : source.indexOf('dark: {');
  const block = source.slice(start, source.indexOf('}', start));
  return Object.fromEntries([...block.matchAll(/(\w+): '(#[0-9a-f]{6})'/g)].map((match) => [match[1], match[2]]));
}
function luminance(hex: string) {
  const [r, g, b] = hex.slice(1).match(/../g)!.map((value) => parseInt(value, 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test.each(['light', 'dark'] as const)('%s theme text, links and status colours are readable', (name) => {
  const colors = palette(name);
  for (const surface of [colors.background, colors.panel, colors.backgroundElement]) {
    for (const foreground of [colors.text, colors.textSecondary, colors.accent, colors.danger]) {
      expect(contrast(surface, foreground)).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(contrast(colors.accentStrong, colors.onAccent)).toBeGreaterThanOrEqual(4.5);
});

test('both themes use the shared sky blue, white cards in light and black in dark', () => {
  expect(palette('light').accentStrong).toBe('#54b6f2');
  expect(palette('dark').accentStrong).toBe('#54b6f2');
  expect(palette('light').panel).toBe('#ffffff');
  expect(palette('dark').background).toBe('#000000');
});
