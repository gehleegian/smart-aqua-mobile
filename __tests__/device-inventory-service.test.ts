import { collection, onSnapshot } from 'firebase/firestore';
import { onValue, ref } from 'firebase/database';
import { auth } from '@/firebase';
import { subscribeToDeviceInventory, type DeviceInventorySnapshot } from '@/services/device-inventory-service';

const mockUser = { uid: 'admin' };
const mockAuth = auth as unknown as { currentUser: { uid: string } | null; onAuthStateChanged: jest.Mock };
const mockProfile = jest.fn();
const mockAccess = jest.fn();
jest.mock('@/firebase', () => ({ auth: { currentUser: { uid: 'admin' }, onAuthStateChanged: jest.fn() }, db: {}, rtdb: {} }));
jest.mock('@/services/firebase-service', () => ({ getCurrentUserProfile: (...args: unknown[]) => mockProfile(...args), hasProtectedEmailAccess: (...args: unknown[]) => mockAccess(...args) }));
type Snapshot = { docs: { id: string; data: () => Record<string, unknown> }[] };
const listeners = new Map<string, (snapshot: Snapshot) => void>();
const stops: jest.Mock[] = [];
beforeEach(() => {
  jest.clearAllMocks(); listeners.clear(); stops.length = 0;
  mockAuth.currentUser = mockUser;
  mockProfile.mockResolvedValue({ role: 'Admin' }); mockAccess.mockResolvedValue(true);
  mockAuth.onAuthStateChanged.mockImplementation(() => { const stop = jest.fn(); stops.push(stop); return stop; });
  (collection as jest.Mock).mockImplementation((_db, path: string) => ({ path }));
  (ref as jest.Mock).mockImplementation((_db, path: string) => ({ path }));
  (onSnapshot as jest.Mock).mockImplementation((target: { path: string }, next: (snapshot: Snapshot) => void) => { listeners.set(target.path, next); const stop = jest.fn(); stops.push(stop); return stop; });
  (onValue as jest.Mock).mockImplementation(() => { const stop = jest.fn(); stops.push(stop); return stop; });
});
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
it('denies caretaker or unverified access before subscribing to inventory', async () => {
  mockProfile.mockResolvedValue({ role: 'User' });
  const fail = jest.fn(); const stop = subscribeToDeviceInventory(jest.fn(), fail);
  await settle(); expect(fail).toHaveBeenCalled(); expect(onSnapshot).not.toHaveBeenCalled(); stop();
  mockAccess.mockResolvedValue(false); fail.mockClear();
  subscribeToDeviceInventory(jest.fn(), fail); await settle();
  expect(fail).toHaveBeenCalled(); expect(onSnapshot).not.toHaveBeenCalled();
});
it('whitelists registry data, listens only to telemetry, and cleans up on session change', async () => {
  const updates: DeviceInventorySnapshot[] = [];
  const fail = jest.fn();
  const stop = subscribeToDeviceInventory(snapshot => updates.push(snapshot), fail);
  await settle();
  expect(fail.mock.calls.map(call => call[0]?.message)).toEqual([]);
  listeners.get('device_registry')!({ docs: [{ id: 'device', data: () => ({ status: 'claimed', aquariumId: 'tank', claimCode: 'never-retain' }) }] });
  listeners.get('aquarium_directory')!({ docs: [{ id: 'tank', data: () => ({ name: 'Tank', ownerId: 'owner', ownerName: 'Owner' }) }] });
  listeners.get('users')!({ docs: [] });
  expect(updates.at(-1)?.rows[0].aquariumName).toBe('Tank');
  expect(JSON.stringify(updates)).not.toContain('never-retain');
  expect((ref as jest.Mock).mock.calls.map(call => call[1])).toEqual(['.info/connected', '.info/serverTimeOffset', 'devices/tank/telemetry']);
  mockAuth.onAuthStateChanged.mock.calls[0][0](null);
  expect(fail).toHaveBeenCalled(); expect(stops.every(fn => fn.mock.calls.length > 0)).toBe(true);
  stop();
});
