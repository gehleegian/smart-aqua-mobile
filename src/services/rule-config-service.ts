import { collection, doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';

import { db } from '@/firebase';
import {
  emptyRuleConfig,
  readAquariumEngineState,
  type AquariumEngineState,
  type RuleConfigSnapshot,
} from '@/utils/condition-assessment';
import { normalizeRuleConfig, normalizeSpeciesConfig, type RuleConfig, type SpeciesConfig } from '@/utils/monitoringAssessmentCore';

// Thresholds and IF-THEN rules are data: Firestore `species` and `rules`,
// written by the web repo's seed script or a platform admin. Same source as
// the web's ruleConfigService.ts; the app never hard-codes them.
export function subscribeToRuleConfig(onChange: (snapshot: RuleConfigSnapshot) => void) {
  if (!db) {
    onChange({ ...emptyRuleConfig, error: 'Firebase is not configured.' });
    return () => undefined;
  }
  let speciesById: Record<string, SpeciesConfig> | null = null;
  let rules: RuleConfig[] | null = null;
  let error = '';
  const emit = () => onChange({
    speciesById: speciesById ?? {},
    rules: rules ?? [],
    loaded: speciesById !== null && rules !== null,
    error,
  });
  const fail = (label: string) => (subscriptionError: Error) => {
    error = `Could not load ${label}: ${subscriptionError.message}`;
    emit();
  };
  const unsubscribeSpecies = onSnapshot(collection(db, 'species'), (snapshot) => {
    speciesById = {};
    for (const item of snapshot.docs) {
      const config = normalizeSpeciesConfig(item.id, item.data());
      if (config) speciesById[item.id] = config;
    }
    emit();
  }, fail('species thresholds'));
  const unsubscribeRules = onSnapshot(collection(db, 'rules'), (snapshot) => {
    rules = snapshot.docs.flatMap((item) => {
      const rule = normalizeRuleConfig(item.id, item.data());
      return rule ? [rule] : [];
    });
    emit();
  }, fail('rules'));
  return () => {
    unsubscribeSpecies();
    unsubscribeRules();
  };
}

/** The ingest function writes `condition`, `cleaning` and `bioloadLevel` on the aquarium doc. */
export function subscribeToAquariumEngineState(aquariumId: string, onChange: (state: AquariumEngineState) => void) {
  if (!db) return () => undefined;
  return onSnapshot(
    doc(db, 'aquariums', aquariumId),
    (snapshot) => onChange(readAquariumEngineState(snapshot.data())),
    () => undefined
  );
}

export function useRuleConfig(enabled = true): RuleConfigSnapshot {
  const [config, setConfig] = useState<RuleConfigSnapshot>(emptyRuleConfig);
  useEffect(() => (enabled ? subscribeToRuleConfig(setConfig) : undefined), [enabled]);
  return config;
}

export function useAquariumEngineStates(aquariumIds: string[]): Record<string, AquariumEngineState> {
  const key = useMemo(() => JSON.stringify([...new Set(aquariumIds)].sort()), [aquariumIds]);
  const [states, setStates] = useState<Record<string, AquariumEngineState>>({});
  useEffect(() => {
    const ids = JSON.parse(key) as string[];
    const unsubscribers = ids.map((id) =>
      subscribeToAquariumEngineState(id, (state) => setStates((prev) => ({ ...prev, [id]: state })))
    );
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [key]);
  return states;
}
