import type {
  Aquarium,
  AutomationSettings,
  DeviceControlProfile,
  DeviceTelemetry,
  ManualSystemStatus,
  SystemField,
  SystemMode,
} from '@/types/domain';
import { getDeviceTelemetryState } from './device-telemetry.ts';
import { validateSchedule } from './schedule.ts';

export function getReportedManualStatus(
  fallback: ManualSystemStatus,
  telemetry: DeviceTelemetry | null | undefined,
  now = Date.now()
): ManualSystemStatus {
  if (!telemetry || getDeviceTelemetryState(telemetry, now) !== 'live') return { ...fallback };
  return {
    ...fallback,
    light: telemetry.lightState === 'On' || telemetry.lightState === 'Off'
      ? telemetry.lightState : fallback.light,
    filter: telemetry.filterState === 'Active' || telemetry.filterState === 'Inactive'
      ? telemetry.filterState : fallback.filter,
  };
}

export const defaultAutomationSettings: AutomationSettings = {
  enabled: true,
  feedingTimes: ['08:00'],
  lightOnTime: '06:00',
  lightOffTime: '22:00',
  filtrationStartTime: '07:00',
  filtrationRuntimeHours: 8,
};

export const manualActionTiming: Record<
  SystemField,
  { activeMs: number; cooldownMs: number }
> = {
  feeder: { activeMs: 10_000, cooldownMs: 5_000 },
  light: { activeMs: 2_000, cooldownMs: 5_000 },
  filter: { activeMs: 3_000, cooldownMs: 10_000 },
};

export function getAutomationSettings(aquarium: Pick<Aquarium, 'automationSettings'>) {
  return {
    ...defaultAutomationSettings,
    ...(aquarium.automationSettings || {}),
  };
}

/** True when an owner has saved a schedule for this tank (no implied default schedule; web 61cf434). */
export function hasSavedSchedule(aquarium: Pick<Aquarium, 'automationSettings'> | null | undefined) {
  return Boolean(aquarium?.automationSettings);
}

/**
 * The schedule sent to the device's control profile. A tank with no saved
 * schedule sends automation OFF: the RTDB rules need well-formed times, so the
 * default times go along, but the device must not run them. Same as the web.
 */
export function deviceProfileSettings(
  aquarium: Pick<Aquarium, 'automationSettings'>,
  nextSettings?: AutomationSettings
): AutomationSettings {
  if (nextSettings) return nextSettings;
  return hasSavedSchedule(aquarium) ? getAutomationSettings(aquarium) : { ...defaultAutomationSettings, enabled: false };
}

export function getManualSystemStatus(
  aquarium: Pick<Aquarium, 'feeder' | 'light' | 'filter' | 'manualStatus'>
): ManualSystemStatus {
  return {
    feeder: aquarium.feeder,
    light: aquarium.light,
    filter: aquarium.filter,
    ...(aquarium.manualStatus || {}),
  };
}

export function prepareAutomationSettings(draft: AutomationSettings):
  | { settings: AutomationSettings; error: '' }
  | { settings: null; error: string } {
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  const feedingTimes = draft.feedingTimes.map((time) => time.trim()).filter(Boolean);
  const runtimeHours = Number(draft.filtrationRuntimeHours);
  const allTimes = [
    ...feedingTimes,
    draft.lightOnTime,
    draft.lightOffTime,
    draft.filtrationStartTime,
  ];

  if (feedingTimes.length === 0 || !draft.filtrationStartTime) {
    return { settings: null, error: 'Complete the feeding and filtration schedule.' };
  }

  if (allTimes.some((time) => !timePattern.test(time))) {
    return { settings: null, error: 'Enter every time in 24-hour HH:MM format.' };
  }
  if (draft.lightOnTime === draft.lightOffTime) {
    return { settings: null, error: 'Light On and Light Off must be different times.' };
  }

  if (!Number.isFinite(runtimeHours) || runtimeHours < 1 || runtimeHours > 24) {
    return { settings: null, error: 'Filtration runtime must be between 1 and 24 hours.' };
  }

  // The web's shared schedule rules: 30-minute feeding gaps, at most 8 feeds, Asia/Manila wall clock.
  const scheduleErrors = validateSchedule({ ...draft, feedingTimes, filtrationRuntimeHours: runtimeHours });
  if (scheduleErrors.length > 0) {
    return { settings: null, error: scheduleErrors[0] };
  }

  return {
    settings: { ...draft, feedingTimes, filtrationRuntimeHours: runtimeHours },
    error: '',
  };
}

export function buildDeviceControlProfile(
  aquarium: Pick<Aquarium, 'automationSettings' | 'feeder' | 'filter' | 'light' | 'manualStatus'>,
  mode: SystemMode,
  settings = deviceProfileSettings(aquarium),
  manualStatus = getManualSystemStatus(aquarium)
): DeviceControlProfile {
  return {
    mode,
    automationEnabled: settings.enabled,
    feedingTimes: settings.feedingTimes,
    lightOnTime: settings.lightOnTime,
    lightOffTime: settings.lightOffTime,
    filtrationStartTime: settings.filtrationStartTime,
    filtrationRuntimeHours: settings.filtrationRuntimeHours,
    manualLightState: manualStatus.light,
    manualFilterState: manualStatus.filter,
    updatedAt: Date.now(),
  };
}

export function formatAutomationTime(time: string) {
  if (!time) return 'Not set';
  const [hourText, minuteText] = time.split(':');
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return time;

  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(2026, 0, 1, hour, minute));
}
