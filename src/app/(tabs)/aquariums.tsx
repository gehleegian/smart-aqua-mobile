import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AquariumControlPanel } from '@/components/aquarium-control-panel';
import { AquariumProfileModal } from '@/components/aquarium-profile-modal';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useMobileData } from '@/hooks/use-mobile-data';
import { useTheme } from '@/hooks/use-theme';
import {
  getFirebaseErrorMessage,
  prepareAquariumDeletion,
} from '@/services/firebase-service';
import type { Aquarium } from '@/types/domain';
import { formatProfileMeasurement } from '@/utils/aquarium-profile';

export default function AquariumsScreen() {
  const theme = useTheme();
  const data = useMobileData(false);
  const isAdmin = data.profile?.role === 'Admin';
  const [profileEditor, setProfileEditor] = useState<Aquarium | null | undefined>();
  const [actionError, setActionError] = useState('');
  const [success, setSuccess] = useState('');
  const [deletingId, setDeletingId] = useState('');

  function requestDelete(aquarium: Aquarium) {
    Alert.alert(
      'Prepare aquarium deletion?',
      `${aquarium.name} will be revoked from active access. Records remain retained under the approved deletion workflow.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue',
          style: 'destructive',
          onPress: () => void removeAquarium(aquarium),
        },
      ]
    );
  }

  async function removeAquarium(aquarium: Aquarium) {
    try {
      setDeletingId(aquarium.id);
      setActionError('');
      setSuccess('');
      await prepareAquariumDeletion(aquarium.id);
      setSuccess(
        'Aquarium access was revoked and deletion was prepared. Records remain retained pending the approved retention process.'
      );
      await data.refresh();
    } catch (error) {
      setActionError(
        getFirebaseErrorMessage(error, 'Unable to prepare the aquarium deletion.')
      );
    } finally {
      setDeletingId('');
    }
  }

  async function handleProfileSaved(message: string) {
    setProfileEditor(undefined);
    setActionError('');
    setSuccess(message);
    await data.refresh();
  }

  return (
    <>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={data.refreshing}
            onRefresh={() => void data.refresh()}
            tintColor={theme.accent}
          />
        }>
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.page}>
            <View style={styles.headerRow}>
              <View style={styles.headerText}>
                <ThemedText type="smallBold" style={{ color: theme.accent }}>
                  {isAdmin ? 'READ-ONLY DIRECTORY' : 'MY AQUARIUMS'}
                </ThemedText>
                <ThemedText type="title" style={styles.title}>
                  {isAdmin ? 'Users and aquariums' : 'Aquarium profiles'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {isAdmin
                    ? 'See who is registered and which aquariums belong to each account. Live readings are private.'
                    : 'Create and manage the same aquarium profiles used by SmartAqua Pro web.'}
                </ThemedText>
              </View>
              {!isAdmin && data.profile ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActionError('');
                    setSuccess('');
                    setProfileEditor(null);
                  }}
                  style={[styles.addButton, { backgroundColor: theme.accentStrong }]}>
                  <ThemedText type="smallBold" style={styles.buttonText}>+ Add</ThemedText>
                </Pressable>
              ) : null}
            </View>

            {data.error || actionError ? (
              <View style={[styles.message, { borderColor: theme.danger }]}>
                <ThemedText type="small" style={{ color: theme.danger }}>
                  {actionError || data.error}
                </ThemedText>
              </View>
            ) : null}
            {success ? (
              <View style={[styles.message, { borderColor: theme.success }]}>
                <ThemedText type="small" style={{ color: theme.success }}>{success}</ThemedText>
              </View>
            ) : null}

            {data.loading ? (
              <View style={styles.loadingState}>
                <ActivityIndicator color={theme.accent} size="large" />
                <ThemedText type="small" themeColor="textSecondary">Loading profiles...</ThemedText>
              </View>
            ) : isAdmin ? (
              <AdminDirectory data={data} />
            ) : (
              <OwnerAquariums
                aquariums={data.aquariums}
                deletingId={deletingId}
                onChanged={() => void data.refresh()}
                onDelete={requestDelete}
                onEdit={(aquarium) => {
                  setActionError('');
                  setSuccess('');
                  setProfileEditor(aquarium);
                }}
              />
            )}
          </View>
        </SafeAreaView>
      </ScrollView>

      <AquariumProfileModal
        key={profileEditor === undefined ? 'closed' : profileEditor?.id ?? 'new'}
        visible={profileEditor !== undefined}
        aquarium={profileEditor ?? null}
        onClose={() => setProfileEditor(undefined)}
        onSaved={(message) => void handleProfileSaved(message)}
      />
    </>
  );
}

function OwnerAquariums({
  aquariums,
  deletingId,
  onChanged,
  onDelete,
  onEdit,
}: {
  aquariums: Aquarium[];
  deletingId: string;
  onChanged: () => void;
  onDelete: (aquarium: Aquarium) => void;
  onEdit: (aquarium: Aquarium) => void;
}) {
  const [selectedId, setSelectedId] = useState('');

  if (aquariums.length === 0) {
    return <EmptyState text="No aquariums are assigned to this account yet. Use Add to create one." />;
  }

  return (
    <View style={styles.list}>
      {aquariums.map((aquarium) => (
        <AquariumCard
          key={aquarium.id}
          aquarium={aquarium}
          deleting={deletingId === aquarium.id}
          expanded={selectedId === aquarium.id}
          onDelete={() => onDelete(aquarium)}
          onEdit={() => onEdit(aquarium)}
          onToggle={() =>
            setSelectedId((current) => current === aquarium.id ? '' : aquarium.id)
          }>
          {selectedId === aquarium.id ? (
            <AquariumControlPanel aquarium={aquarium} onChanged={onChanged} />
          ) : null}
        </AquariumCard>
      ))}
    </View>
  );
}

function AdminDirectory({ data }: { data: ReturnType<typeof useMobileData> }) {
  if (data.users.length === 0) {
    return <EmptyState text="No registered accounts were found." />;
  }

  return (
    <View style={styles.list}>
      {data.users.map((user) => {
        const owned = data.directory.filter((aquarium) => aquarium.ownerId === user.id);
        return (
          <ThemedView key={user.id} type="panel" style={styles.ownerCard}>
            <View style={styles.ownerHeader}>
              <View style={styles.flexOne}>
                <ThemedText type="default" style={styles.cardTitle}>{user.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{user.email}</ThemedText>
              </View>
              <View style={styles.roleBadge}>
                <ThemedText type="smallBold">
                  {user.role === 'User' ? 'User/Caretaker' : 'Admin'}
                </ThemedText>
              </View>
            </View>
            <ThemedText type="small" themeColor="textSecondary">
              {owned.length} registered aquarium{owned.length === 1 ? '' : 's'}
            </ThemedText>
            {owned.map((aquarium) => (
              <View key={aquarium.id} style={styles.compactAquarium}>
                <ThemedText type="smallBold">{aquarium.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {aquarium.tankType || 'Tank type not recorded'} - {aquarium.species.join(', ') || 'Species not recorded'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {aquarium.fishCount ?? 'Quantity not recorded'} fish - {aquarium.workingWaterVolumeLiters !== undefined ? `${aquarium.workingWaterVolumeLiters} L` : 'Volume not recorded'}
                </ThemedText>
              </View>
            ))}
          </ThemedView>
        );
      })}
    </View>
  );
}

function AquariumCard({
  aquarium,
  deleting,
  expanded,
  onDelete,
  onEdit,
  onToggle,
  children,
}: {
  aquarium: Aquarium;
  deleting: boolean;
  expanded: boolean;
  onDelete: () => void;
  onEdit: () => void;
  onToggle: () => void;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const volume = aquarium.workingWaterVolumeLiters ?? aquarium.tankSizeLiters;
  const dimensions =
    aquarium.tankLengthCm !== undefined &&
    aquarium.tankWidthCm !== undefined &&
    aquarium.tankHeightCm !== undefined
      ? `${aquarium.tankLengthCm} x ${aquarium.tankWidthCm} x ${aquarium.tankHeightCm} cm`
      : 'Profile incomplete';
  const fishWeights = aquarium.fishWeightsG?.length
    ? aquarium.fishWeightsG.map((weight, index) => `Fish ${index + 1}: ${weight} g`).join(' / ')
    : 'Profile incomplete';

  return (
    <ThemedView type="panel" style={[styles.card, { borderColor: theme.border }]}>
      <View style={styles.cardHeader}>
        <View style={styles.flexOne}>
          <ThemedText type="subtitle" style={styles.aquariumName}>{aquarium.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">ID: {aquarium.id}</ThemedText>
        </View>
        <View style={[styles.fishBadge, { backgroundColor: theme.accentSoft }]}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            {aquarium.fishCount ?? '-'} fish
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailGrid}>
        <Detail label="Tank type" value={aquarium.tankType || 'Profile incomplete'} />
        <Detail label="Tank dimensions" value={dimensions} />
        <Detail label="Operational volume" value={volume !== undefined ? `${volume} L` : 'Profile incomplete'} />
        <Detail label="Species" value={aquarium.species.join(', ') || 'Profile incomplete'} />
        <Detail label="Fish quantity" value={aquarium.fishCount !== undefined ? String(aquarium.fishCount) : 'Profile incomplete'} />
        <Detail
          label="Filtration system installed"
          value={
            typeof aquarium.hasFiltrationSystem === 'boolean'
              ? aquarium.hasFiltrationSystem
                ? 'Yes'
                : 'No'
              : 'Profile incomplete'
          }
        />
        <Detail label="Individual Goldfish weights" value={fishWeights} wide />
        <Detail label="Total fish biomass" value={formatProfileMeasurement(aquarium.totalFishBiomassG, 'g')} />
        <Detail label="Estimated bioload" value={formatProfileMeasurement(aquarium.estimatedBioloadGL, 'g/L')} />
      </View>

      <View style={styles.profileActions}>
        <Pressable
          accessibilityRole="button"
          disabled={deleting}
          onPress={onEdit}
          style={[styles.secondaryAction, { borderColor: theme.border }]}>
          <ThemedText type="smallBold">Edit profile</ThemedText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={deleting}
          onPress={onDelete}
          style={[styles.secondaryAction, { borderColor: theme.danger }]}>
          {deleting ? (
            <ActivityIndicator color={theme.danger} />
          ) : (
            <ThemedText type="smallBold" style={{ color: theme.danger }}>Delete</ThemedText>
          )}
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onToggle}
        style={[styles.manageButton, { backgroundColor: theme.accentStrong }]}>
        <ThemedText type="smallBold" style={styles.buttonText}>
          {expanded ? 'Close controls' : 'Manage controls'}
        </ThemedText>
      </Pressable>

      {children}
    </ThemedView>
  );
}

function Detail({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={[styles.detail, wide && styles.detailWide]}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

function EmptyState({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <ThemedView type="panel" style={[styles.emptyState, { borderColor: theme.border }]}>
      <ThemedText type="default" style={styles.cardTitle}>Nothing to show yet</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">{text}</ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { flexGrow: 1 },
  safeArea: { flex: 1, alignItems: 'center', paddingHorizontal: Spacing.three, paddingBottom: BottomTabInset + Spacing.three },
  page: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three, paddingTop: Spacing.three, minHeight: '100%' },
  headerRow: { alignItems: 'flex-start', flexDirection: 'row', gap: Spacing.two },
  headerText: { flex: 1, gap: Spacing.one },
  title: { fontSize: 30, lineHeight: 36 },
  addButton: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  loadingState: { minHeight: 320, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  message: { borderWidth: 1, borderRadius: 14, padding: Spacing.three, backgroundColor: 'rgba(15, 23, 42, 0.78)' },
  list: { gap: Spacing.three },
  card: { borderWidth: 1, borderRadius: 20, padding: Spacing.three, gap: Spacing.three },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  flexOne: { flex: 1 },
  aquariumName: { fontSize: 24, lineHeight: 30 },
  fishBadge: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  detail: { width: '48%', flexGrow: 1, gap: Spacing.one },
  detailWide: { width: '100%' },
  ownerCard: { borderRadius: 20, padding: Spacing.three, gap: Spacing.two, borderWidth: 1, borderColor: '#2a5275' },
  ownerHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  roleBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: 'rgba(34, 211, 238, 0.12)' },
  compactAquarium: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#2a5275', paddingTop: Spacing.two, gap: Spacing.one },
  profileActions: { flexDirection: 'row', gap: Spacing.two },
  secondaryAction: { alignItems: 'center', borderRadius: 12, borderWidth: 1, flex: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 12 },
  manageButton: { borderRadius: 13, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' },
  buttonText: { color: '#ffffff' },
  cardTitle: { fontWeight: '700' },
  emptyState: { borderWidth: 1, borderRadius: 20, padding: Spacing.four, gap: Spacing.two, alignItems: 'center' },
});
