import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Choice, Field, Loading, Message, Muted, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { getAquarium, getFirebaseErrorMessage, saveAquariumSetup } from '@/services/firebase-service';
import { useOrg } from '@/services/org-context';
import { useRuleConfig } from '@/services/rule-config-service';
import type { Aquarium } from '@/types/domain';
import { parseFishWeights, resizeFishWeights } from '@/utils/aquarium-profile';
import { HardwareChecklist } from '@/components/hardware-checklist';
import { readHardwareSetup, confirmHardwareSetup } from '@/services/hardware-setup-service';
import { needsHardwareConfirmation, parseHardwareInventory, type HardwareInventory } from '@/utils/hardwareInventory';
import {
  computeBioload,
  PARAMETER_LABELS,
  resolveLiveAquariumThresholds,
  resolveThresholds,
  selectSpeciesConfig,
  WATER_PARAMETERS,
  type RangeThreshold,
} from '@/utils/monitoringAssessmentCore';

const STEPS = ['Tank', 'Hardware', 'Filter', 'Fish', 'Thresholds'] as const;
type StepName = typeof STEPS[number];
const BIOLOAD_LABEL: Record<string, string> = { light: 'Light', moderate: 'Moderate', heavy: 'Heavy' };
/** The working volume is flagged when it differs this much from L×W×H (same as the web). */
const VOLUME_WARNING_RATIO = 0.25;

