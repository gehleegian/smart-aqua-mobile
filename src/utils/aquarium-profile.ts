export function readFishWeights(value: unknown, fishCount: number | undefined) {
  if (
    !Array.isArray(value) ||
    !Number.isInteger(fishCount) ||
    !fishCount ||
    fishCount <= 0 ||
    value.length !== fishCount
  ) {
    return undefined;
  }

  const weights = value.filter(
    (weight): weight is number =>
      typeof weight === 'number' && Number.isFinite(weight) && weight > 0
  );
  return weights.length === fishCount ? weights : undefined;
}

export function calculateAquariumBioload(
  fishWeightsG: readonly number[] | undefined,
  workingWaterVolumeLiters: number | undefined
) {
  if (
    !fishWeightsG ||
    !workingWaterVolumeLiters ||
    !Number.isFinite(workingWaterVolumeLiters) ||
    workingWaterVolumeLiters <= 0
  ) {
    return null;
  }

  const totalFishBiomassG = fishWeightsG.reduce((total, weight) => total + weight, 0);
  return {
    totalFishBiomassG,
    estimatedBioloadGL: totalFishBiomassG / workingWaterVolumeLiters,
  };
}

export function parseFishWeights(
  fishWeights: readonly string[],
  fishCount: number
): number[] | null {
  if (
    !Number.isInteger(fishCount) ||
    fishCount <= 0 ||
    fishWeights.length !== fishCount
  ) {
    return null;
  }

  const parsed = fishWeights.map(Number);
  return parsed.every((weight) => Number.isFinite(weight) && weight > 0)
    ? parsed
    : null;
}

export function resizeFishWeights(
  currentWeights: readonly string[],
  fishCount: number
) {
  if (!Number.isInteger(fishCount) || fishCount <= 0) return [];
  return Array.from(
    { length: fishCount },
    (_, index) => currentWeights[index] ?? ''
  );
}

export function formatProfileMeasurement(value: number | undefined, unit: string) {
  if (value === undefined) return 'Not Configured';
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)} ${unit}`;
}
