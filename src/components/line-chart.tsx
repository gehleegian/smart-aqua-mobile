import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

export type ChartPoint = { x: number; y: number | null };

/** Splits at nulls so invalid or missing readings stay gaps (nothing is interpolated). */
export function buildSegments(points: ChartPoint[], gapMs: number) {
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  let previousX: number | null = null;
  for (const point of points) {
    const breaks = point.y === null || (previousX !== null && point.x - previousX > gapMs);
    if (breaks && current.length) {
      segments.push(current);
      current = [];
    }
    if (point.y !== null) current.push({ x: point.x, y: point.y });
    previousX = point.x;
  }
  if (current.length) segments.push(current);
  return segments;
}

export function LineChart({
  title,
  unit,
  points,
  start,
  end,
  gapMs = 20 * 60_000,
}: {
  title: string;
  unit: string;
  points: ChartPoint[];
  start: number;
  end: number;
  gapMs?: number;
}) {
  const theme = useTheme();
  const width = 320;
  const height = 140;
  const pad = { left: 36, right: 8, top: 10, bottom: 18 };
  const values = points.flatMap((point) => (point.y === null ? [] : [point.y]));
  const valid = values.length;
  if (!valid) {
    return (
      <View style={styles.wrap}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">No valid readings in this period.</ThemedText>
      </View>
    );
  }
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const sx = (x: number) => pad.left + ((x - start) / Math.max(1, end - start)) * (width - pad.left - pad.right);
  const sy = (y: number) => pad.top + (1 - (y - min) / (max - min)) * (height - pad.top - pad.bottom);
  const segments = buildSegments(points, gapMs);
  const last = values[values.length - 1];
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${title}: ${valid} readings, from ${min.toFixed(1)} to ${max.toFixed(1)} ${unit}, latest ${last.toFixed(1)}`}>
      <View style={styles.header}>
        <ThemedText type="smallBold">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">latest {last.toFixed(2)} {unit} · {valid} readings</ThemedText>
      </View>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        <Line x1={pad.left} x2={width - pad.right} y1={sy(max)} y2={sy(max)} stroke={theme.border} strokeWidth={1} />
        <Line x1={pad.left} x2={width - pad.right} y1={sy(min)} y2={sy(min)} stroke={theme.border} strokeWidth={1} />
        <SvgText x={2} y={sy(max) + 4} fontSize={10} fill={theme.textSecondary}>{max.toFixed(1)}</SvgText>
        <SvgText x={2} y={sy(min) + 4} fontSize={10} fill={theme.textSecondary}>{min.toFixed(1)}</SvgText>
        {segments.map((segment, index) =>
          segment.length === 1 ? (
            <Circle key={index} cx={sx(segment[0].x)} cy={sy(segment[0].y)} r={2} fill={theme.accent} />
          ) : (
            <Path
              key={index}
              d={segment.map((point, i) => `${i === 0 ? 'M' : 'L'}${sx(point.x).toFixed(1)},${sy(point.y).toFixed(1)}`).join(' ')}
              stroke={theme.accent}
              strokeWidth={2}
              fill="none"
            />
          )
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  header: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
});
