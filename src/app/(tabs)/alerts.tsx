import { useState } from 'react';

import { AlertList } from '@/components/alert-list';
import { Card, Choice, Loading, Message, Muted, Screen } from '@/components/ui';
import { useMobileData } from '@/hooks/use-mobile-data';

export default function AlertsScreen() {
  const data = useMobileData(false);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const isAdmin = data.profile?.role === 'Admin';
  return (
    <Screen title="Alerts" eyebrow="Stay up to date" tabInset onRefresh={data.refresh} refreshing={data.refreshing}>
      <Message text={data.error} tone="danger" />
      {isAdmin ? <Muted>Alerts belong to organizations; the platform administrator does not receive them.</Muted> : (
        <>
          <Choice options={[{ value: 'open', label: 'Open' }, { value: 'all', label: 'All' }]} value={filter} onChange={setFilter} />
          <Card title="My alerts">
            {data.loading ? <Loading label="Loading alerts…" /> : <AlertList aquariums={data.aquariums} showResolved={filter === 'all'} />}
          </Card>
          <Muted>Tap an alert for details. Repeated readings are grouped into the same alert.</Muted>
        </>
      )}
    </Screen>
  );
}
