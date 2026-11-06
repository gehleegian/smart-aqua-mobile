// Same public contract as the web client. The server remains the authority.
export function normalizeDeviceId(value: string) {
  return value.trim().toUpperCase();
}
export function validateDeviceId(deviceId: string) {
  if (!/^SAQ-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizeDeviceId(deviceId))) {
    return 'Enter the device ID printed on your enclosure, such as SAQ-7K3M-9R2X.';
  }
  return '';
}
