import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Share, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { DisclosureCard } from '@/components/disclosure-card';
import { Badge, Button, Card, Choice, Field, formatDateTime, Loading, Message, Muted, Screen } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth-context';
import { useOrg } from '@/services/org-context';
import {
  createInvite,
  listOrgAquariums,
  listPendingInvites,
  listTeam,
  ownersRemainingWithout,
  refreshOrgContext,
  removeMember,
  revokeInvite,
  setMemberRole,
  updateCaretakerAssignments,
  type OrgAquariumOption,
  type PendingInvite,
  type TeamMember,
} from '@/services/org-service';
import { inviteLinks } from '@/utils/invite-link';

/** Owner-only team page (web parity): invite, members, tank assignments, co-owners, last-owner guard. */
export default function TeamScreen() {
  const { active } = useOrg();
  return <TeamContent key={active?.orgId ?? ''} />;
}

function TeamContent() {
  const theme = useTheme();
  const { user } = useAuth();
  const { active, isOwner } = useOrg();
  const orgId = active?.orgId ?? null;
  const [aquariums, setAquariums] = useState<OrgAquariumOption[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [email, setEmail] = useState('');
  const [inviteTanks, setInviteTanks] = useState<string[]>([]);
  const [lastInvite, setLastInvite] = useState<{ https: string; app: string } | null>(null);
  const [editingUid, setEditingUid] = useState('');
  const [editTanks, setEditTanks] = useState<string[]>([]);

  const load = useCallback(async () => {
    if (!orgId || !isOwner) return;
    setError('');
    try {
      const tanks = await listOrgAquariums(orgId);
      const [team, pending] = await Promise.all([listTeam(orgId, tanks), listPendingInvites(orgId)]);
      setAquariums(tanks);
      setMembers(team);
      setInvites(pending);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'The team could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [isOwner, orgId]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load]);

  const run = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      await load();
      if (user) await refreshOrgContext(user.uid);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Something went wrong.');
    } finally {
      setBusy('');
    }
  };

  if (!active) return <Screen title="Team" tabInset><Muted>Join or create an organization first.</Muted></Screen>;
  if (!isOwner) {
    return (
      <Screen title="Team" eyebrow={active.org.name.toUpperCase()} tabInset>
        <Card><Muted>Only owners manage the team. You are a caretaker in {active.org.name}.</Muted></Card>
      </Screen>
    );
  }

  const tankName = (id: string) => aquariums.find((tank) => tank.id === id)?.name ?? id;
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);

  const sendInvite = () => run('invite', async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error('Enter the caretaker’s email address.');
    if (inviteTanks.length === 0) throw new Error('Choose at least one tank for the caretaker.');
    setLastInvite(null);
    const result = await createInvite({ orgId: active.orgId, email: email.trim().toLowerCase(), aquariumIds: inviteTanks });
    const links = inviteLinks(result.path, result.token);
    setLastInvite(links);
    setEmail('');
    setInviteTanks([]);
    await Share.share({
      message: `You're invited to help look after aquariums in ${active.org.name} on SmartAqua Pro.\n\nOpen in the app: ${links.app}\nOr on the web: ${links.https}\n\nThe link expires in 48 hours and only works for ${email.trim().toLowerCase()}.`,
    }).catch(() => undefined);
  }, 'Invite created. It expires in 48 hours.');

  const confirm = (title: string, message: string, onYes: () => void) =>
    Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Continue', style: 'destructive', onPress: onYes }]);

  return (
    <Screen title="Team" eyebrow={active.org.name.toUpperCase()} tabInset onRefresh={() => void load()} refreshing={loading}>
      <Message text={error} tone="danger" />
      <Message text={notice} tone="success" />

      <DisclosureCard key={`invite:${orgId}`} title="Invite a caretaker" summary="Share access to selected aquariums" icon="team">
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="caretaker@example.com" />
        <ThemedText type="smallBold">Tanks they can look after</ThemedText>
        <TankPicker aquariums={aquariums} selected={inviteTanks} onToggle={(id) => setInviteTanks((list) => toggle(list, id))} />
        <Button label="Create and share invite" busy={busy === 'invite'} onPress={() => void sendInvite()} />
        {lastInvite ? (
          <View style={styles.gap}>
            <Muted>Latest invite link:</Muted>
            <ThemedText type="small" selectable>{lastInvite.https}</ThemedText>
            <View style={styles.buttonRow}>
              <View style={styles.flexOne}><Button label="Copy link" variant="secondary" compact onPress={() => void Clipboard.setStringAsync(lastInvite.https).then(() => setNotice('Link copied.'))} /></View>
              <View style={styles.flexOne}><Button label="Share again" variant="secondary" compact onPress={() => void Share.share({ message: `${lastInvite.app}\n${lastInvite.https}` })} /></View>
            </View>
          </View>
        ) : null}
      </DisclosureCard>

      <Card title="Members">
        {loading ? <Loading label="Loading team…" /> : null}
        {members.map((member) => {
          const isSelf = member.uid === user?.uid;
          const lastOwner = member.role === 'owner' && ownersRemainingWithout(members, member.uid) === 0;
          return (
            <View key={member.uid} style={[styles.member, { borderTopColor: theme.border }]}>
              <View style={styles.rowBetween}>
                <View style={styles.flexOne}>
                  <ThemedText type="smallBold">{member.displayName}{isSelf ? ' (you)' : ''}</ThemedText>
                  <Muted>{member.email ?? 'No email'}</Muted>
                </View>
                <Badge label={member.role === 'owner' ? 'Owner' : 'Caretaker'} tone={member.role === 'owner' ? 'info' : 'neutral'} />
              </View>
              {member.role === 'caretaker' ? (
                <Muted>Tanks: {member.aquariumIds.length ? member.aquariumIds.map(tankName).join(', ') : 'none assigned'}</Muted>
              ) : null}
              <DisclosureCard title="Manage access" summary={member.role === 'owner' ? 'Role and membership' : 'Aquarium assignments and role'} inset>
              {editingUid === member.uid ? (
                <View style={styles.gap}>
                  <TankPicker aquariums={aquariums} selected={editTanks} onToggle={(id) => setEditTanks((list) => toggle(list, id))} />
                  <View style={styles.buttonRow}>
                    <View style={styles.flexOne}>
                      <Button label="Save tanks" compact busy={busy === `assign-${member.uid}`} onPress={() => void run(`assign-${member.uid}`, async () => {
                        await updateCaretakerAssignments(active.orgId, member.uid, editTanks);
                        setEditingUid('');
                      }, 'Tank assignments saved.')} />
                    </View>
                    <View style={styles.flexOne}><Button label="Cancel" variant="ghost" compact onPress={() => setEditingUid('')} /></View>
                  </View>
                </View>
              ) : (
                <View style={styles.buttonRow}>
                  {member.role === 'caretaker' ? (
                    <View style={styles.flexOne}><Button label="Edit tanks" variant="secondary" compact onPress={() => { setEditingUid(member.uid); setEditTanks(member.aquariumIds); }} /></View>
                  ) : null}
                  <View style={styles.flexOne}>
                    <Button
                      label={member.role === 'owner' ? 'Make caretaker' : 'Make co-owner'}
                      variant="secondary"
                      compact
                      disabled={lastOwner}
                      busy={busy === `role-${member.uid}`}
                      onPress={() => confirm(
                        member.role === 'owner' ? 'Demote to caretaker?' : 'Promote to co-owner?',
                        member.role === 'owner'
                          ? `${member.displayName} will lose owner rights in ${active.org.name}.`
                          : `${member.displayName} will be able to manage every tank, the team and settings.`,
                        () => void run(`role-${member.uid}`, () => setMemberRole(active.orgId, member.uid, member.role === 'owner' ? 'caretaker' : 'owner'), 'Role updated.')
                      )}
                    />
                  </View>
                  {!isSelf ? (
                    <View style={styles.flexOne}>
                      <Button
                        label="Remove"
                        variant="danger"
                        compact
                        disabled={lastOwner}
                        busy={busy === `remove-${member.uid}`}
                        onPress={() => confirm('Remove member?', `${member.displayName} will lose access to ${active.org.name}.`, () =>
                          void run(`remove-${member.uid}`, () => removeMember(active.orgId, member.uid), 'Member removed.'))}
                      />
                    </View>
                  ) : null}
                </View>
              )}
              {lastOwner ? <Muted>The last owner cannot be removed or demoted. Promote someone else first.</Muted> : null}
              </DisclosureCard>
            </View>
          );
        })}
      </Card>

      <DisclosureCard key={`pending:${orgId}`} title="Pending invites" summary={`${invites.length} waiting for acceptance`} icon="team">
        {invites.length === 0 ? <Muted>No pending invites.</Muted> : null}
        {invites.map((invite) => (
          <View key={invite.id} style={[styles.member, { borderTopColor: theme.border }]}>
            <ThemedText type="smallBold">{invite.email}</ThemedText>
            <Muted>Tanks: {invite.aquariumIds.map(tankName).join(', ')} · expires {formatDateTime(invite.expiresAt)}</Muted>
            <Button label="Revoke" variant="secondary" compact busy={busy === `revoke-${invite.id}`} onPress={() => void run(`revoke-${invite.id}`, () => revokeInvite(invite.id), 'Invite revoked.')} />
          </View>
        ))}
      </DisclosureCard>
    </Screen>
  );
}

function TankPicker({ aquariums, selected, onToggle }: { aquariums: OrgAquariumOption[]; selected: string[]; onToggle: (id: string) => void }) {
  if (aquariums.length === 0) return <Muted>No tanks in this organization yet.</Muted>;
  return (
    <View style={styles.picker}>
      {aquariums.map((tank) => (
        <Choice
          key={tank.id}
          options={[{ value: tank.id, label: `${selected.includes(tank.id) ? '☑' : '☐'} ${tank.name}` }]}
          value={selected.includes(tank.id) ? tank.id : ''}
          onChange={() => onToggle(tank.id)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  member: { gap: 10, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  flexOne: { flex: 1 },
  buttonRow: { gap: Spacing.two },
  gap: { gap: Spacing.two },
  picker: { gap: Spacing.one },
});
