import { useState } from 'react';

import { AlertList } from '@/components/alert-list';
import { Card, Choice, Loading, Message, Muted, Screen } from '@/components/ui';
import { useMobileData } from '@/hooks/use-mobile-data';

export default function AlertsScreen() {
  const data = useMobileData(false);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const isAdmin = data.profile?.role === 'Admin';
  return (
    <Screen title="Alerts" eyebrow="ALL ASSIGNED TANKS" tabInset onRefresh={data.refresh} refreshing={data.refreshing}>
      <Message text={data.error} tone="danger" />
      {isAdmin ? <Muted>Alerts belong to organizations; the platform administrator does not receive them.</Muted> : (
        <>
          <Choice options={[{ value: 'open', label: 'Open' }, { value: 'all', label: 'All' }]} value={filter} onChange={setFilter} />
          <Card>
            {data.loading ? <Loading label="Loading alerts…" /> : <AlertList aquariums={data.aquariums} showResolved={filter === 'all'} />}
          </Card>
          <Muted>Alerts are raised, deduplicated and resolved by the server rules engine. Tap one to open its tank.</Muted>
        </>
      )}
    </Screen>
  );
}
