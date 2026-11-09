export const INITIAL_VISIBLE_ALERTS = 5;
const DAY_MS = 86400000;

/** Same UTC+8 last-seen date as the web's My Alerts filter. No database query. */
export function alertDateKey(epoch: number) {
  if (!Number.isFinite(epoch) || epoch <= 0) return '';
  const date = new Date(epoch + 8 * 3600000);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : '';
}

export function filterAlertsByDate<T extends { lastDetectedAt: number }>(alerts: T[], date: string): T[] {
  return date ? alerts.filter((alert) => alertDateKey(alert.lastDetectedAt) === date) : alerts;
}

export function calendarDays(month: string) {
  const first = new Date(`${month}-01T00:00:00Z`);
  if (!Number.isFinite(first.getTime())) return [];
  const start = first.getTime() - first.getUTCDay() * DAY_MS;
  return Array.from({ length: 42 }, (_, index) => new Date(start + index * DAY_MS).toISOString().slice(0, 10));
}

export function shiftCalendarMonth(month: string, step: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + step);
  return date.toISOString().slice(0, 7);
}

export function displayAlertDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
}
