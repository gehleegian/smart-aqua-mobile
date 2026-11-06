import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { validateDeviceId } from '@/utils/device-claim';
import {
  createAquariumProfile,
  getFirebaseErrorMessage,
  updateAquariumProfile,
} from '@/services/firebase-service';
import type { Aquarium, AquariumProfileFormData } from '@/types/domain';
import {
  formatProfileMeasurement,
  resizeFishWeights,
} from '@/utils/aquarium-profile';
import {
  buildAquariumProfileWriteData,
  createEmptyAquariumProfileForm,
  getAquariumProfileCalculation,
  INDOOR_GOLDFISH_PRESET,
  populateAquariumProfileForm,
  validateAquariumProfileForm,
} from '@/utils/aquarium-profile-form';

type Props = {
  visible: boolean;
  aquarium: Aquarium | null;
  onClose: () => void;
  onSaved: (message: string) => void;
};

export function AquariumProfileModal({ visible, aquarium, onClose, onSaved }: Props) {
  const theme = useTheme();
  const [form, setForm] = useState<AquariumProfileFormData>(() =>
    aquarium
      ? populateAquariumProfileForm(aquarium)
      : createEmptyAquariumProfileForm()
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [profileStep, setProfileStep] = useState(Boolean(aquarium));

  const calculation = useMemo(() => getAquariumProfileCalculation(form), [form]);

  function updateField<Field extends keyof AquariumProfileFormData>(
    field: Field,
    value: AquariumProfileFormData[Field]
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function applyIndoorPreset() {
    setForm((current) => ({ ...current, ...INDOOR_GOLDFISH_PRESET }));
  }

  function applyFishCount(value: string) {
    setForm((current) => {
      const count = Number(value);
      if (!Number.isInteger(count) || count <= 0) {
        return { ...current, fishCount: value };
      }
      return {
        ...current,
        fishCount: value,
        fishWeightsG: resizeFishWeights(current.fishWeightsG, count),
      };
    });
  }

  function updateFishCount(value: string) {
    const count = Number(value);
    const removesSavedWeights =
      Number.isInteger(count) &&
      count > 0 &&
      count < form.fishWeightsG.length &&
      form.fishWeightsG.slice(count).some((weight) => weight.trim());

    if (!removesSavedWeights) {
      applyFishCount(value);
      return;
    }

    Alert.alert(
      'Reduce fish quantity?',
      'This will remove the extra Goldfish weight entries.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Continue', style: 'destructive', onPress: () => applyFishCount(value) },
      ]
    );
  }

  function updateFishWeight(index: number, value: string) {
    setForm((current) => ({
      ...current,
      fishWeightsG: current.fishWeightsG.map((weight, weightIndex) =>
        weightIndex === index ? value : weight
      ),
    }));
  }

  async function save() {
    if (saving) return;
    if (!profileStep) {
      const message = validateDeviceId(deviceId);
      setError(message);
      if (!message) setProfileStep(true);
      return;
    }
    const validationError = validateAquariumProfileForm(form);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setSaving(true);
      setError('');
      const payload = buildAquariumProfileWriteData(form);
      if (aquarium) {
        await updateAquariumProfile(aquarium.id, payload);
        onSaved('Aquarium profile updated successfully.');
      } else {
        await createAquariumProfile(payload, { deviceId });
        onSaved('Device linked and aquarium created. Waiting for live sensor readings.');
      }
    } catch (saveError) {
      setError(getFirebaseErrorMessage(saveError, 'Unable to save the aquarium profile.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={saving ? undefined : onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.screen, { backgroundColor: theme.background }]}>
        <SafeAreaView style={styles.safeArea}>
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <View style={styles.flexOne}>
              <ThemedText type="smallBold" style={{ color: theme.accent }}>
                AQUARIUM PROFILE
              </ThemedText>
              <ThemedText type="subtitle">
                {aquarium ? 'Edit aquarium' : 'Add aquarium'}
              </ThemedText>
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={onClose}
              style={[styles.closeButton, { borderColor: theme.border }]}>
              <ThemedText type="smallBold">Close</ThemedText>
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}>
            {error ? (
              <View style={[styles.message, { borderColor: theme.danger }]}>
                <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText>
              </View>
            ) : null}

            {!profileStep ? <View style={styles.section}>
              <ThemedText type="default">Step 1 of 2: your device</ThemedText>
              <ProfileField label="Device ID" value={deviceId} maxLength={13} autoCapitalize="characters"
                autoCorrect={false} onChangeText={setDeviceId} placeholder="SAQ-7K3M-9R2X" />
              <ThemedText type="small">Enter the unique ID printed on your enclosure. Device availability is checked when you save. An unclaimed device goes to the first eligible account that registers its ID. Keep the ID private until setup is complete.</ThemedText>
            </View> : <>
            {!aquarium ? <Pressable accessibilityRole="button" disabled={saving} onPress={() => setProfileStep(false)}>
              <ThemedText type="smallBold">Back to device: {deviceId.toUpperCase()}</ThemedText>
            </Pressable> : null}
            <View style={styles.section}>
              <ThemedText type="default">Basic information</ThemedText>
              <ProfileField
                label="Aquarium name"
                value={form.name}
                editable={!saving}
                onChangeText={(value) => updateField('name', value)}
              />
              <ProfileField label="Aquarium type" value={form.tankType} editable={false} />
              <ProfileField label="Fish species" value={form.species} editable={false} />
            </View>

            <View style={styles.section}>
              <ThemedText type="default">Tank profile</ThemedText>
              <View style={styles.twoColumnRow}>
                <ProfileField
                  compact
                  label="Length (cm)"
                  value={form.tankLengthCm}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('tankLengthCm', value)}
                />
                <ProfileField
                  compact
                  label="Width (cm)"
                  value={form.tankWidthCm}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('tankWidthCm', value)}
                />
              </View>
              <View style={styles.twoColumnRow}>
                <ProfileField
                  compact
                  label="Height (cm)"
                  value={form.tankHeightCm}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('tankHeightCm', value)}
                />
                <ProfileField
                  compact
                  label="Operational volume (L)"
                  value={form.workingWaterVolumeLiters}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('workingWaterVolumeLiters', value)}
                />
              </View>
              <View style={styles.field}>
                <ThemedText type="smallBold">Filtration system installed</ThemedText>
                <View style={styles.choiceRow}>
                  {(['yes', 'no'] as const).map((choice) => {
                    const selected = form.hasFiltrationSystem === choice;
                    return (
                      <Pressable
                        key={choice}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: saving, selected }}
                        disabled={saving}
                        onPress={() => updateField('hasFiltrationSystem', choice)}
                        style={[
                          styles.choiceButton,
                          {
                            backgroundColor: selected
                              ? theme.accentSoft
                              : theme.background,
                            borderColor: selected ? theme.accent : theme.border,
                          },
                        ]}>
                        <ThemedText type="smallBold">
                          {choice === 'yes' ? 'Yes' : 'No'}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <ThemedText type="default">Goldfish profile</ThemedText>
              <ProfileField
                label="Fish quantity"
                value={form.fishCount}
                keyboardType="number-pad"
                editable={!saving}
                onChangeText={updateFishCount}
              />
              {form.fishWeightsG.map((weight, index) => (
                <ProfileField
                  key={index}
                  label={`Fish ${index + 1} weight (g)`}
                  value={weight}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateFishWeight(index, value)}
                />
              ))}
              <View style={[styles.calculation, { borderColor: theme.border }]}>
                <ProfileResult
                  label="Total fish biomass"
                  value={formatProfileMeasurement(calculation?.totalFishBiomassG, 'g')}
                />
                <ProfileResult
                  label="Estimated bioload"
                  value={formatProfileMeasurement(calculation?.estimatedBioloadGL, 'g/L')}
                />
                <ThemedText type="small" themeColor="textSecondary">
                  Calculated from total Goldfish weight and operational water volume.
                </ThemedText>
              </View>
            </View>

            <View style={styles.section}>
              <ThemedText type="default">Monitoring values</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Indoor Goldfish preset for an ordinary home aquarium: 20-24 C and pH 6.5-7.5. It is not a breeding or production preset, and every value remains editable.
              </ThemedText>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={applyIndoorPreset}
                style={[styles.presetButton, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">Apply indoor preset</ThemedText>
              </Pressable>
              <View style={styles.twoColumnRow}>
                <ProfileField
                  compact
                  label="Minimum temp (°C)"
                  value={form.minTemp}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('minTemp', value)}
                />
                <ProfileField
                  compact
                  label="Maximum temp (°C)"
                  value={form.maxTemp}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('maxTemp', value)}
                />
              </View>
              <View style={styles.twoColumnRow}>
                <ProfileField
                  compact
                  label="Minimum pH"
                  value={form.minPh}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('minPh', value)}
                />
                <ProfileField
                  compact
                  label="Maximum pH"
                  value={form.maxPh}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('maxPh', value)}
                />
              </View>
              <View style={styles.twoColumnRow}>
                <ProfileField
                  compact
                  label="Minimum water level (%)"
                  value={form.minLevel}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('minLevel', value)}
                />
                <ProfileField
                  compact
                  label="Minimum TDS purity (%)"
                  value={form.minQuality}
                  keyboardType="decimal-pad"
                  editable={!saving}
                  onChangeText={(value) => updateField('minQuality', value)}
                />
              </View>
            </View>

            </>}
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={onClose}
                style={[styles.secondaryButton, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">Cancel</ThemedText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void save()}
                style={[styles.primaryButton, { backgroundColor: theme.accentStrong }]}>
                {saving ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <ThemedText type="smallBold" style={styles.primaryButtonText}>
                    {!profileStep ? 'Continue' : aquarium ? 'Save changes' : 'Add aquarium'}
                  </ThemedText>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

type FieldProps = React.ComponentProps<typeof TextInput> & {
  label: string;
  compact?: boolean;
};

function ProfileField({ label, compact = false, editable = true, ...props }: FieldProps) {
  const theme = useTheme();
  return (
    <View style={compact ? styles.compactField : styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <TextInput
        {...props}
        editable={editable}
        placeholderTextColor={theme.textSecondary}
        style={[
          styles.input,
          {
            color: theme.text,
            backgroundColor: editable ? theme.background : theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}
      />
    </View>
  );
}

function ProfileResult({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.resultRow}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="smallBold">{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  safeArea: { flex: 1 },
  flexOne: { flex: 1 },
  header: {
    alignItems: 'center',
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  closeButton: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 10 },
  content: { gap: Spacing.three, padding: Spacing.three, paddingBottom: 48 },
  message: { borderRadius: 10, borderWidth: 1, padding: Spacing.three },
  section: { gap: Spacing.two },
  field: { gap: 6, width: '100%' },
  compactField: { flex: 1, gap: 6, minWidth: 0 },
  twoColumnRow: { flexDirection: 'row', gap: Spacing.two },
  choiceRow: { flexDirection: 'row', gap: Spacing.two },
  choiceButton: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  input: { borderRadius: 10, borderWidth: 1, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10 },
  calculation: { borderRadius: 12, borderWidth: 1, gap: Spacing.two, padding: Spacing.three },
  presetButton: { alignItems: 'center', borderRadius: 10, borderWidth: 1, minHeight: 44, justifyContent: 'center' },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  actions: { flexDirection: 'row', gap: Spacing.two, paddingTop: Spacing.two },
  secondaryButton: { alignItems: 'center', borderRadius: 10, borderWidth: 1, flex: 1, minHeight: 48, justifyContent: 'center' },
  primaryButton: { alignItems: 'center', borderRadius: 10, flex: 1, minHeight: 48, justifyContent: 'center' },
  primaryButtonText: { color: '#ffffff' },
});
