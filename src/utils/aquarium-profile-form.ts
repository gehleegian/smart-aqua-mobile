import type {
  Aquarium,
  AquariumProfileFormData,
  AquariumProfileWriteData,
} from '@/types/domain';
import {
  calculateAquariumBioload,
  parseFishWeights,
  resizeFishWeights,
} from '@/utils/aquarium-profile';

export const CANONICAL_AQUARIUM_TYPE = 'Freshwater';
export const CANONICAL_FISH_SPECIES = 'Goldfish';
export const INDOOR_GOLDFISH_PRESET = {
  minTemp: '20',
  maxTemp: '24',
  minPh: '6.5',
  maxPh: '7.5',
  minLevel: '70',
  minQuality: '80',
} as const;

export function createEmptyAquariumProfileForm(): AquariumProfileFormData {
  return {
    name: '',
    tankType: CANONICAL_AQUARIUM_TYPE,
    species: CANONICAL_FISH_SPECIES,
    tankLengthCm: '',
    tankWidthCm: '',
    tankHeightCm: '',
    workingWaterVolumeLiters: '',
    hasFiltrationSystem: '',
    fishCount: '',
    fishWeightsG: [],
    ...INDOOR_GOLDFISH_PRESET,
  };
}

function optionalNumber(value: number | undefined) {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
}

export function populateAquariumProfileForm(
  aquarium: Aquarium
): AquariumProfileFormData {
  return {
    name: aquarium.name,
    tankType: CANONICAL_AQUARIUM_TYPE,
    species: CANONICAL_FISH_SPECIES,
    tankLengthCm: optionalNumber(aquarium.tankLengthCm),
    tankWidthCm: optionalNumber(aquarium.tankWidthCm),
    tankHeightCm: optionalNumber(aquarium.tankHeightCm),
    workingWaterVolumeLiters: optionalNumber(aquarium.workingWaterVolumeLiters),
    hasFiltrationSystem:
      typeof aquarium.hasFiltrationSystem === 'boolean'
        ? aquarium.hasFiltrationSystem
          ? 'yes'
          : 'no'
        : aquarium.filtrationSetup?.trim()
          ? 'yes'
          : '',
    fishCount: optionalNumber(aquarium.fishCount),
    fishWeightsG:
      aquarium.fishWeightsG?.map(String) ??
      resizeFishWeights([], aquarium.fishCount ?? 0),
    minTemp: optionalNumber(aquarium.minTemp),
    maxTemp: optionalNumber(aquarium.maxTemp),
    minPh: optionalNumber(aquarium.minPh),
    maxPh: optionalNumber(aquarium.maxPh),
    minLevel: optionalNumber(aquarium.minLevel),
    minQuality: optionalNumber(aquarium.minQuality),
  };
}

export function validateAquariumProfileForm(form: AquariumProfileFormData) {
  const required = [
    form.name,
    form.tankLengthCm,
    form.tankWidthCm,
    form.tankHeightCm,
    form.workingWaterVolumeLiters,
    form.hasFiltrationSystem,
    form.fishCount,
    form.minTemp,
    form.maxTemp,
    form.minPh,
    form.maxPh,
    form.minLevel,
    form.minQuality,
  ];
  if (required.some((value) => !value.trim())) return 'Please complete all fields.';

  const dimensions = [form.tankLengthCm, form.tankWidthCm, form.tankHeightCm].map(Number);
  if (dimensions.some((value) => !Number.isFinite(value) || value <= 0)) {
    return 'Tank dimensions must be numbers greater than zero.';
  }

  const volume = Number(form.workingWaterVolumeLiters);
  if (!Number.isFinite(volume) || volume <= 0) {
    return 'Operational water volume must be a number greater than zero.';
  }

  const fishCount = Number(form.fishCount);
  if (!Number.isInteger(fishCount) || fishCount <= 0) {
    return 'Fish quantity must be a whole number greater than zero.';
  }
  if (!parseFishWeights(form.fishWeightsG, fishCount)) {
    return 'Enter one valid weight greater than zero for every Goldfish.';
  }

  const thresholds = [
    form.minTemp,
    form.maxTemp,
    form.minPh,
    form.maxPh,
    form.minLevel,
    form.minQuality,
  ].map(Number);
  if (thresholds.some((value) => !Number.isFinite(value))) {
    return 'Monitoring values must be valid numbers.';
  }
  if (Number(form.minTemp) > Number(form.maxTemp)) {
    return 'Minimum temperature cannot be greater than maximum temperature.';
  }
  if (
    Number(form.minPh) < 0 ||
    Number(form.maxPh) > 14 ||
    Number(form.minPh) > Number(form.maxPh)
  ) {
    return 'pH thresholds must be between 0 and 14, and minimum pH cannot exceed maximum pH.';
  }
  if (Number(form.minLevel) < 0 || Number(form.minLevel) > 100) {
    return 'Minimum water level must be between 0 and 100.';
  }
  if (Number(form.minQuality) < 0 || Number(form.minQuality) > 100) {
    return 'Minimum TDS purity must be between 0 and 100.';
  }

  return '';
}

export function getAquariumProfileCalculation(form: AquariumProfileFormData) {
  const weights = parseFishWeights(form.fishWeightsG, Number(form.fishCount));
  return calculateAquariumBioload(
    weights ?? undefined,
    Number(form.workingWaterVolumeLiters)
  );
}

export function buildAquariumProfileWriteData(
  form: AquariumProfileFormData
): AquariumProfileWriteData {
  return {
    name: form.name.trim(),
    species: [CANONICAL_FISH_SPECIES],
    tankType: CANONICAL_AQUARIUM_TYPE,
    tankLengthCm: Number(form.tankLengthCm),
    tankWidthCm: Number(form.tankWidthCm),
    tankHeightCm: Number(form.tankHeightCm),
    workingWaterVolumeLiters: Number(form.workingWaterVolumeLiters),
    hasFiltrationSystem: form.hasFiltrationSystem === 'yes',
    fishCount: Number(form.fishCount),
    fishWeightsG: form.fishWeightsG.map(Number),
    minTemp: Number(form.minTemp),
    maxTemp: Number(form.maxTemp),
    minPh: Number(form.minPh),
    maxPh: Number(form.maxPh),
    minLevel: Number(form.minLevel),
    minQuality: Number(form.minQuality),
  };
}
