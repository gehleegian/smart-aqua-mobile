import { Redirect, useLocalSearchParams } from 'expo-router';

/** smartaqua://claim?d=<deviceId>&c=<claimCode> opened by the system camera: continue in Add device. */
export default function ClaimLinkScreen() {
  const { d, c } = useLocalSearchParams<{ d?: string; c?: string }>();
  return <Redirect href={{ pathname: '/add-device', params: { d: d ?? '', c: c ?? '' } }} />;
}
