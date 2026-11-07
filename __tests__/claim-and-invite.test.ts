import { parseClaimUri, validateManualClaim } from '@/utils/claim-uri';
import { inviteLinks, parseInviteToken } from '@/utils/invite-link';
import { routeForNotificationData } from '@/services/push-service';

describe('device label QR', () => {
  it('parses smartaqua://claim with the device ID and claim code', () => {
    expect(parseClaimUri('smartaqua://claim?d=saq-7k3m-9r2x&c=abcd-2345')).toEqual({ deviceId: 'SAQ-7K3M-9R2X', claimCode: 'ABCD2345' });
  });
  it('rejects other QR codes, missing codes and ambiguous characters', () => {
    expect(parseClaimUri('https://example.com/?d=SAQ-7K3M-9R2X&c=ABCD2345')).toBeNull();
    expect(parseClaimUri('smartaqua://claim?d=SAQ-7K3M-9R2X')).toBeNull();
    expect(parseClaimUri('smartaqua://claim?d=SAQ-7K3M-9R2X&c=ABCD0O1I')).toBeNull();
  });
  it('explains a bad manual entry instead of calling the server', () => {
    expect(validateManualClaim('SAQ-1', 'ABCD2345')).toBe('Device ID looks like SAQ-XXXX-XXXX.');
    expect(validateManualClaim('SAQ-7K3M-9R2X', 'ABC')).toBe('The claim code has 8 letters and numbers.');
  });
});

describe('invite links', () => {
  const token = 'q1W2e3R4t5Y6u7I8o9P0a1S2d3F4g5H6j7K8l9Z0x1C';
  it('accepts the app scheme, the legacy scheme, an https link or a bare token', () => {
    for (const input of [`smartaqua://invite/${token}`, `smartaquamobile://invite/${token}`, `https://smartaqua.example/invite/${token}?x=1`, token]) {
      expect(parseInviteToken(input)).toBe(token);
    }
  });
  it('rejects junk', () => {
    expect(parseInviteToken('smartaqua://invite/../../etc')).toBeNull();
    expect(parseInviteToken('short')).toBeNull();
  });
  it('builds the web link from the invite path and the app link from the token', () => {
    expect(inviteLinks(`/invite/${token}`, token, 'http://localhost:3000/')).toEqual({
      https: `http://localhost:3000/invite/${token}`,
      app: `smartaqua://invite/${token}`,
    });
  });
});

describe('notification deep links', () => {
  it('opens the tank named in the FCM data payload', () => {
    expect(routeForNotificationData({ kind: 'alert', aquariumId: 'aq_123', alertId: 'x' })).toBe('/tank/aq_123');
  });
  it('ignores payloads without a safe aquarium id', () => {
    expect(routeForNotificationData({ kind: 'alert' })).toBeNull();
    expect(routeForNotificationData({ aquariumId: '../admin' })).toBeNull();
    expect(routeForNotificationData(null)).toBeNull();
  });
});
