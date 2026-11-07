import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Choice, Field, Message, Muted, Screen } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { claimDevice } from '@/services/device-claim-service';
import { useOrg } from '@/services/org-context';
import { parseClaimUri, validateManualClaim, type ClaimPayload } from '@/utils/claim-uri';

type Step = 'wifi' | 'identify' | 'details';
const STEP_LABEL: Record<Step, string> = { wifi: '1 · Wi-Fi', identify: '2 · Scan label', details: '3 · Name it' };

/**
 * Claim flow (web parity, docs/access-model.md): Wi-Fi first, then the label QR
 * (smartaqua://claim?d=…&c=…) or the ID and code typed in, then the tank name.
 * The first claim creates the owner's organization. claimDevice re-checks all of it.
 */
export default function AddDeviceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ d?: string; c?: string }>();
  const { memberships, active } = useOrg();
  const ownedOrg = active?.role === 'owner' ? active : memberships.find((item) => item.role === 'owner') ?? null;
  const firstClaim = !ownedOrg;
  const [step, setStep] = useState<Step>('wifi');
  const [mode, setMode] = useState<'scan' | 'manual'>('scan');
  // Opened from the label QR with the system camera (smartaqua://claim?d=…&c=…).
  const [payload, setPayload] = useState<ClaimPayload | null>(() => {
    if (!params.d || !params.c) return null;
    const result = validateManualClaim(params.d, params.c);
    return typeof result === 'string' ? null : result;
  });
  const [deviceIdInput, setDeviceIdInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [aquariumName, setAquariumName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const scannedRef = useRef(false);

  const accept = (next: ClaimPayload) => {
    setPayload(next);
    setError('');
    setStep('details');
  };

  const onScan = ({ data }: { data: string }) => {
    if (scannedRef.current) return;
    const parsed = parseClaimUri(data);
    if (parsed) {
      scannedRef.current = true;
      accept(parsed);
    } else {
      setError('That QR code is not a SmartAqua device label.');
    }
  };

  const submit = async () => {
    if (!payload) return;
    if (!aquariumName.trim()) {
      setError('Give the aquarium a name.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await claimDevice(payload, {
        aquariumName,
        ...(firstClaim ? { orgName } : {}),
        ...(ownedOrg ? { orgId: ownedOrg.orgId } : {}),
      });
      router.replace(`/setup/${result.aquariumId}`);
    } catch (claimError) {
      setError(claimError instanceof Error ? claimError.message : 'The device could not be added.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen title="Add a device" eyebrow={STEP_LABEL[step].toUpperCase()} back>
      <Message text={error} tone="danger" />

      {step === 'wifi' ? (
        <Card title="Connect the device to Wi-Fi">
          <Muted>1. Power on the SmartAqua device. It opens a hotspot named SmartAqua-XXXX.</Muted>
          <Muted>2. On this phone, open Wi-Fi settings and join the SmartAqua-XXXX hotspot first.</Muted>
          <Muted>3. A setup page opens (or go to 192.168.4.1). Choose your home or shop Wi-Fi and enter its password.</Muted>
          <Muted>4. When the device light shows it is online, rejoin your normal Wi-Fi and continue here.</Muted>
          <Muted>The device keeps your Wi-Fi password; the app never sees it.</Muted>
          {payload ? <Message text={`Label scanned: ${payload.deviceId}`} tone="success" /> : null}
          <Button label="The device is online" testID="wifi-done" onPress={() => setStep(payload ? 'details' : 'identify')} />
        </Card>
      ) : null}

      {step === 'identify' ? (
        <Card title="Find the device label">
          <Choice options={[{ value: 'scan', label: 'Scan QR' }, { value: 'manual', label: 'Type ID and code' }]} value={mode} onChange={(next) => { setError(''); setMode(next); }} />
          {mode === 'scan' ? (
            !permission ? <Muted>Checking camera access…</Muted> : !permission.granted ? (
              <>
                <Muted>The camera is used only to read the QR label on the device.</Muted>
                <Button label="Allow camera" onPress={() => void requestPermission()} />
                {permission.canAskAgain === false ? <Muted>Camera access is blocked. Allow it in the phone settings, or type the ID and code.</Muted> : null}
              </>
            ) : (
              <View style={styles.camera}>
                <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
              </View>
            )
          ) : (
            <>
              <Field label="Device ID" value={deviceIdInput} onChangeText={setDeviceIdInput} autoCapitalize="characters" autoCorrect={false} placeholder="SAQ-XXXX-XXXX" testID="claim-device-id" />
              <Field label="Claim code (8 characters on the label)" value={codeInput} onChangeText={setCodeInput} autoCapitalize="characters" autoCorrect={false} placeholder="ABCD2345" testID="claim-code" />
              <Button label="Continue" testID="claim-manual-continue" onPress={() => {
                const result = validateManualClaim(deviceIdInput, codeInput);
                if (typeof result === 'string') setError(result);
                else accept(result);
              }} />
            </>
          )}
          <Muted>Keep the claim code private: anyone with the ID and code can claim an unclaimed device.</Muted>
        </Card>
      ) : null}

      {step === 'details' && payload ? (
        <Card title="Name your aquarium">
          <ThemedText type="small">Device {payload.deviceId}</ThemedText>
          <Field label="Aquarium name" value={aquariumName} onChangeText={setAquariumName} placeholder="Front counter tank" testID="claim-aquarium-name" />
          {firstClaim ? (
            <Field
              label="Organization name (optional)"
              hint="Your first device creates your organization, for example your shop. You become its owner and can invite caretakers. Leave it empty for a personal organization."
              value={orgName}
              onChangeText={setOrgName}
              placeholder="Davao Pet Shop"
              testID="claim-org-name"
            />
          ) : <Muted>It will be added to {ownedOrg?.org.name}.</Muted>}
          <Button label="Add device" testID="claim-submit" busy={submitting} onPress={() => void submit()} />
          <Button label="Scan a different label" variant="ghost" disabled={submitting} onPress={() => { scannedRef.current = false; setPayload(null); setStep('identify'); }} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  camera: { height: 280, borderRadius: 16, overflow: 'hidden', marginVertical: Spacing.two, backgroundColor: '#000' },
});
