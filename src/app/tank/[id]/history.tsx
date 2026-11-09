import { useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useEffect, useState } from 'react';

import { LineChart } from '@/components/line-chart';
import { Card, Choice, Loading, Message, Muted, Screen } from '@/components/ui';
import { loadHistory, type HistoryPoint } from '@/services/history-reports-service';

const RANGES = { '24h': 24 * 3_600_000, '7d': 7 * 86_400_000, '30d': 30 * 86_400_000 } as const;
type RangeKey = keyof typeof RANGES;

const SERIES: { key: keyof Omit<HistoryPoint, 'recordedAtEpoch'>; title: string; unit: string }[] = [
  { key: 'temperatureC', title: 'Temperature', unit: '°C' },
  { key: 'ph', title: 'pH', unit: '' },
  { key: 'tdsPpm', title: 'TDS', unit: 'ppm' },
  { key: 'turbidity', title: 'Turbidity', unit: 'NTU' },
  { key: 'waterLevelPercent', title: 'Water level', unit: '%' },
];

/** FR10: stored Firestore sensor_readings only (sampled by the ingest function). */
export default function HistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [range, setRange] = useState<RangeKey>('24h');
  const [points, setPoints] = useState<HistoryPoint[] | null>(null);
  const [window, setWindow] = useState({ start: 0, end: 0 });
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    const end = Date.now();
    const start = end - RANGES[range];
    setPoints(null);
    setError('');
    try {
      setWindow({ start, end });
      setPoints(await loadHistory(id, start, end));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'History could not be loaded.');
      setPoints([]);
    }
  }, [id, range]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <Screen title="History" eyebrow="SENSOR READINGS" back onRefresh={() => void load()} refreshing={points === null}>
      <Choice options={[{ value: '24h', label: '24 hours' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }]} value={range} onChange={setRange} />
      <Message text={error} tone="danger" />
      {points === null ? <Loading label="Loading readings…" /> : points.length === 0 ? (
        <Card><Muted>No stored readings in this period. Readings are stored by the server every 5 minutes, and immediately when a condition changes.</Muted></Card>
      ) : (
        <Fragment>
          {SERIES.map((series) => (
            <Card key={series.key}>
            <LineChart
              title={series.title}
              unit={series.unit}
              start={window.start}
              end={window.end}
              points={points.map((point) => ({ x: point.recordedAtEpoch, y: point[series.key] }))}
            />
            </Card>
          ))}
          <Muted>Gaps are missing or invalid readings; nothing is filled in.</Muted>
        </Fragment>
      )}
    </Screen>
  );
}
