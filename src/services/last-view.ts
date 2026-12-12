import AsyncStorage from '@react-native-async-storage/async-storage';

export function safeView(path: string, admin = false) {
  if (['/dashboard', '/inbox', '/settings', ...(admin ? ['/device-inventory'] : ['/alerts', '/team'])].includes(path)) return path;
  return !admin && /^\/tank\/[A-Za-z0-9_-]{1,128}(?:\/(?:assessment|history|reports|recommendations))?$/.test(path) ? path : null;
}
export async function readView(scope: string, admin = false) {
  const path = await AsyncStorage.getItem(`smartAquaLastView:${scope}`).catch(() => null);
  return path ? safeView(path, admin) : null;
}
export async function saveView(scope: string, path: string, admin = false) {
  if (safeView(path, admin)) await AsyncStorage.setItem(`smartAquaLastView:${scope}`, path).catch(() => undefined);
}
export async function readReportSelection(scope: string) {
  return await AsyncStorage.getItem(`smartAquaReport:${scope}`).catch(() => null);
}
export async function saveReportSelection(scope: string, id: string) {
  await AsyncStorage.setItem(`smartAquaReport:${scope}`, id).catch(() => undefined);
}

export function resolveSelectedReport<T extends { id: string }>(items: T[], currentId?: string | null, savedId?: string | null, generatedId?: string) {
  return items.find(item => item.id === (generatedId ?? currentId ?? savedId)) ?? items[0] ?? null;
}