function numberOrNull(value: string) {
  const parsed = Number(value);
  return value.trim() && Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function formatRange(range: RangeThreshold | undefined, unit?: string) {
  if (!range) return 'Not set';
  const suffix = unit ? ` ${unit}` : '';
  if (range.min !== undefined && range.max !== undefined) return `${range.min}–${range.max}${suffix}`;
  if (range.min !== undefined) return `≥ ${range.min}${suffix}`;
  if (range.max !== undefined) return `≤ ${range.max}${suffix}`;
  return 'Not set';
}

/**
 * After a claim the aquarium is in status 'setup'. Owner only (the rules reject
 * a caretaker). Same steps as the web: dimensions → volume, filter, fish and
 * weights with a bioload preview, then the thresholds review. Bioload bands and
 * thresholds come from the Firestore species doc; nothing is hard-coded here.
 */
export default function SetupWizardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { isOwner } = useOrg();
  const config = useRuleConfig();
  const [aquarium, setAquarium] = useState<Aquarium | null>(null);
  const [loadError, setLoadError] = useState('');
  const [step, setStep] = useState<StepName>('Tank');
  const [name, setName] = useState('');
  const [length, setLength] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [workingVolume, setWorkingVolume] = useState('');
  const [volumeEdited, setVolumeEdited] = useState(false);
  const [hasFilter, setHasFilter] = useState(true);
  const [filterType, setFilterType] = useState('');
  const [filterCapacity, setFilterCapacity] = useState('');
  const [fishCount, setFishCount] = useState('1');
  const [fishWeights, setFishWeights] = useState<string[]>(['']);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [hardware, setHardware] = useState<HardwareInventory>({ sensors: [], equipment: [] });
  const [hardwareRequired, setHardwareRequired] = useState(false);
  const [hardwareAcknowledged, setHardwareAcknowledged] = useState(false);
  const [hardwareFilterLocked, setHardwareFilterLocked] = useState(false);
  const steps: readonly StepName[] = hardwareRequired ? STEPS : STEPS.filter(item => item !== 'Hardware');

  useEffect(() => {
    if (!id) return;
    getAquarium(id)
      .then(async (data) => {
        if (!data) {
          setLoadError('Aquarium not found.');
          return;
        }
        setName(data.name);
        const read = (value: number | undefined) => (typeof value === 'number' ? String(value) : '');
        setLength(read(data.tankLengthCm));
        setWidth(read(data.tankWidthCm));
        setHeight(read(data.tankHeightCm));
        if (data.workingWaterVolumeLiters) {
          setWorkingVolume(String(data.workingWaterVolumeLiters));
          setVolumeEdited(true);
        }
        if (typeof data.hasFiltrationSystem === 'boolean') setHasFilter(data.hasFiltrationSystem);
        if (data.filtrationSetup) setFilterType(data.filtrationSetup);
        if (data.filterCapacity) setFilterCapacity(data.filterCapacity);
        if (typeof data.fishCount === 'number' && data.fishWeightsG?.length) {
          setFishCount(String(data.fishCount));
          setFishWeights(data.fishWeightsG.map(String));
        }
        if (needsHardwareConfirmation(data.deviceId, data.status)) {
          const state = await readHardwareSetup(id);
          setHardware(state.inventory || { sensors: [], equipment: [] });
          setHardwareRequired(!state.confirmed);
          setHardwareFilterLocked(true);
          if (state.inventory) setHasFilter(state.inventory.equipment.includes('filter'));
        }
        setAquarium(data);
      })
      .catch((err: unknown) => setLoadError(getFirebaseErrorMessage(err, 'Aquarium could not be loaded.')));
  }, [id]);

  const calculatedVolume = useMemo(() => {
    const [l, w, h] = [numberOrNull(length), numberOrNull(width), numberOrNull(height)];
    return l && w && h ? Math.round((l * w * h) / 100) / 10 : null;
  }, [length, width, height]);
  const effectiveVolume = volumeEdited ? numberOrNull(workingVolume) : calculatedVolume;
  const volumeWarning =
    calculatedVolume && effectiveVolume && Math.abs(effectiveVolume - calculatedVolume) / calculatedVolume > VOLUME_WARNING_RATIO;

  const species = config.speciesById.goldfish ?? selectSpeciesConfig({ species: ['Goldfish'] }, config.speciesById);
  const count = Number(fishCount);
  const weights = parseFishWeights(fishWeights, count);
  const bioload = weights && effectiveVolume
    ? computeBioload({ fishCount: count, fishWeightsG: weights, workingWaterVolumeLiters: effectiveVolume }, species?.bioloadBandsGPerL)
    : null;

  if (!isOwner) return <Screen title="Set up aquarium" back><Message text="Only an organization owner can set up an aquarium." tone="warning" /></Screen>;
  if (loadError) return <Screen title="Set up aquarium" back><Message text={loadError} tone="danger" /></Screen>;
  if (!aquarium) return <Screen title="Set up aquarium" back><Loading label="Loading aquarium…" /></Screen>;

  const stepIndex = steps.indexOf(step);
  const validate = (target: StepName): string => {
    if (target === 'Tank') {
      if (!name.trim()) return 'Give the aquarium a name.';
      if (!calculatedVolume) return 'Enter the length, width and height in cm.';
      if (!effectiveVolume) return 'Enter the working water volume in litres.';
    }
    if (target === 'Filter' && hasFilter && !filterType.trim()) return 'Enter the filter type, or choose "No filter".';
    if (target === 'Hardware') {
      try { parseHardwareInventory(hardware); }
      catch (err) { return err instanceof Error ? err.message : 'Check the hardware inventory.'; }
      if (!hardwareAcknowledged) return 'Confirm the installed hardware checklist before continuing.';
    }
    if (target === 'Fish') {
      if (!Number.isInteger(count) || count < 1 || count > 100) return 'Fish count must be a whole number from 1 to 100.';
      if (!weights) return 'Enter a weight in grams for every fish.';
    }
    return '';
  };
  const next = () => {
    const problem = validate(step);
    setError(problem);
    if (!problem) setStep(steps[stepIndex + 1]);
  };

  const finish = async () => {
    const problem = steps.map(validate).find(Boolean);
    if (problem || !effectiveVolume || !weights || !calculatedVolume) {
      setError(problem || 'Some details are missing.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (hardwareRequired) {
        await confirmHardwareSetup(aquarium.id, parseHardwareInventory(hardware));
        setHardwareRequired(false); // Do not repeat confirmation if profile saving needs a retry.
      }
      await saveAquariumSetup(aquarium.id, {
        name: name.trim(),
        species: ['Goldfish'],
        tankLengthCm: Number(length),
        tankWidthCm: Number(width),
        tankHeightCm: Number(height),
        tankSizeLiters: calculatedVolume,
        workingWaterVolumeLiters: effectiveVolume,
        hasFiltrationSystem: hasFilter,
        ...(hasFilter ? { filtrationSetup: filterType.trim(), filterCapacity: filterCapacity.trim() } : {}),
        fishCount: count,
        fishWeightsG: weights,
        status: 'active',
      });
      router.replace(`/tank/${aquarium.id}`);
    } catch (err) {
      setError(getFirebaseErrorMessage(err, 'Setup could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  const defaults = resolveThresholds(species);
  const effective = resolveLiveAquariumThresholds(aquarium as unknown as Record<string, unknown>, species);

  return (
    <Screen title="Set up your aquarium" eyebrow={`DEVICE ${aquarium.deviceId ?? ''}`} back right={<Badge label="Setup" tone="warning" />}>
      <View style={styles.steps} accessibilityLabel={`Step ${stepIndex + 1} of ${steps.length}`}>
        {steps.map((item, index) => (
          <Badge key={item} label={`${index + 1}. ${item}`} tone={item === step ? 'info' : index < stepIndex ? 'success' : 'neutral'} />
        ))}
      </View>
      <Message text={error} tone="danger" />
      <Card title={step}>
        {step === 'Hardware' ? <HardwareChecklist value={hardware} acknowledged={hardwareAcknowledged}
          onAcknowledge={setHardwareAcknowledged} onChange={value => {
            setHardware(value); setHardwareAcknowledged(false); setHasFilter(value.equipment.includes('filter'));
          }} /> : null}
        {step === 'Tank' ? (
          <>
            <Field label="Aquarium name" maxLength={60} value={name} onChangeText={setName} />
            <View style={styles.dimensions}>
              <View style={styles.flexOne}><Field label="Length (cm)" keyboardType="decimal-pad" value={length} onChangeText={setLength} testID="setup-length" /></View>
              <View style={styles.flexOne}><Field label="Width (cm)" keyboardType="decimal-pad" value={width} onChangeText={setWidth} testID="setup-width" /></View>
              <View style={styles.flexOne}><Field label="Height (cm)" keyboardType="decimal-pad" value={height} onChangeText={setHeight} testID="setup-height" /></View>
            </View>
            <ThemedText type="small">Calculated volume: {calculatedVolume ? `${calculatedVolume} L` : '—'}</ThemedText>
            <Field
              label="Working water volume (L)"
              keyboardType="decimal-pad"
              placeholder={calculatedVolume ? String(calculatedVolume) : ''}
              value={volumeEdited ? workingVolume : calculatedVolume ? String(calculatedVolume) : ''}
              onChangeText={(value) => { setVolumeEdited(true); setWorkingVolume(value); }}
              hint="Usually a little less than the calculated volume (gravel, decorations, the gap at the top)."
            />
            {volumeWarning ? <Message text={`${effectiveVolume} L is far from the calculated ${calculatedVolume} L. Check the measurements.`} tone="warning" /> : null}
          </>
        ) : null}
        {step === 'Filter' ? (
          <>
            {hardwareFilterLocked ? <Muted>{hasFilter ? 'Filtration is installed' : 'No filtration installed'} according to the hardware inventory.</Muted> :
              <Choice options={[{ value: 'yes', label: 'Has a filter' }, { value: 'no', label: 'No filter' }]} value={hasFilter ? 'yes' : 'no'} onChange={(value) => setHasFilter(value === 'yes')} />}
            {hasFilter ? (
              <>
                <Field label="Filter type" placeholder="e.g. Hang-on-back" maxLength={80} value={filterType} onChangeText={setFilterType} testID="setup-filter-type" />
                <Field label="Capacity (L/h, optional)" placeholder="e.g. 400" maxLength={40} value={filterCapacity} onChangeText={setFilterCapacity} />
              </>
            ) : null}
          </>
        ) : null}
        {step === 'Fish' ? (
          <>
            <Field label="Species" value={species?.name ?? 'Goldfish'} editable={false} hint="Goldfish is the only species in the research scope." />
            <Field label="Number of fish" keyboardType="number-pad" value={fishCount} testID="setup-fish-count" onChangeText={(value) => {
              setFishCount(value);
              setFishWeights(resizeFishWeights(fishWeights, Number(value)));
            }} />
            <View style={styles.row3}>
              {fishWeights.map((weight, index) => (
                <View key={index} style={styles.weight}>
                  <Field label={`Fish ${index + 1} (g)`} keyboardType="decimal-pad" value={weight} testID={`setup-fish-weight-${index}`}
                    onChangeText={(value) => setFishWeights(fishWeights.map((item, i) => (i === index ? value : item)))} />
                </View>
              ))}
            </View>
            <Card>
              <Muted>Bioload preview</Muted>
              {bioload ? (
                <ThemedText type="default">
                  {BIOLOAD_LABEL[bioload.level]} · {bioload.densityGPerL.toFixed(1)} g/L ({bioload.totalBiomassG} g in {effectiveVolume} L)
                </ThemedText>
              ) : (
                <Muted>{species?.bioloadBandsGPerL ? 'Enter every fish weight to see the level.' : 'Bioload bands are not configured for this species.'}</Muted>
              )}
              <Muted>Bioload bands are a draft pending a citation.</Muted>
            </Card>
          </>
        ) : null}
        {step === 'Thresholds' ? (
          <>
            <Muted>These are the limits the rule engine will use for this tank. Owners can change them later from the tank’s profile.</Muted>
            {effective.status !== 'approved' ? <Badge label="Species defaults inactive; saved user limits apply" tone="info" /> : null}
            {!config.loaded ? <Loading label="Loading thresholds from Firestore…" /> : WATER_PARAMETERS.map((parameter) => {
              const { label, unit } = PARAMETER_LABELS[parameter];
              const custom = defaults.values[parameter]?.min !== effective.values[parameter]?.min || defaults.values[parameter]?.max !== effective.values[parameter]?.max;
              return (
                <View key={parameter} style={styles.threshold}>
                  <ThemedText type="smallBold" style={styles.flexOne}>{label}</ThemedText>
                  <View style={styles.thresholdValues}>
                    <Muted>Default {formatRange(defaults.values[parameter], unit)}</Muted>
                    <ThemedText type="small">This tank {formatRange(effective.values[parameter], unit)}</ThemedText>
                    {custom ? <Badge label="Custom" /> : null}
                  </View>
                </View>
              );
            })}
            {effective.missing.length ? <Message text={`No threshold configured for: ${effective.missing.join(', ')}.`} tone="warning" /> : null}
          </>
        ) : null}
        <View style={styles.actions}>
          {stepIndex > 0 ? <View style={styles.flexOne}><Button label="Back" variant="ghost" disabled={saving} onPress={() => { setError(''); setStep(steps[stepIndex - 1]); }} /></View> : null}
          <View style={styles.flexOne}>
            {step !== 'Thresholds'
              ? <Button label="Next" testID="setup-next" onPress={next} />
              : <Button label="Finish setup" testID="setup-finish" busy={saving} onPress={() => void finish()} />}
          </View>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row3: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  dimensions: { gap: 14 },
  flexOne: { flex: 1 },
  weight: { flexBasis: '45%', flexGrow: 1 },
  threshold: { gap: Spacing.two, paddingVertical: 10 },
  thresholdValues: { alignItems: 'flex-start', gap: 4 },
  actions: { flexDirection: 'row', gap: Spacing.two, paddingTop: Spacing.two },
});
