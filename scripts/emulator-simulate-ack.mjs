#!/usr/bin/env node
// EMULATOR ONLY. Acknowledges the latest command of a tank the way the ESP32
// will (devices/{aquariumId}/commandAck/latest), so the app's
// pending -> done / failed status can be demonstrated without hardware.
// It uses the RTDB emulator's admin bypass, refuses anything but a demo-*
// project on localhost, and never writes telemetry.
//
//   node scripts/emulator-simulate-ack.mjs <aquariumId> [done|failed]
const [aquariumId, status = 'done'] = process.argv.slice(2);
const projectId = process.env.EMULATOR_PROJECT_ID || 'demo-smartaqua';
const host = process.env.RTDB_EMULATOR_HOST || '127.0.0.1:9000';

if (!aquariumId || !/^[A-Za-z0-9_-]+$/.test(aquariumId) || !['done', 'failed'].includes(status)) {
  console.error('Usage: node scripts/emulator-simulate-ack.mjs <aquariumId> [done|failed]');
  process.exit(1);
}
if (!projectId.startsWith('demo-') || !/^(127\.0\.0\.1|localhost):\d+$/.test(host)) {
  console.error('Refusing: only the local demo-* emulator is allowed.');
  process.exit(1);
}

const ns = `${projectId}-default-rtdb`;
const base = `http://${host}/devices/${aquariumId}`;
const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
const command = await (await fetch(`${base}/commands/latest.json?ns=${ns}`, { headers })).json();
if (!command?.commandId) {
  console.error(`No pending command at devices/${aquariumId}/commands/latest.`);
  process.exit(1);
}
const ack = {
  commandId: command.commandId,
  status,
  executedAt: { '.sv': 'timestamp' },
  ...(status === 'failed' ? { error: 'Simulated failure (emulator)' } : {}),
};
const response = await fetch(`${base}/commandAck/latest.json?ns=${ns}`, { method: 'PUT', headers, body: JSON.stringify(ack) });
if (!response.ok) {
  console.error(`RTDB emulator refused the write: ${response.status} ${await response.text()}`);
  process.exit(1);
}
console.log(`Acknowledged ${command.type} (${command.commandId}) as ${status}.`);
