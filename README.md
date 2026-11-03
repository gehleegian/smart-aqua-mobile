# SmartAqua Pro Mobile

Mobile-friendly Expo SDK 57 application for the SmartAqua Pro aquarium monitoring and automation project.

The mobile app uses the same Firebase Authentication, Cloud Firestore collections, Realtime Database paths, user roles, and aquarium ownership rules as the web application.

## Local setup

1. Install dependencies:

   ```powershell
   npm install
   ```

2. Copy `.env.example` to `.env` and enter the same Firebase web-app configuration used by `smart-aqua-pro-v1`.

3. Start Expo:

   ```powershell
   npm start
   ```

4. Open the project using Expo Go with SDK 57, an Android/iOS simulator, or the Expo web target.

## Firebase environment variables

The application expects these local variables:

- `EXPO_PUBLIC_FIREBASE_API_KEY`
- `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `EXPO_PUBLIC_FIREBASE_PROJECT_ID`
- `EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `EXPO_PUBLIC_FIREBASE_APP_ID`
- `EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID`
- `EXPO_PUBLIC_FIREBASE_DATABASE_URL`

The `.env` file is ignored by Git. Do not commit private keys, service-account files, passwords, or authentication tokens.

## Role behavior

- User/Caretaker: sees only aquariums assigned to the authenticated account, subscribes only to those device paths, and can use the same manual and automation controls as the web application.
- Administrator: sees account and aquarium ownership directory information only. Live readings and device controls are unavailable.

Manual commands use the shared Realtime Database paths under `devices/{aquariumId}`. Automation settings remain in the aquarium Firestore document and are synchronized to the device control profile.

Missing device readings display as unavailable. The application does not generate mock or random telemetry.
