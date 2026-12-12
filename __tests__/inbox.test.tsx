import { act, createElement } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import * as firestore from 'firebase/firestore';

import InboxScreen from '@/app/(tabs)/inbox';
import { useUnreadBadge } from '@/hooks/use-unread-count';
import { markAllNotificationsRead, setNotificationRead } from '@/services/inbox-service';
import { notificationIdFromData, routeForNotificationData } from '@/services/push-service';
import { safeView } from '@/services/last-view';
import { routeForPage } from '@/utils/notification-routes';

const mockPush = jest.fn();
const mockMarkAlert = jest.fn<Promise<void>, [string]>(() => Promise.resolve());

jest.mock('@/firebase', () => ({ auth: { currentUser: { uid: 'u1' } }, db: {} }));
jest.mock('@/firebase-emulators', () => ({ usingEmulators: false }));
jest.mock('@/context/auth-context', () => ({ useAuth: () => ({ user: { uid: 'u1' } }) }));
jest.mock('@/services/monitoring-service', () => ({ markAlertRead: (id: string) => mockMarkAlert(id) }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), Stack: { Screen: () => null } }));
jest.mock('@/global.css', () => ({}));
jest.mock('@/components/app-icon', () => ({ AppIcon: () => null }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: unknown }) => children, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const mock = (fn: unknown) => fn as jest.Mock;
type Snapshot = { docs: { id: string; data: () => Record<string, unknown> }[]; size: number };
let listeners: { constraints: unknown[]; next: (snapshot: Snapshot) => void }[] = [];
const snapshot = (items: Record<string, unknown>[]): Snapshot => ({
  size: items.length,
  docs: items.map((item) => ({ id: String(item.id), data: () => item })),
});
const note = (id: string, extra: Record<string, unknown> = {}) => ({
  id, recipientUid: 'u1', type: 'alert', title: `Title ${id}`, body: 'Body', severity: 'warning',
  link: { page: 'reports', aquariumId: 'tankA' }, read: false, readAt: null, createdAt: 1000, ...extra,
});

beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  listeners = [];
  mock(firestore.collection).mockImplementation((_db, name) => name);
  mock(firestore.doc).mockImplementation((_db, name, id) => `${name}/${id}`);
  mock(firestore.where).mockImplementation((...args) => ['where', ...args]);
  mock(firestore.orderBy).mockImplementation((...args) => ['orderBy', ...args]);
  mock(firestore.limit).mockImplementation((value) => ['limit', value]);
  mock(firestore.query).mockImplementation((_collection, ...constraints) => constraints);
  mock(firestore.onSnapshot).mockImplementation((constraints, next) => {
    listeners.push({ constraints, next });
    return () => undefined;
  });
  mock(firestore.updateDoc).mockImplementation(() => Promise.resolve());
});

let tree: ReactTestRenderer;
afterEach(async () => { await act(async () => tree?.unmount()); tree = undefined as never; });
const content = () => JSON.stringify(tree.toJSON());
const byId = (id: string) => tree.root.findAll((node) => node.props.testID === id && typeof node.type !== 'string')[0];

it('lists my notifications newest first and updates live', async () => {
  await act(async () => { tree = create(createElement(InboxScreen)); });
  expect(listeners[0].constraints).toEqual([['where', 'recipientUid', '==', 'u1'], ['orderBy', 'createdAt', 'desc'], ['limit', 50]]);
  await act(async () => listeners[0].next(snapshot([note('n1')])));
  expect(content()).toContain('Title n1');
  await act(async () => listeners[0].next(snapshot([note('n2'), note('n1')])));
  expect(content()).toContain('Title n2');
});

it('opens the matching screen and marks the notification and its alert read', async () => {
  await act(async () => { tree = create(createElement(InboxScreen)); });
  await act(async () => listeners[0].next(snapshot([note('n1', { sourceAlertId: 'alert1' })])));
  await act(async () => byId('inbox-open-n1').props.onPress());
  expect(mockPush).toHaveBeenCalledWith('/tank/tankA/reports');
  expect(firestore.updateDoc).toHaveBeenCalledWith('notifications/n1', { read: true, readAt: expect.any(Number) });
  expect(mockMarkAlert).toHaveBeenCalledWith('alert1');
});

it('toggles back to unread with a null readAt', async () => {
  await act(async () => { tree = create(createElement(InboxScreen)); });
  await act(async () => listeners[0].next(snapshot([note('n1', { read: true, readAt: 5 })])));
  await act(async () => byId('inbox-toggle-n1').props.onPress());
  expect(firestore.updateDoc).toHaveBeenCalledWith('notifications/n1', { read: false, readAt: null });
  expect(byId('inbox-mark-all')).toBeUndefined();
});

it('writes an integer readAt', async () => {
  await setNotificationRead('n1', true);
  expect(Number.isInteger(mock(firestore.updateDoc).mock.calls[0][1].readAt)).toBe(true);
});

it('marks all unread notifications read in one batch', async () => {
  const update = jest.fn();
  const commit = jest.fn(() => Promise.resolve());
  mock(firestore.writeBatch).mockReturnValue({ update, commit });
  mock(firestore.getDocs).mockResolvedValue({ empty: false, size: 2, docs: [{ ref: 'a' }, { ref: 'b' }] });
  await markAllNotificationsRead('u1');
  expect(update).toHaveBeenCalledTimes(2);
  expect(update).toHaveBeenCalledWith('a', { read: true, readAt: expect.any(Number) });
  expect(commit).toHaveBeenCalledTimes(1);
});

it('keeps a live unread badge', async () => {
  let badge = '';
  function Probe() { badge = useUnreadBadge(); return null; }
  await act(async () => { tree = create(createElement(Probe)); });
  expect(listeners[0].constraints).toEqual([['where', 'recipientUid', '==', 'u1'], ['where', 'read', '==', false], ['limit', 100]]);
  await act(async () => listeners[0].next(snapshot([note('n1'), note('n2')])));
  expect(badge).toBe('2');
  await act(async () => listeners[0].next(snapshot([])));
  expect(badge).toBe('');
});

it.each([
  ['alerts', 'tankA', '/alerts'],
  ['maintenance', 'tankA', '/tank/tankA'],
  ['reports', 'tankA', '/tank/tankA/reports'],
  ['reports', undefined, '/inbox'],
  ['team', undefined, '/team'],
  ['aquariums', 'tankA', '/tank/tankA'],
  ['aquariums', undefined, '/dashboard'],
  ['automation', 'tankA', '/tank/tankA'],
  ['settings', undefined, '/settings'],
  ['unknown', 'tankA', '/tank/tankA'],
  ['unknown', '../x', '/inbox'],
])('maps web page %s (%s) to %s', (page, aquariumId, route) => {
  expect(routeForPage(page, aquariumId)).toBe(route);
});

it('routes push data by page and reads its notification id', () => {
  const data = { notificationId: 'abc123', page: 'team', aquariumId: 'tankA' };
  expect(routeForNotificationData(data)).toBe('/team');
  expect(notificationIdFromData(data)).toBe('abc123');
  expect(notificationIdFromData({ notificationId: 'a/b' })).toBeNull();
  expect(routeForNotificationData({ notificationId: 'abc123' })).toBe('/inbox');
  expect(routeForNotificationData({ aquariumId: 'tankA' })).toBe('/tank/tankA');
  expect(routeForNotificationData({})).toBeNull();
  expect(safeView('/inbox')).toBe('/inbox');
});
