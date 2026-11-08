// Mobile ports of the web app's recommendationsService, alertRecordsService,
// maintenanceService and commandLogService. All of these documents are
// written by the Cloud Functions (rules engine, logMaintenance, command log);
// the app reads them and makes only the small client writes the Firestore
// rules allow (recommendation status, alert isRead).
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc, where } from 'firebase/firestore';

import { auth, db } from '@/firebase';
import { callFunction } from './org-service';

function readNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readString(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function toMillis(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  return null;
}

function noDb(onError?: (error: Error) => void) {
  onError?.(new Error('Firebase is not configured.'));
  return () => undefined;
}

// ---- Recommendations (prescriptive analytics output) --------------------------

export type RecommendationStatus = 'pending' | 'applied' | 'resolved' | 'dismissed';

export type Recommendation = {
  id: string;
  aquariumId: string;
  ruleId: string;
  parameter: string;
  severity: 'warning' | 'critical';
  title: string;
  issueDetected: string;
  action: string;
  basis: string;
  preCheck: string;
  ruleStatus: 'draft' | 'approved';
  alertId: string | null;
  status: RecommendationStatus;
  createdAt: number;
  resolvedAt: number | null;
  resolvedBy: string | null;
};

export function mapRecommendation(id: string, data: Record<string, unknown>): Recommendation {
  const status = data.status;
  return {
    id,
    aquariumId: readString(data.aquariumId),
    ruleId: readString(data.ruleId),
    parameter: readString(data.parameter),
    severity: data.severity === 'critical' ? 'critical' : 'warning',
    title: readString(data.title, readString(data.ruleId)),
    issueDetected: readString(data.issueDetected),
    action: readString(data.action),
    basis: readString(data.basis),
    preCheck: readString(data.preCheck),
    ruleStatus: data.ruleStatus === 'approved' ? 'approved' : 'draft',
    alertId: typeof data.alertId === 'string' ? data.alertId : null,
    status: status === 'applied' || status === 'resolved' || status === 'dismissed' ? status : 'pending',
    createdAt: readNumber(data.createdAt) ?? 0,
    resolvedAt: readNumber(data.resolvedAt),
    resolvedBy: typeof data.resolvedBy === 'string' ? data.resolvedBy : null,
  };
}

export function subscribeToRecommendations(
  aquariumId: string,
  onChange: (items: Recommendation[]) => void,
  onError?: (error: Error) => void
) {
  if (!db) return noDb(onError);
  return onSnapshot(
    query(collection(db, 'recommendations'), where('aquariumId', '==', aquariumId), orderBy('createdAt', 'desc'), limit(50)),
    (snapshot) => onChange(snapshot.docs.map((item) => mapRecommendation(item.id, item.data()))),
    (error) => onError?.(error)
  );
}

/** Dismiss only. "Applied" goes through logMaintenance, which marks the recommendation applied. */
export async function dismissRecommendation(recommendationId: string) {
  const uid = auth?.currentUser?.uid;
  if (!uid || !db) throw new Error('You must be signed in.');
  await updateDoc(doc(db, 'recommendations', recommendationId), { status: 'dismissed', resolvedAt: Date.now(), resolvedBy: uid });
}

// ---- Alerts ------------------------------------------------------------------

export type AquariumAlert = {
  id: string;
  aquariumId: string;
  severity: 'warning' | 'critical';
  parameter: string;
  title: string;
  message: string;
  firstDetectedAt: number;
  lastDetectedAt: number;
  resolvedAt: number | null;
  isRead: boolean;
  occurrences: number;
  recommendationId: string | null;
  ruleId: string | null;
  sensorFault: boolean;
};

export function mapAlertRecord(id: string, data: Record<string, unknown>): AquariumAlert {
  const dedupKey = readString(data.dedupKey);
  const triggeredAt = toMillis(data.triggered_at) ?? 0;
  const resolved = data.status === 'resolved' || toMillis(data.resolved_at) !== null;
  return {
    id,
    aquariumId: readString(data.aquarium_id),
    severity: data.severity === 'critical' ? 'critical' : 'warning',
    parameter: readString(data.parameter),
    title: readString(data.type),
    message: readString(data.message),
    firstDetectedAt: triggeredAt,
    lastDetectedAt: toMillis(data.lastSeenAt) ?? triggeredAt,
    resolvedAt: resolved ? toMillis(data.resolved_at) ?? triggeredAt : null,
    isRead: data.isRead === true,
    occurrences: typeof data.occurrences === 'number' ? data.occurrences : 1,
    recommendationId: typeof data.recommendationId === 'string' ? data.recommendationId : null,
    ruleId: typeof data.ruleId === 'string' ? data.ruleId : null,
    sensorFault: dedupKey.includes(':sensor_fault:'),
  };
}

export function subscribeToAlertRecords(
  aquariumId: string,
  onChange: (alerts: AquariumAlert[]) => void,
  onError?: (error: Error) => void
) {
  if (!db) return noDb(onError);
  return onSnapshot(
    query(collection(db, 'alert_records'), where('aquarium_id', '==', aquariumId), orderBy('lastSeenAt', 'desc'), limit(50)),
    (snapshot) => onChange(snapshot.docs.map((item) => mapAlertRecord(item.id, item.data()))),
    (error) => onError?.(error)
  );
}

export async function markAlertRead(alertId: string) {
  if (!db) return;
  await updateDoc(doc(db, 'alert_records', alertId), { isRead: true });
}

// ---- Maintenance (FR20) ---------------------------------------------------------

export const MAINTENANCE_TYPES = [
  { id: 'water_change', label: 'Water change' },
  { id: 'filter_clean', label: 'Filter cleaning' },
  { id: 'tank_cleaning', label: 'Tank cleaning' },
  { id: 'feeding_adjustment', label: 'Feeding adjustment' },
  { id: 'equipment_check', label: 'Equipment check' },
  { id: 'other', label: 'Other' },
] as const;
export type MaintenanceType = (typeof MAINTENANCE_TYPES)[number]['id'];
export const CYCLE_RESET_WATER_CHANGE_PCT = 25;

export function maintenanceLabel(type: string) {
  return MAINTENANCE_TYPES.find((item) => item.id === type)?.label ?? (type === 'cleaning' ? 'Cleaning' : type);
}

/** Same suggestion as the web's LogMaintenanceModal; the user can change it. */
export function suggestedMaintenanceType(
  recommendation: Pick<Recommendation, 'ruleId' | 'parameter' | 'action'> | null
): MaintenanceType {
  if (!recommendation) return 'water_change';
  if (recommendation.ruleId.startsWith('cleaning_due')) return 'tank_cleaning';
  if (/filter/i.test(recommendation.ruleId) || recommendation.parameter === 'filter') return 'filter_clean';
  if (recommendation.parameter === 'equipment' || recommendation.parameter === 'power' || recommendation.parameter === 'device') return 'equipment_check';
  if (/water change/i.test(recommendation.action)) return 'water_change';
  return 'other';
}

export function resetsCleaningCycle(type: MaintenanceType, waterChangePercent: number) {
  return type === 'tank_cleaning' || (type === 'water_change' && waterChangePercent >= CYCLE_RESET_WATER_CHANGE_PCT);
}

export type MaintenanceEntry = {
  id: string;
  type: string;
  waterChangePercent: number | null;
  notes: string;
  performedAt: number;
  performedByName: string;
  performedByRole: string | null;
  recommendationId: string | null;
  ruleId: string | null;
  resetsCleaningCycle: boolean;
};

export type LogMaintenanceRequest = {
  aquariumId: string;
  type: MaintenanceType;
  waterChangePercent?: number | null;
  notes?: string;
  performedAt: number;
  recommendationId?: string | null;
};

export function logMaintenance(request: LogMaintenanceRequest) {
  return callFunction<{ id: string; resetsCleaningCycle: boolean; recommendationApplied: boolean }>(
    'logMaintenance',
    request as unknown as Record<string, unknown>
  );
}

export function subscribeToMaintenance(
  aquariumId: string,
  onChange: (entries: MaintenanceEntry[]) => void,
  onError?: (error: Error) => void
) {
  if (!db) return noDb(onError);
  return onSnapshot(
    query(collection(db, 'maintenance_actions'), where('aquariumId', '==', aquariumId), orderBy('performedAt', 'desc'), limit(100)),
    (snapshot) => onChange(snapshot.docs.map((item) => {
      const data = item.data();
      return {
        id: item.id,
        type: typeof data.type === 'string' ? data.type : String(data.actionType ?? 'other'),
        waterChangePercent: typeof data.waterChangePercent === 'number' ? data.waterChangePercent : null,
        notes: typeof data.notes === 'string' ? data.notes : '',
        performedAt: Number(data.performedAt ?? 0),
        performedByName: typeof data.performedByName === 'string' ? data.performedByName : 'Unknown',
        performedByRole: typeof data.performedByRole === 'string' ? data.performedByRole : null,
        recommendationId: typeof data.recommendationId === 'string' ? data.recommendationId : null,
        ruleId: typeof data.ruleId === 'string' ? data.ruleId : null,
        resetsCleaningCycle: data.resetsCleaningCycle === true || data.actionType === 'cleaning',
      };
    })),
    (error) => onError?.(error)
  );
}

// ---- Command log (FR19) ---------------------------------------------------------

export type CommandLogStatus = 'pending' | 'done' | 'failed' | 'no_response';
export type CommandLogEntry = {
  id: string;
  type: string;
  state: string | null;
  status: CommandLogStatus;
  source: 'app' | 'schedule';
  requestedByName: string;
  requestedAt: number;
  executedAt: number | null;
  error: string | null;
  lateAck: boolean;
};

export function subscribeToCommandLog(
  aquariumId: string,
  onChange: (entries: CommandLogEntry[]) => void,
  onError?: (error: Error) => void
) {
  if (!db) return noDb(onError);
  return onSnapshot(
    query(collection(db, 'command_logs'), where('aquariumId', '==', aquariumId), orderBy('requestedAt', 'desc'), limit(30)),
    (snapshot) => onChange(snapshot.docs.map((item) => {
      const data = item.data();
      const status = data.status;
      return {
        id: item.id,
        type: String(data.type ?? ''),
        state: typeof data.state === 'string' ? data.state : null,
        status: status === 'done' || status === 'failed' || status === 'no_response' ? status : 'pending',
        source: data.source === 'schedule' ? 'schedule' : 'app',
        requestedByName: String(data.requestedBy?.displayName ?? data.requestedBy?.uid ?? 'Unknown'),
        requestedAt: Number(data.requestedAt ?? 0),
        executedAt: typeof data.executedAt === 'number' ? data.executedAt : null,
        error: typeof data.error === 'string' ? data.error : null,
        lateAck: data.lateAck === true,
      };
    })),
    (error) => onError?.(error)
  );
}

export function commandLabel(type: string, state: string | null) {
  switch (type) {
    case 'feed_now': return 'Feed now';
    case 'set_light_state': return `Light ${state === 'On' ? 'on' : state === 'Off' ? 'off' : ''}`.trim();
    case 'set_filter_state': return `Filter ${state === 'Active' ? 'on' : state === 'Inactive' ? 'off' : ''}`.trim();
    case 'sync_control': return 'Schedule sync';
    default: return type;
  }
}
