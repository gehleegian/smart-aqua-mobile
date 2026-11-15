import { useEffect, useState } from 'react';
import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Choice, Field, Loading, Message, Muted, Row, Screen } from '@/components/ui';
import { useAuth } from '@/context/auth-context';
import { subscribeToDeviceInventory, type DeviceInventorySnapshot } from '@/services/device-inventory-service';
import { inventoryEquipmentStatuses, inventorySensorStatuses, inventoryStatus } from '@/utils/deviceInventory';

export default function DeviceInventoryScreen() {
  const { profile, user, emailAccessAllowed } = useAuth();
  const allowed = profile?.role === 'Admin' && emailAccessAllowed;
  const [snapshot, setSnapshot] = useState<DeviceInventorySnapshot | null>(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (!allowed) return;
    return subscribeToDeviceInventory(next => { setSnapshot(next); setError(''); }, err => { setSnapshot(null); setError(err.message); });
  }, [allowed, user?.uid]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer); }, []);
  if (!allowed) return <Screen title="Device inventory" back><Message text="Administrator access is required." tone="warning" /></Screen>;
  const clock = Math.max(now, snapshot?.observedAt ?? now) + (snapshot?.clockOffset ?? 0);
  const rows = (snapshot?.rows ?? []).map(device => ({ device, status: inventoryStatus(device, snapshot?.telemetry[device.aquariumId], snapshot?.connected ?? false, clock, snapshot?.errors[device.aquariumId]) }));
  const query = search.trim().toLowerCase();
  const filtered = rows.filter(({ device, status }) => (filter === 'All' || status === filter) && `${device.id} ${device.aquariumName} ${device.ownerName} ${device.ownerEmail}`.toLowerCase().includes(query));
  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(page, pages);
  return <Screen title="Device inventory" back>
    <Message text={error} tone="danger" />
    {!snapshot && !error ? <Loading label="Loading inventory…" /> : null}
    <Muted>{rows.length} devices · {rows.filter(row => row.status === 'Online').length} online. Read-only status, not physical power verification.</Muted>
    <Field label="Search devices, aquariums or owners" value={search} onChangeText={value => { setSearch(value); setPage(1); }} />
    <Choice options={['All', 'Online', 'Offline', 'Unavailable', 'Not reporting', 'Unassigned'].map(value => ({ value, label: value }))} value={filter} onChange={value => { setFilter(value); setPage(1); }} />
    {filtered.slice((currentPage - 1) * 10, currentPage * 10).map(({ device, status }, index) => {
      const signals = inventorySensorStatuses(device, snapshot?.telemetry[device.aquariumId], snapshot?.connected ?? false, clock, snapshot?.errors[device.aquariumId]);
      const equipment = inventoryEquipmentStatuses(device, snapshot?.telemetry[device.aquariumId], snapshot?.connected ?? false, clock, snapshot?.errors[device.aquariumId]);
      return <Card key={device.id} title={`${(currentPage - 1) * 10 + index + 1}. ${device.id}`} right={<Badge label={status} tone={status === 'Online' ? 'success' : 'neutral'} />}>
        <Row label="Aquarium" value={device.aquariumName || 'Unassigned'} />
        <Row label="Owner" value={device.ownerName} />
        {device.ownerEmail ? <Muted>{device.ownerEmail}</Muted> : null}
        <Row label="Physical sensors" value={device.sensors ? String(device.sensors.reduce((sum, sensor) => sum + sensor.count, 0)) : 'Not confirmed'} />
        <Row label="Equipment" value={device.equipment?.join(', ') || 'Not confirmed'} />
        {signals.map(sensor => <Card key={sensor.type} title={`${sensor.label}${sensor.count !== null ? ` × ${sensor.count}` : ''}`} right={<Badge label={sensor.status} tone={sensor.status === 'Fault' ? 'warning' : sensor.status === 'Reporting' ? 'success' : 'neutral'} />}>
          <Muted>{sensor.reason}</Muted>
        </Card>)}
        {!signals.length ? <Muted>No sensor diagnostics available.</Muted> : null}
        {equipment.length ? <Card title="Equipment status">
          {equipment.map(item => <Row key={item.type} label={item.label} value={item.status} />)}
          <Muted>Device-reported relay state, not verified physical operation. Unknown when telemetry is missing or stale.</Muted>
        </Card> : null}
      </Card>;
    })}
    {snapshot && !filtered.length ? <Muted>No matching devices.</Muted> : null}
    <ThemedText type="small">Page {currentPage} of {pages} · {filtered.length} matching devices</ThemedText>
    <Button label="Previous" variant="secondary" disabled={currentPage <= 1} onPress={() => setPage(currentPage - 1)} />
    <Button label="Next" variant="secondary" disabled={currentPage >= pages} onPress={() => setPage(currentPage + 1)} />
  </Screen>;
}
