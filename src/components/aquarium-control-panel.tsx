import { useState } from 'react';
import {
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
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useAquariumControl } from '@/hooks/use-aquarium-control';
import { useTheme } from '@/hooks/use-theme';
import type { Aquarium, AutomationSettings, SystemField, SystemMode } from '@/types/domain';
import { formatAutomationTime, hasSavedSchedule } from '@/utils/aquarium-control';
import { CommandStatusLine } from '@/components/command-status';
import { DisclosureCard } from '@/components/disclosure-card';
import { SCHEDULE_TIME_ZONE } from '@/utils/schedule';

type Props = {
  aquarium: Aquarium;
  onChanged: () => void;
  /** Owners edit the mode and schedules; caretakers send commands and view schedules (RTDB/Firestore rules). */
  canEditSchedule: boolean;
};

export function AquariumControlPanel({ aquarium, onChanged, canEditSchedule }: Props) {
  const theme = useTheme();
  const controls = useAquariumControl(aquarium, onChanged);
  const savedSchedule = hasSavedSchedule(aquarium);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AutomationSettings>(controls.settings);

  const openEditor = () => {
    setDraft(controls.settings);
    setEditing(true);
  };

  const saveEditor = async () => {
    const saved = await controls.saveSchedule(draft);
    if (saved) setEditing(false);
  };

  return (
    <View style={[styles.panel, { borderColor: theme.border, backgroundColor: theme.panel }]}>
      <View style={styles.sectionHeader}>
        <View style={styles.flexOne}>
          <ThemedText type="default" style={styles.sectionTitle}>Device controls</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Manage this aquarium&apos;s equipment.
          </ThemedText>
        </View>
        <View style={[styles.modeBadge, { backgroundColor: theme.accentSoft }]}>
          <ThemedText type="smallBold" style={{ color: theme.accent }}>
            {controls.mode === 'manual' ? 'MANUAL' : 'AUTOMATION'}
          </ThemedText>
        </View>
      </View>

      {controls.error ? (
        <View style={[styles.errorBox, { borderColor: theme.danger }]}>
          <ThemedText type="small" style={{ color: theme.danger }}>{controls.error}</ThemedText>
        </View>
      ) : null}

      {canEditSchedule ? <View style={[styles.segmented, { borderColor: theme.border }]}>
        {(['manual', 'automation'] as SystemMode[]).map((mode) => {
          const active = controls.mode === mode;
          return (
            <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled: controls.busy }}
              disabled={controls.busy}
              onPress={() => void controls.changeMode(mode)}
              style={[
                styles.segment,
                active && { backgroundColor: theme.accentStrong },
                controls.busy && styles.disabled,
              ]}>
              <ThemedText type="smallBold" style={active ? styles.whiteText : undefined}>
                {mode === 'manual' ? 'Manual' : 'Automation'}
              </ThemedText>
            </Pressable>
          );
        })}
      </View> : null}

      <View style={styles.controlCard}>
        <ThemedText type="smallBold">Manual controls</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          Overrides last until the next scheduled change, including in Automation mode.
        </ThemedText>

        {(['feeder', 'light', 'filter'] as SystemField[]).map((field) => {
          const display = controls.actionDisplays[field];
          return (
            <View key={field} style={[styles.controlRow, { borderTopColor: theme.border }]}>
              <View style={styles.flexOne}>
                <ThemedText type="smallBold" style={styles.capitalize}>{field}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{display.status}</ThemedText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${display.label} ${field}`}
                testID={`control-${field}`}
                disabled={display.disabled}
                accessibilityState={{ disabled: display.disabled }}
                onPress={() => void controls.runManualAction(field)}
                style={[
                  styles.compactButton,
                  { backgroundColor: theme.accentStrong },
                  display.disabled && styles.disabled,
                ]}>
                <ThemedText type="smallBold" style={styles.whiteText}>{display.label}</ThemedText>
              </Pressable>
            </View>
          );
        })}
        <CommandStatusLine aquariumId={aquarium.id} />
      </View>

      <DisclosureCard title="Automation schedule" icon="calendar" inset
        summary={`${!savedSchedule ? 'Not set' : controls.settings.enabled ? 'Enabled' : 'Disabled'} · ${SCHEDULE_TIME_ZONE}`}>
        <View style={styles.sectionHeader}>
          <View style={styles.flexOne}>
            <ThemedText type="smallBold">Automation schedule</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {!savedSchedule ? 'No schedule set' : controls.settings.enabled ? 'Enabled' : 'Disabled'} · {SCHEDULE_TIME_ZONE} time
              {canEditSchedule ? '' : ' · view only (owners edit schedules)'}
            </ThemedText>
          </View>
          {canEditSchedule ? <Pressable
            accessibilityRole="button"
            disabled={controls.busy}
            onPress={openEditor}
            style={[styles.outlineButton, { borderColor: theme.border }, controls.busy && styles.disabled]}>
            <ThemedText type="smallBold">{savedSchedule ? 'Edit' : 'Set schedule'}</ThemedText>
          </Pressable> : null}
        </View>

        {savedSchedule ? <>
          <ScheduleRow label="Feeding" value={controls.settings.feedingTimes.map(formatAutomationTime).join(', ')} />
          <ScheduleRow label="Light" value={`${formatAutomationTime(controls.settings.lightOnTime)} – ${formatAutomationTime(controls.settings.lightOffTime)}`} />
          <ScheduleRow label="Filtration" value={`${formatAutomationTime(controls.settings.filtrationStartTime)} for ${controls.settings.filtrationRuntimeHours}h`} />
        </> : (
          <ThemedText type="small" themeColor="textSecondary">
            The device runs no automatic feeding, lighting or filtration until an owner saves a schedule.
          </ThemedText>
        )}

        {canEditSchedule && savedSchedule ? <Pressable
          accessibilityRole="button"
          disabled={controls.busy}
          onPress={() => void controls.toggleAutomation()}
          style={[
            styles.fullButton,
            { backgroundColor: controls.settings.enabled ? theme.warning : theme.success },
            controls.busy && styles.disabled,
          ]}>
          <ThemedText type="smallBold" style={{ color: theme.background }}>
            {controls.settings.enabled ? 'Disable Automation' : 'Enable Automation'}
          </ThemedText>
        </Pressable> : null}
      </DisclosureCard>

      <ThemedText type="small" themeColor="textSecondary">
        Physical operation still depends on an online ESP32 and correctly wired equipment.
      </ThemedText>

      <AutomationEditor
        visible={editing}
        aquariumName={aquarium.name}
        draft={draft}
        saving={controls.busy}
        error={controls.error}
        onChange={setDraft}
        onClose={() => setEditing(false)}
        onSave={() => void saveEditor()}
      />
    </View>
  );
}

function ScheduleRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.scheduleRow}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <ThemedText type="smallBold" style={styles.scheduleValue}>{value || 'Not set'}</ThemedText>
    </View>
  );
}

function AutomationEditor({
  visible,
  aquariumName,
  draft,
  saving,
  error,
  onChange,
  onClose,
  onSave,
}: {
  visible: boolean;
  aquariumName: string;
  draft: AutomationSettings;
  saving: boolean;
  error: string;
  onChange: (settings: AutomationSettings) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const theme = useTheme();

  const updateFeedingTime = (index: number, value: string) => {
    onChange({
      ...draft,
      feedingTimes: draft.feedingTimes.map((time, timeIndex) =>
        timeIndex === index ? value : time
      ),
    });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.modalScreen, { backgroundColor: theme.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <SafeAreaView style={styles.modalSafeArea}>
          <ScrollView contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
            <View style={styles.sectionHeader}>
              <View style={styles.flexOne}>
                <ThemedText type="subtitle" style={styles.modalTitle}>Automation settings</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">{aquariumName}</ThemedText>
              </View>
              <Pressable onPress={onClose} style={[styles.outlineButton, { borderColor: theme.border }]}>
                <ThemedText type="smallBold">Close</ThemedText>
              </Pressable>
            </View>

            {error ? (
              <View style={[styles.errorBox, { borderColor: theme.danger }]}>
                <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText>
              </View>
            ) : null}

            <ThemedView type="panel" style={[styles.formCard, { borderColor: theme.border }]}>
              <View style={styles.sectionHeader}>
                <ThemedText type="smallBold">Feeding times</ThemedText>
                <Pressable
                  disabled={saving}
                  onPress={() => onChange({ ...draft, feedingTimes: [...draft.feedingTimes, '12:00'] })}
                  style={[styles.outlineButton, { borderColor: theme.border }, saving && styles.disabled]}>
                  <ThemedText type="smallBold">Add time</ThemedText>
                </Pressable>
              </View>

              {draft.feedingTimes.map((time, index) => (
                <View key={index} style={styles.timeRow}>
                  <TimeInput label={`Feeding ${index + 1}`} value={time} onChange={(value) => updateFeedingTime(index, value)} />
                  <Pressable
                    disabled={saving || draft.feedingTimes.length === 1}
                    onPress={() => onChange({
                      ...draft,
                      feedingTimes: draft.feedingTimes.filter((_, timeIndex) => timeIndex !== index),
                    })}
                    style={[
                      styles.removeButton,
                      { borderColor: theme.danger },
                      (saving || draft.feedingTimes.length === 1) && styles.disabled,
                    ]}>
                    <ThemedText type="smallBold" style={{ color: theme.danger }}>Remove</ThemedText>
                  </Pressable>
                </View>
              ))}

              <TimeInput label="Light on" value={draft.lightOnTime} onChange={(value) => onChange({ ...draft, lightOnTime: value })} />
              <TimeInput label="Light off" value={draft.lightOffTime} onChange={(value) => onChange({ ...draft, lightOffTime: value })} />
              <TimeInput label="Filtration start" value={draft.filtrationStartTime} onChange={(value) => onChange({ ...draft, filtrationStartTime: value })} />

              <View style={styles.inputGroup}>
                <ThemedText type="small" themeColor="textSecondary">Runtime hours (1–24)</ThemedText>
                <TextInput
                  value={Number.isFinite(draft.filtrationRuntimeHours) ? String(draft.filtrationRuntimeHours) : ''}
                  onChangeText={(value) => onChange({
                    ...draft,
                    filtrationRuntimeHours: value.trim() ? Number(value) : Number.NaN,
                  })}
                  keyboardType="number-pad"
                  editable={!saving}
                  style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.backgroundElement }]}
                  placeholderTextColor={theme.textSecondary}
                />
              </View>
            </ThemedView>

            <Pressable
              disabled={saving}
              onPress={onSave}
              style={[styles.fullButton, { backgroundColor: theme.accentStrong }, saving && styles.disabled]}>
              <ThemedText type="smallBold" style={styles.whiteText}>
                {saving ? 'Saving…' : 'Save Schedule'}
              </ThemedText>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function TimeInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.inputGroup, styles.flexOne]}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <TextInput
        value={value}
        onChangeText={onChange}
        maxLength={5}
        keyboardType="numbers-and-punctuation"
        placeholder="HH:MM"
        placeholderTextColor={theme.textSecondary}
        style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.backgroundElement }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: 20, padding: 18, gap: 18 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  sectionTitle: { fontWeight: '700' },
  flexOne: { flex: 1 },
  modeBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  errorBox: { borderWidth: 1, borderRadius: 12, padding: Spacing.two, backgroundColor: 'rgba(127, 29, 29, 0.18)' },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 4, gap: 4 },
  segment: { flex: 1, borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
  whiteText: { color: '#082f49' }, // text on the sky-blue fill
  disabled: { opacity: 0.45 },
  controlCard: { gap: 12 },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two },
  capitalize: { textTransform: 'capitalize' },
  compactButton: { minWidth: 96, maxWidth: '48%', minHeight: 48, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  outlineButton: { borderWidth: 1, borderRadius: 12, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  fullButton: { borderRadius: 14, minHeight: 50, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  scheduleRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three },
  scheduleValue: { flex: 1, textAlign: 'right' },
  modalScreen: { flex: 1 },
  modalSafeArea: { flex: 1 },
  modalContent: { padding: Spacing.three, gap: Spacing.three, width: '100%', maxWidth: 680, alignSelf: 'center' },
  modalTitle: { fontSize: 24, lineHeight: 30 },
  formCard: { borderWidth: 1, borderRadius: 18, padding: Spacing.three, gap: Spacing.three },
  timeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: Spacing.two },
  inputGroup: { gap: Spacing.one },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, fontSize: 16 },
  removeButton: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 11 },
});
