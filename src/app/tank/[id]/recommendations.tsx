import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { RecommendationsPanel } from '@/components/condition';
import { Loading, Message, Screen } from '@/components/ui';
import { useMobileData } from '@/hooks/use-mobile-data';
import { useAquariumEngineStates, useRuleConfig } from '@/services/rule-config-service';
import { assessTelemetry, getTelemetryDisplay } from '@/utils/monitoring-assessment';
import { getEffectiveThresholds } from '@/utils/condition-assessment';

export default function RecommendationsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useMobileData();
  const config = useRuleConfig(data.profile?.role !== 'Admin');
  const tank = data.aquariums.find(item => item.id === id);
  const states = useAquariumEngineStates(tank ? [tank.id] : []);
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer); }, []);
  if (data.loading) return <Screen title="Recommendations" back><Loading label="Loading recommendations…" /></Screen>;
  if (!tank) return <Screen title="Recommendations" back><Message text="This aquarium is not assigned to you in the active organization." tone="warning" /></Screen>;
  const display = getTelemetryDisplay(data.telemetry[tank.id], null, now);
  const assessment = assessTelemetry(tank, display.telemetry, display.source, now, config, states[tank.id] ?? null);
  const thresholds = getEffectiveThresholds(tank as unknown as Record<string, unknown>, config);
  return <Screen title="Recommendations" eyebrow={tank.name} back onRefresh={data.refresh} refreshing={data.refreshing}>
    <RecommendationsPanel key={tank.id} aquariumId={tank.id} aquariumName={tank.name} assessment={assessment} thresholds={thresholds} rules={config.rules} />
  </Screen>;
}
