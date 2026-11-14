import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Muted } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { alertDateKey, calendarDays, displayAlertDate, shiftCalendarMonth } from '@/utils/alerts-presentation';

export function AlertDateFilter({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => alertDateKey(Date.now()).slice(0, 7));
  return <>
    <View style={styles.filterRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose alert date" testID="alert-date-filter"
        onPress={() => { setMonth((value || alertDateKey(Date.now())).slice(0, 7)); setOpen(true); }}
        style={[styles.dateButton, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
        <AppIcon name="calendar" size={18} />
        <ThemedText type="smallBold" style={styles.copy}>{value ? displayAlertDate(value) : 'All dates'}</ThemedText>
        <AppIcon name="down" size={16} />
      </Pressable>
      {value ? <Button label="Clear" variant="ghost" compact onPress={() => onChange('')} /> : null}
    </View>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close calendar" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <SafeAreaView edges={['bottom']} style={[styles.sheet, { backgroundColor: theme.panel }]} accessibilityViewIsModal>
          <ScrollView bounces={false}>
          <Card title="Choose alert date" right={<Button label="Done" variant="ghost" compact onPress={() => setOpen(false)} />} style={styles.calendarCard}>
            <Muted>Filter recent loaded alerts by last-seen date (UTC+8).</Muted>
            <View style={styles.monthRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Previous month" style={styles.monthButton} onPress={() => setMonth(shiftCalendarMonth(month, -1))}><AppIcon name="back" /></Pressable>
              <ThemedText type="default" style={styles.monthTitle}>{new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en', { timeZone: 'UTC', month: 'long', year: 'numeric' })}</ThemedText>
              <Pressable accessibilityRole="button" accessibilityLabel="Next month" style={styles.monthButton} onPress={() => setMonth(shiftCalendarMonth(month, 1))}><AppIcon name="chevron" /></Pressable>
            </View>
            <View style={styles.grid}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <View key={index} style={styles.day}><Muted>{day}</Muted></View>)}
              {calendarDays(month).map((date) => <Pressable key={date} accessibilityRole="button"
                accessibilityLabel={displayAlertDate(date)} accessibilityState={{ selected: value === date }}
                onPress={() => { onChange(date); setOpen(false); }}
                style={[styles.day, { backgroundColor: date === value ? theme.accentStrong : 'transparent', borderRadius: 12 }]}>
                <ThemedText type="smallBold" style={{ color: date === value ? theme.onAccent : date.startsWith(month) ? theme.text : theme.textSecondary, opacity: date.startsWith(month) ? 1 : 0.45 }}>{Number(date.slice(-2))}</ThemedText>
              </Pressable>)}
            </View>
            <Button label="Show all dates" variant="secondary" onPress={() => { onChange(''); setOpen(false); }} />
          </Card>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  copy: { flex: 1 },
  dateButton: { flex: 1, flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 48, paddingHorizontal: 14, borderWidth: 1, borderRadius: 14 },
  backdrop: { flex: 1, backgroundColor: '#00000099', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, maxWidth: 500, maxHeight: '90%', width: '100%', alignSelf: 'center', overflow: 'hidden' },
  calendarCard: { borderWidth: 0, backgroundColor: 'transparent' },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  monthTitle: { flex: 1, textAlign: 'center', fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  day: { width: '14.2857%', minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
