import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/context/auth-context';
import {
  getAdminDirectory,
  getFirebaseErrorMessage,
  subscribeToAquariumTelemetry,
  subscribeToOrgAquariums,
} from '@/services/firebase-service';
import { useOrg } from '@/services/org-context';
import type {
  Aquarium,
  AquariumDirectoryEntry,
  DeviceTelemetry,
  UserProfile,
} from '@/types/domain';
import { getDeviceTelemetryState } from '@/utils/device-telemetry';

/**
 * Tanks of the active organization (owner: all, caretaker: assigned only),
 * their live RTDB telemetry, and the admin directory for platform admins.
 */
export function useMobileData(subscribeToTelemetry = true) {
  const { profile, user } = useAuth();
  const org = useOrg();
  const [aquariums, setAquariums] = useState<Aquarium[]>([]);
  const [aquariumsLoaded, setAquariumsLoaded] = useState(false);
  const [aquariumScope, setAquariumScope] = useState('');
  const [directory, setDirectory] = useState<AquariumDirectoryEntry[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [telemetry, setTelemetry] = useState<Record<string, DeviceTelemetry | null>>({});
  const [telemetryReceivedAt, setTelemetryReceivedAt] = useState(() => Date.now());
  const [telemetryErrors, setTelemetryErrors] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');

  const isAdmin = profile?.role === 'Admin';
  const uid = user?.uid ?? null;
  const orgId = org.active?.orgId ?? null;
  const role = org.role;
  const scope = `${uid}:${orgId}:${role}`;
  const visibleAquariums = aquariumScope === scope ? aquariums : [];

  // Platform admin: directory only (no live readings or controls), as before.
  const loadDirectory = useCallback(async () => {
    try {
      const data = await getAdminDirectory();
      setUsers(data.users);
      setDirectory(data.aquariums);
      setError('');
    } catch (loadError) {
      setError(getFirebaseErrorMessage(loadError, 'Unable to load SmartAqua Pro data.'));
    } finally {
      setRefreshing(false);
      setAquariumsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!profile || !isAdmin) return undefined;
    const timer = setTimeout(() => void loadDirectory(), 0);
    return () => clearTimeout(timer);
  }, [isAdmin, loadDirectory, profile, refreshKey]);

  useEffect(() => {
    if (!profile || isAdmin || !uid || !org.loaded) return undefined;
    let active = true;
    const stop = subscribeToOrgAquariums(
      { uid, orgId, role },
      (next) => {
        if (!active) return;
        setAquariums(next);
        setAquariumScope(scope);
        setAquariumsLoaded(true);
        setRefreshing(false);
        setError('');
      },
      (message) => {
        if (!active) return;
        setAquariums([]);
        setAquariumScope(scope);
        setError(message);
        setAquariumsLoaded(true);
        setRefreshing(false);
      }
    );
    return () => { active = false; stop(); };
  }, [isAdmin, org.loaded, orgId, profile, refreshKey, role, uid, scope]);

  const aquariumIdsKey = visibleAquariums.map((aquarium) => aquarium.id).join('|');
  useEffect(() => {
    if (!subscribeToTelemetry || !profile || isAdmin || !aquariumIdsKey) return undefined;
    const unsubscribers = aquariumIdsKey.split('|').map((aquariumId) =>
      subscribeToAquariumTelemetry(
        aquariumId,
        (value) => {
          setTelemetryReceivedAt(Date.now());
          setTelemetry((current) => ({ ...current, [aquariumId]: value }));
          setTelemetryErrors((current) => {
            const next = { ...current };
            delete next[aquariumId];
            return next;
          });
        },
        (message) => {
          setTelemetry((current) => ({ ...current, [aquariumId]: null }));
          setTelemetryErrors((current) => ({ ...current, [aquariumId]: message }));
        }
      )
    );
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [aquariumIdsKey, isAdmin, profile, subscribeToTelemetry]);

  const aquariumCountByOwner = useMemo(() => {
    const result = new Map<string, number>();
    for (const aquarium of directory) result.set(aquarium.ownerId, (result.get(aquarium.ownerId) || 0) + 1);
    return result;
  }, [directory]);

  return {
    aquariums: visibleAquariums,
    aquariumCountByOwner,
    directory,
    error,
    loading: Boolean(profile) && (isAdmin ? !aquariumsLoaded : !org.loaded || aquariumScope !== scope),
    profile,
    refreshing,
    telemetry,
    telemetryReceivedAt,
    telemetryErrors,
    users,
    refresh: () => {
      setRefreshing(true);
      setRefreshKey((key) => key + 1);
    },
  };
}

export function getTelemetryState(telemetry: DeviceTelemetry | null | undefined) {
  return getDeviceTelemetryState(telemetry);
}

export function formatReading(value: number | undefined | null, suffix: string, decimals = 1) {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${value.toFixed(decimals)}${suffix}`
    : 'Not available';
}
