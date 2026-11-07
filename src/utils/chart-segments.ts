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
