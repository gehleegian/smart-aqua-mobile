// Deferred on purpose: importing expo-notifications throws in Android Expo Go.
export const loadNotifications = () => import('expo-notifications');
