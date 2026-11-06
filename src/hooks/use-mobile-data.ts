import { useCallback, useEffect, useMemo, useState } from 'react';
import { getTelemetryFreshness } from '@/utils/monitoringAssessmentCore';

import { useAuth } from '@/context/auth-context';
import {
  getAdminDirectory,
  getFirebaseErrorMessage,
  getOwnedAquariums,
  subscribeToAquariumTelemetry,
} from '@/services/firebase-service';
import type {
  Aquarium,
  AquariumDirectoryEntry,
  DeviceTelemetry,
  UserProfile,
} from '@/types/domain';

export function useMobileData(subscribeToTelemetry = true) {
  const { profile } = useAuth();
  const [aquariums, setAquariums] = useState<Aquarium[]>([]);
  const [directory, setDirectory] = useState<AquariumDirectoryEntry[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [telemetry, setTelemetry] = useState<Record<string, DeviceTelemetry | null>>({});
  const [telemetryReceivedAt, setTelemetryReceivedAt] = useState(() => Date.now());
  const [telemetryErrors, setTelemetryErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) return undefined;

    const clearTimer = setTimeout(() => {
      setAquariums([]);
      setDirectory([]);
      setUsers([]);
      setTelemetry({});
      setTelemetryErrors({});
      setError('');
      setLoading(false);
      setRefreshing(false);
    }, 0);

    return () => clearTimeout(clearTimer);
  }, [profile]);

  const load = useCallback(async (isRefresh = false) => {
    if (!profile) return;

    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');

      if (profile.role === 'Admin') {
        const data = await getAdminDirectory();
        setUsers(data.users);
        setDirectory(data.aquariums);
        setAquariums([]);
        setTelemetry({});
        setTelemetryErrors({});
      } else {
        const data = await getOwnedAquariums(profile.id);
        setAquariums(data);
        setDirectory([]);
        setUsers([]);
        if (data.length === 0) {
          setTelemetry({});
          setTelemetryErrors({});
        }
      }
    } catch (loadError) {
      setError(getFirebaseErrorMessage(loadError, 'Unable to load SmartAqua Pro data.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [profile]);

  useEffect(() => {
    const loadTimer = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(loadTimer);
  }, [load]);

  useEffect(() => {
    if (!subscribeToTelemetry || profile?.role !== 'User' || aquariums.length === 0) {
      return undefined;
    }

    const unsubscribers = aquariums.map((aquarium) =>
      subscribeToAquariumTelemetry(
        aquarium.id,
        (value) => {
          setTelemetryReceivedAt(Date.now());
          setTelemetry((current) => ({ ...current, [aquarium.id]: value }));
          setTelemetryErrors((current) => {
            const next = { ...current };
            delete next[aquarium.id];
            return next;
          });
        },
        (message) => {
          setTelemetry((current) => ({ ...current, [aquarium.id]: null }));
          setTelemetryErrors((current) => ({ ...current, [aquarium.id]: message }));
        }
      )
    );

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [aquariums, profile?.role, subscribeToTelemetry]);

  const aquariumCountByOwner = useMemo(() => {
    const result = new Map<string, number>();
    for (const aquarium of directory) {
      result.set(aquarium.ownerId, (result.get(aquarium.ownerId) || 0) + 1);
    }
    return result;
  }, [directory]);

  return {
    aquariums,
    aquariumCountByOwner,
    directory,
    error,
    loading,
    profile,
    refreshing,
    telemetry,
    telemetryReceivedAt,
    telemetryErrors,
    users,
    refresh: () => load(true),
  };
}

export function getTelemetryState(telemetry: DeviceTelemetry | null | undefined) {
  return getTelemetryFreshness(telemetry);
}

export function formatReading(value: number | undefined, suffix: string, decimals = 1) {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${value.toFixed(decimals)}${suffix}`
    : 'Not available';
}
