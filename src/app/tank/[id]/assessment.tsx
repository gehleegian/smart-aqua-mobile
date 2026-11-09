import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ConditionPanel } from '@/components/condition';
import { Loading, Message, Muted, Screen } from '@/components/ui';
import { useMobileData } from '@/hooks/use-mobile-data';
import { useAquariumEngineStates, useRuleConfig } from '@/services/rule-config-service';
import { getCustomThresholdKeys, getEffectiveThresholds } from '@/utils/condition-assessment';
import { assessTelemetry, getTelemetryDisplay } from '@/utils/monitoring-assessment';

/** Read-only, aquarium-scoped counterpart of the web Assessment page. */
export default function AssessmentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useMobileData();
  const rules = useRuleConfig();
  const states = useAquariumEngineStates(id ? [id] : []);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer); }, []);
  const aquarium = data.aquariums.find((item) => item.id === id);
  const receivedNow = Math.max(now, data.telemetryReceivedAt);
  const display = getTelemetryDisplay(id ? data.telemetry[id] : undefined, null, receivedNow);
  const assessment = useMemo(() => aquarium ? assessTelemetry(aquarium, display.telemetry, display.source, receivedNow, rules, states[id] ?? null) : null,
    [aquarium, display.source, display.telemetry, id, receivedNow, rules, states]);
  const record = aquarium as unknown as Record<string, unknown> | undefined;
  const custom = record ? getCustomThresholdKeys(getEffectiveThresholds(record, rules), record, rules) : [];
  return <Screen title="Assessment" eyebrow={aquarium?.name} back onRefresh={data.refresh} refreshing={data.refreshing}>
    <Message text={data.error} tone="danger" />
    {data.loading ? <Loading label="Loading assessment…" /> : !aquarium || !assessment ? (
      <Message text="This aquarium is not in your active organization, or you are not assigned to it." tone="warning" />
    ) : <>
      <Muted>Rule-based guidance for this aquarium. Review recommendations before taking maintenance actions.</Muted>
      <ConditionPanel assessment={assessment} customKeys={custom}
        turbidityState={display.telemetry?.turbidityState === 'Clear' || display.telemetry?.turbidityState === 'Cloudy' ? display.telemetry.turbidityState : undefined} />
    </>}
  </Screen>;
}
