import { Pressable, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { Field, Muted } from '@/components/ui';
import { SENSOR_OPTIONS, EQUIPMENT_OPTIONS, type HardwareInventory } from '@/utils/hardwareInventory';

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} onPress={onChange}
    style={{ minHeight: 48, paddingVertical: 12 }}>
    <ThemedText>{checked ? '☑' : '☐'} {label}</ThemedText>
  </Pressable>;
}

export function HardwareChecklist({ value, onChange, acknowledged, onAcknowledge }: {
  value: HardwareInventory; onChange: (value: HardwareInventory) => void;
  acknowledged: boolean; onAcknowledge: (value: boolean) => void;
}) {
  return <View style={{ gap: 12 }}>
    <Muted>Select the physically installed sensors and quantities. This records inventory only, not sensor health, accuracy or monitoring rules.</Muted>
    <ThemedText type="smallBold">Installed sensors</ThemedText>
    {SENSOR_OPTIONS.map(option => {
      const selected = value.sensors.find(sensor => sensor.type === option.type);
      return <View key={option.type}>
        <Check label={option.label} checked={Boolean(selected)} onChange={() => onChange({ ...value,
          sensors: selected ? value.sensors.filter(sensor => sensor.type !== option.type) : [...value.sensors, { type: option.type, count: 1 }] })} />
        {selected ? <Field label={`${option.label} quantity`} keyboardType="number-pad" value={Number.isFinite(selected.count) ? String(selected.count) : ''}
          onChangeText={text => onChange({ ...value, sensors: value.sensors.map(sensor => sensor.type === option.type
            ? { ...sensor, count: text.trim() === '' ? NaN : Number(text) } : sensor) })} /> : null}
      </View>;
    })}
    <ThemedText type="smallBold">Installed equipment (not sensors)</ThemedText>
    {EQUIPMENT_OPTIONS.map(option => <Check key={option.type} label={option.label} checked={value.equipment.includes(option.type)}
      onChange={() => onChange({ ...value, equipment: value.equipment.includes(option.type)
        ? value.equipment.filter(type => type !== option.type) : [...value.equipment, option.type] })} />)}
    <Check label="I confirm this checklist matches the sensors and equipment installed on this device."
      checked={acknowledged} onChange={() => onAcknowledge(!acknowledged)} />
  </View>;
}
