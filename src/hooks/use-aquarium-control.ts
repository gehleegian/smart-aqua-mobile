import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  getFirebaseErrorMessage,
  publishDeviceCommand,
  saveAutomationSettings,
  saveManualSystemStatus,
  subscribeToControlProfile,
  subscribeToAquariumTelemetry,
  syncDeviceControlProfile,
} from '@/services/firebase-service';
import type {
  Aquarium,
  AutomationSettings,
  DeviceTelemetry,
  ManualSystemStatus,
  SystemField,
  SystemMode,
} from '@/types/domain';
import {
  buildDeviceControlProfile,
  getAutomationSettings,
  getManualSystemStatus,
  getReportedManualStatus,
  manualActionTiming,
  prepareAutomationSettings,
} from '@/utils/aquarium-control';

type ActionLock = { activeUntil: number; cooldownUntil: number };

export function useAquariumControl(aquarium: Aquarium, onChanged: () => void) {
  const [mode, setMode] = useState<SystemMode>('manual');
  const [settings, setSettings] = useState(() => getAutomationSettings(aquarium));
  const [manualStatus, setManualStatus] = useState(() => getManualSystemStatus(aquarium));
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [locks, setLocks] = useState<Partial<Record<SystemField, ActionLock>>>({});
  const [now, setNow] = useState(() => Date.now());
  const [reportedTelemetry, setReportedTelemetry] = useState<DeviceTelemetry | null>(null);
  const effectiveManualStatus = useMemo(
    () => getReportedManualStatus(manualStatus, reportedTelemetry, now),
    [manualStatus, reportedTelemetry, now]
  );
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    return subscribeToControlProfile(
      aquarium.id,
      (profile) => {
        if (profile) setMode(profile.mode);
      },
      setError
    );
  }, [aquarium.id]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => subscribeToAquariumTelemetry(aquarium.id, setReportedTelemetry, (message) => {
    setReportedTelemetry(null);
    setError(message);
  }), [aquarium.id]);

  const syncProfile = useCallback(
    async (
      nextMode: SystemMode,
      nextSettings: AutomationSettings,
      nextManualStatus: ManualSystemStatus
    ) => {
      await syncDeviceControlProfile(
        aquarium.id,
        buildDeviceControlProfile(aquarium, nextMode, nextSettings, nextManualStatus)
      );
    },
    [aquarium]
  );

  const changeMode = async (nextMode: SystemMode) => {
    if (nextMode === mode || busyKey) return;
    const previousMode = mode;
    setBusyKey('mode');
    setError('');
    setMode(nextMode);

    try {
      await syncProfile(nextMode, settings, effectiveManualStatus);
    } catch (nextError) {
      setMode(previousMode);
      setError(getFirebaseErrorMessage(nextError, 'Unable to change control mode.'));
    } finally {
      setBusyKey('');
    }
  };

  const updateAutomation = async (nextSettings: AutomationSettings) => {
    if (nextSettings.enabled) {
      const prepared = prepareAutomationSettings(nextSettings);
      if (!prepared.settings) {
        setError(prepared.error);
        return false;
      }
    }
    const previousSettings = settings;
    setBusyKey('automation');
    setError('');
    setSettings(nextSettings);

    try {
      await saveAutomationSettings(aquarium.id, nextSettings);
      await syncProfile(mode, nextSettings, effectiveManualStatus);
      onChanged();
      return true;
    } catch (nextError) {
      setSettings(previousSettings);
      setError(getFirebaseErrorMessage(nextError, 'Unable to save automation settings.'));
      return false;
    } finally {
      setBusyKey('');
    }
  };

  const saveSchedule = async (draft: AutomationSettings) => {
    const prepared = prepareAutomationSettings(draft);
    if (!prepared.settings) {
      setError(prepared.error);
      return false;
    }
    return updateAutomation(prepared.settings);
  };

  const toggleAutomation = () =>
    updateAutomation({ ...settings, enabled: !settings.enabled });

  const startLock = (field: SystemField) => {
    const startedAt = Date.now();
    const timing = manualActionTiming[field];
    setNow(startedAt);
    setLocks((current) => ({
      ...current,
      [field]: {
        activeUntil: startedAt + timing.activeMs,
        cooldownUntil: startedAt + timing.activeMs + timing.cooldownMs,
      },
    }));
  };

  const resetFeederLater = (statusAfterCommand: ManualSystemStatus) => {
    setTimeout(() => {
      const inactiveStatus = { ...statusAfterCommand, feeder: 'Inactive' as const };
      void saveManualSystemStatus(aquarium.id, inactiveStatus)
        .then(() => {
          if (mountedRef.current) {
            setManualStatus(inactiveStatus);
            onChanged();
          }
        })
        .catch((nextError) => {
          if (mountedRef.current) {
            setError(getFirebaseErrorMessage(nextError, 'Unable to reset feeder status.'));
          }
        });
    }, manualActionTiming.feeder.activeMs);
  };

  const runManualAction = async (field: SystemField) => {
    const lock = locks[field];
    if (busyKey || (lock && lock.cooldownUntil > now)) return;

    const previousStatus = manualStatus;
    const nextStatus: ManualSystemStatus =
      field === 'feeder'
        ? { ...effectiveManualStatus, feeder: 'Active' }
        : field === 'light'
          ? { ...effectiveManualStatus, light: effectiveManualStatus.light === 'On' ? 'Off' : 'On' }
          : {
              ...effectiveManualStatus,
              filter: effectiveManualStatus.filter === 'Active' ? 'Inactive' : 'Active',
            };

    setBusyKey(field);
    setError('');
    setManualStatus(nextStatus);
    startLock(field);

    try {
      if (field === 'feeder') {
        await publishDeviceCommand({
          aquariumId: aquarium.id,
          type: 'feed_now',
          durationMs: manualActionTiming.feeder.activeMs,
        });
      } else {
        await publishDeviceCommand({
          aquariumId: aquarium.id,
          type: field === 'light' ? 'set_light_state' : 'set_filter_state',
          state: nextStatus[field],
        });
      }

      await saveManualSystemStatus(aquarium.id, nextStatus);
      await syncProfile(mode, settings, nextStatus);
      onChanged();

      if (field === 'feeder') resetFeederLater(nextStatus);
    } catch (nextError) {
      setManualStatus(previousStatus);
      setLocks((current) => ({ ...current, [field]: undefined }));
      setError(getFirebaseErrorMessage(nextError, 'Unable to send the device command.'));
    } finally {
      setBusyKey('');
    }
  };

  const actionDisplays = useMemo(() => {
    const makeDisplay = (field: SystemField) => {
      const lock = locks[field];
      const isBusy = busyKey === field;

      if (isBusy) {
        return { status: 'Sending command…', label: 'Working…', disabled: true };
      }
      if (lock && lock.cooldownUntil > now) {
        if (lock.activeUntil > now) {
          const seconds = Math.max(1, Math.ceil((lock.activeUntil - now) / 1000));
          return {
            status: field === 'feeder' ? `Feeding now (${seconds}s)` : `Applying (${seconds}s)`,
            label: field === 'feeder' ? 'Feeding…' : 'Applying…',
            disabled: true,
          };
        }
        const seconds = Math.max(1, Math.ceil((lock.cooldownUntil - now) / 1000));
        return { status: `Cooling down (${seconds}s)`, label: 'Please wait', disabled: true };
      }
      if (field === 'feeder') {
        return { status: 'Ready for one feeding cycle', label: 'Feed Now', disabled: Boolean(busyKey) };
      }
      if (field === 'light') {
        return {
          status: `Light is ${effectiveManualStatus.light}`,
          label: effectiveManualStatus.light === 'On' ? 'Turn Off' : 'Turn On',
          disabled: Boolean(busyKey),
        };
      }
      return {
        status: `Filter is ${effectiveManualStatus.filter}`,
        label: effectiveManualStatus.filter === 'Active' ? 'Stop' : 'Start',
        disabled: Boolean(busyKey),
      };
    };

    return {
      feeder: makeDisplay('feeder'),
      light: makeDisplay('light'),
      filter: makeDisplay('filter'),
    };
  }, [busyKey, locks, effectiveManualStatus, now]);

  return {
    actionDisplays,
    busy: Boolean(busyKey),
    changeMode,
    error,
    manualStatus: effectiveManualStatus,
    mode,
    runManualAction,
    saveSchedule,
    settings,
    toggleAutomation,
  };
}
