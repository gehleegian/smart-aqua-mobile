import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Card, Muted } from '@/components/ui';
import type { useMobileData } from '@/hooks/use-mobile-data';

/** Gian's administrator view: account and aquarium ownership records only (no readings or controls). */
export function AdminDirectory({ data }: { data: ReturnType<typeof useMobileData> }) {
  if (data.users.length === 0) return <Muted>No registered accounts were found.</Muted>;
  return (
    <View style={styles.list}>
      <Muted>The rules editor and organization admin stay on the web dashboard.</Muted>
      {data.users.map((user) => {
        const owned = data.directory.filter((aquarium) => aquarium.ownerId === user.id);
        return (
          <Card key={user.id} title={user.name} right={<Badge label={user.role === 'User' ? 'User/Caretaker' : 'Admin'} tone="info" />}>
            <Muted>{user.email}</Muted>
            <Muted>{owned.length} registered aquarium{owned.length === 1 ? '' : 's'}</Muted>
            {owned.map((aquarium) => (
              <View key={aquarium.id} style={styles.item}>
                <ThemedText type="smallBold">{aquarium.name}</ThemedText>
                <Muted>{aquarium.tankType || 'Tank type not recorded'} - {aquarium.species.join(', ') || 'Species not recorded'}</Muted>
                <Muted>
                  {aquarium.fishCount ?? 'Quantity not recorded'} fish - {aquarium.workingWaterVolumeLiters !== undefined ? `${aquarium.workingWaterVolumeLiters} L` : 'Volume not recorded'}
                </Muted>
              </View>
            ))}
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  item: { gap: 2, paddingTop: 6 },
});
