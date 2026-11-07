import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, formatDateTime, Muted, type BadgeTone } from '@/components/ui';
import { subscribeToCommandState } from '@/services/firebase-service';
import { commandLabel, subscribeToCommandLog, type CommandLogEntry } from '@/services/monitoring-service';
import type { DeviceCommand, DeviceCommandAck } from '@/types/domain';
import {
  getCommandStatusText,
  getDeviceCommandStatus,
  NO_RESPONSE_EXPLANATION,
  type CommandStatus,
} from '@/utils/device-telemetry';

/** "No response" is neutral grey: live firmware does not acknowledge yet (web parity). */
export function commandTone(status: CommandStatus | CommandLogEntry['status']): BadgeTone {
  if (status === 'done') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'pending') return 'info';
  return 'neutral';
}

/** The latest command: pending → done / failed from commandAck/latest, or no response after 30 s. */
export function CommandStatusLine({ aquariumId }: { aquariumId: string }) {
  const [state, setState] = useState<{ command: DeviceCommand | null; ack: DeviceCommandAck | null }>({ command: null, ack: null });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => subscribeToCommandState(aquariumId, setState), [aquariumId]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const status = getDeviceCommandStatus(state.command, state.ack, now);
  if (status === 'none' || !state.command) return null;
  return (
    <View style={styles.line} testID="command-status">
      <View style={styles.row}>
        <ThemedText type="small">Last command: {commandLabel(state.command.type, state.command.state ?? null)}</ThemedText>
        <Badge label={getCommandStatusText(status)} tone={commandTone(status)} />
      </View>
      {status === 'failed' && state.ack?.error ? <Muted>Device error: {state.ack.error}</Muted> : null}
      {status === 'no_response' ? <Muted>{NO_RESPONSE_EXPLANATION}</Muted> : null}
    </View>
  );
}

const LOG_STATUS_TEXT: Record<CommandLogEntry['status'], string> = {
  pending: 'Waiting for device',
  done: 'Done',
  failed: 'Failed',
  no_response: 'No response',
};

/** FR19 command history: who, when, and the device acknowledgement. */
export function CommandHistory({ aquariumId }: { aquariumId: string }) {
  const [entries, setEntries] = useState<CommandLogEntry[]>([]);
  const [error, setError] = useState('');
  useEffect(() => subscribeToCommandLog(aquariumId, setEntries, (err) => setError(`Command history is unavailable (${err.message}).`)), [aquariumId]);
  if (error) return <Muted>{error}</Muted>;
  if (entries.length === 0) return <Muted>No commands yet.</Muted>;
  return (
    <View style={styles.list}>
      {entries.slice(0, 10).map((entry) => (
        <View key={entry.id} style={styles.entry}>
          <View style={styles.row}>
            <ThemedText type="smallBold">{commandLabel(entry.type, entry.state)}</ThemedText>
            <Badge label={LOG_STATUS_TEXT[entry.status]} tone={commandTone(entry.status)} />
          </View>
          <Muted>
            {formatDateTime(entry.requestedAt)} · {entry.source === 'schedule' ? 'Schedule' : entry.requestedByName}
            {entry.lateAck ? ' · confirmed late' : ''}
          </Muted>
          {entry.error ? <Muted>Device error: {entry.error}</Muted> : null}
        </View>
      ))}
      {entries.some((entry) => entry.status === 'no_response') ? <Muted>{NO_RESPONSE_EXPLANATION}</Muted> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { gap: 4, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  list: { gap: 10 },
  entry: { gap: 2 },
});
