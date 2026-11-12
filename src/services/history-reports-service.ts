// History (Firestore sensor_readings, written only by the ingest function) and
// monitoring reports (FR21: generateMonitoringReport callable + Storage files).
// Ports of the web's sensorReadingsService (read side) and reportsService.
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { getDownloadURL, ref } from 'firebase/storage';

import { db, storage } from '@/firebase';
import { callFunction } from './org-service';

export type HistoryPoint = {
  recordedAtEpoch: number;
  temperatureC: number | null;
  ph: number | null;
  tdsPpm: number | null;
  turbidity: number | null;
  waterLevelPercent: number | null;
};

const MANILA_OFFSET_MS = 8 * 3_600_000;

/** sensor_readings.dateKey is the Asia/Manila calendar day (docs/device-contract.md §5.1). */
export function manilaDateKey(epoch: number) {
  return new Date(epoch + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

export function dateKeysBetween(start: number, end: number) {
  const keys: string[] = [];
  for (let at = start; manilaDateKey(at) <= manilaDateKey(end); at += 86_400_000) keys.push(manilaDateKey(at));
  return [...new Set(keys)];
}

function finiteOrNull(value: unknown, valid = true) {
  return valid && typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Stored rows only: invalid readings stay gaps, nothing is interpolated or generated. */
export function mapHistoryRow(data: Record<string, unknown>): HistoryPoint | null {
  const recordedAtEpoch = finiteOrNull(data.recordedAtEpoch);
  if (recordedAtEpoch === null) return null;
  return {
    recordedAtEpoch,
    temperatureC: finiteOrNull(data.temperatureC, data.temperatureReadingValid !== false),
    ph: finiteOrNull(data.ph, data.phReadingValid !== false),
    tdsPpm: finiteOrNull(data.tdsPpm, data.tdsReadingValid !== false),
    turbidity: finiteOrNull(data.turbidity, data.turbidityReadingValid !== false),
    waterLevelPercent: finiteOrNull(data.waterLevelPercent),
  };
}

/** Uses the same (aquariumId, dateKey, recordedAtEpoch) query and index as the web history page. */
export async function loadHistory(aquariumId: string, start: number, end: number): Promise<HistoryPoint[]> {
  if (!db) throw new Error('Firebase is not configured.');
  const firestore = db;
  const days = await Promise.all(dateKeysBetween(start, end).map((dateKey) => getDocs(query(
    collection(firestore, 'sensor_readings'),
    where('aquariumId', '==', aquariumId),
    where('dateKey', '==', dateKey),
    orderBy('recordedAtEpoch', 'asc'),
  ))));
  return days
    .flatMap((snapshot) => snapshot.docs.map((item) => mapHistoryRow(item.data())))
    .filter((point): point is HistoryPoint => point !== null && point.recordedAtEpoch >= start && point.recordedAtEpoch <= end)
    .sort((left, right) => left.recordedAtEpoch - right.recordedAtEpoch);
}

// ---- Reports -------------------------------------------------------------------

export type ReportType = 'daily' | 'weekly' | 'monthly' | 'custom';

export type ReportSummary = {
  period?: { label?: string };
  readings?: { rows?: number; perParameter?: Record<string, { label: string; unit: string | null; valid: number; invalid: number; missing: number; min: number | null; max: number | null; avg: number | null; trend?: import('@/utils/waterTrends').WaterTrend }> };
  completeness?: { completenessPct: number | null; offlineEvents: number };
  timeInCondition?: { overall?: Record<string, number> };
  alerts?: { total: number; bySeverity: Record<string, number>; resolved: number; stillOpen: number };
  recommendations?: { generated: number; applied: number; dismissed: number; pending: number; actedOnPct: number | null };
  maintenance?: { count: number; nextCleaning?: { status: string; nextCleaningDue: number | null } };
  devices?: {
    commands?: { total: number; done: number; failed: number; noResponse: number; pending: number };
    powerInterruptions?: { count: number; totalMs: number };
  };
  thresholds?: { status: 'draft' | 'approved'; draftNote: string | null };
};

export type GeneratedReport = {
  id: string;
  aquariumId: string;
  reportType: string;
  periodLabel: string;
  generatedAt: number | null;
  generatedByLabel: string | null;
  summary: string;
  structuredSummary: ReportSummary | null;
  pdfPath: string | null;
  csvPath: string | null;
};

function millis(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return null;
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export function toGeneratedReport(id: string, data: Record<string, unknown>): GeneratedReport {
  const structured = data.structured_summary && typeof data.structured_summary === 'object'
    ? (data.structured_summary as ReportSummary)
    : null;
  return {
    id,
    aquariumId: text(data.aquarium_id),
    reportType: text(data.report_type) || 'custom',
    periodLabel: text(data.period_label) || structured?.period?.label || '',
    generatedAt: millis(data.generated_at),
    generatedByLabel: typeof data.generated_by_label === 'string' ? data.generated_by_label : null,
    summary: text(data.summary),
    structuredSummary: structured,
    pdfPath: typeof data.pdfPath === 'string' ? data.pdfPath : null,
    csvPath: typeof data.csvPath === 'string' ? data.csvPath : null,
  };
}

export async function listReports(aquariumId: string, max = 30): Promise<GeneratedReport[]> {
  if (!db) throw new Error('Firebase is not configured.');
  const snapshot = await getDocs(query(
    collection(db, 'monitoring_reports'),
    where('aquarium_id', '==', aquariumId),
    orderBy('generated_at', 'desc'),
    limit(max),
  ));
  return snapshot.docs.map((item) => toGeneratedReport(item.id, item.data()));
}

/** startDate is a Manila calendar date (YYYY-MM-DD), as on the web. */
export function generateReport(request: { aquariumId: string; reportType: ReportType; startDate: string; endDate?: string }) {
  return callFunction<{ reportId: string; summary: string }>('generateMonitoringReport', request, 130_000);
}

/** A short-lived download link; the web repo's storage.rules decide access. */
export async function reportFileUrl(path: string) {
  if (!storage) throw new Error('Firebase is not configured.');
  try {
    return await getDownloadURL(ref(storage, path));
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '';
    if (code === 'storage/unauthorized') throw new Error('You do not have access to this file.');
    if (code === 'storage/object-not-found') throw new Error('The file is missing. Generate the report again.');
    throw new Error('The file could not be opened. Please try again.');
  }
}
