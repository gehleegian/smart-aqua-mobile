import { StyleSheet, View } from 'react-native';

import { Badge, Choice } from '@/components/ui';
import { useOrg } from '@/services/org-context';

export function RoleBadge() {
  const { role } = useOrg();
  if (!role) return null;
  return <Badge label={role === 'owner' ? 'Owner' : 'Caretaker'} tone={role === 'owner' ? 'info' : 'neutral'} />;
}

/** Shown only when the user belongs to more than one organization. */
export function OrgSwitcher() {
  const { memberships, active, switchOrg } = useOrg();
  if (memberships.length < 2 || !active) return null;
  return (
    <View style={styles.wrap} accessibilityLabel="Organization">
      <Choice
        options={memberships.map((item) => ({ value: item.orgId, label: `${item.org.name} · ${item.role === 'owner' ? 'Owner' : 'Caretaker'}` }))}
        value={active.orgId}
        onChange={switchOrg}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: 6 } });
