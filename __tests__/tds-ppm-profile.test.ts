import { buildAquariumProfileWriteData, createEmptyAquariumProfileForm,
  populateAquariumProfileForm, validateAquariumProfileForm } from '@/utils/aquarium-profile-form';
import type { Aquarium, AquariumProfileFormData } from '@/types/domain';

const form = (): AquariumProfileFormData => ({ ...createEmptyAquariumProfileForm(), name: 'Tank',
  tankLengthCm: '50', tankWidthCm: '30', tankHeightCm: '25', workingWaterVolumeLiters: '20',
  hasFiltrationSystem: 'yes', fishCount: '1', fishWeightsG: ['20'], minTdsPpm: '150', maxTdsPpm: '250' });

test('mobile ppm limits validate and round-trip while preserving existing legacy values only', () => {
  expect(validateAquariumProfileForm(form())).toBe('');
  const saved = buildAquariumProfileWriteData({ ...form(), minQuality: '69' });
  expect(saved).toMatchObject({ minTdsPpm: 150, maxTdsPpm: 250, minQuality: 69 });
  const populated = populateAquariumProfileForm({ ...saved, id: 'tank', ownerId: 'owner', ownerName: 'Owner',
    feeder: 'Inactive', light: 'Off', filter: 'Inactive' } as Aquarium);
  expect(populated.minTdsPpm).toBe('150');
  expect(populated.maxTdsPpm).toBe('250');
  expect(buildAquariumProfileWriteData(form())).not.toHaveProperty('minQuality');
});

test('mobile never invents ppm bounds from the legacy purity percentage', () => {
  const blank = createEmptyAquariumProfileForm();
  expect(blank.minTdsPpm).toBe('');
  expect(blank.maxTdsPpm).toBe('');
  const legacy = populateAquariumProfileForm({ id: 'tank', name: 'Tank', minQuality: 69 } as Aquarium);
  expect(legacy.minTdsPpm).toBe('');
  expect(legacy.maxTdsPpm).toBe('');
});

test('mobile rejects missing, non-finite, negative, equal and reversed ppm limits', () => {
  for (const [minTdsPpm, maxTdsPpm] of [['', '250'], ['150', ''], ['-1', '250'],
    ['250', '150'], ['150', '150'], ['NaN', '250'], ['150', 'Infinity']]) {
    expect(validateAquariumProfileForm({ ...form(), minTdsPpm, maxTdsPpm })).not.toBe('');
  }
});
