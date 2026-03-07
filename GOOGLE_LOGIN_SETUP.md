# Google Social Login Setup (Poorfolio)

This project now supports **Google OAuth login** in the auth screen.

## 1) Create OAuth credentials in Google Cloud

1. Open Google Cloud Console → APIs & Services → Credentials.
2. Configure OAuth consent screen (External is fine for testing).
3. Create these OAuth client IDs:
   - **Web application** (for web + Expo proxy/dev)
   - **Android** (package: `com.galt.poorfolio` + signing SHA-1)
   - **iOS** (bundle: `com.galt.poorfolio`)

> For Android SHA-1, use your signing key used by EAS (or local debug key for local testing).

## 2) Add client IDs to app config

Edit `app.json`:

```json
"expo": {
  "extra": {
    "googleAuth": {
      "expoClientId": "YOUR_EXPO_OR_WEB_CLIENT_ID",
      "androidClientId": "YOUR_ANDROID_CLIENT_ID",
      "iosClientId": "YOUR_IOS_CLIENT_ID",
      "webClientId": "YOUR_WEB_CLIENT_ID"
    }
  }
}
```

## 3) Restart app/dev server

```bash
npm run dev:android:emulator
# or
npm run web:desktop
```

## 4) Test login

1. Open auth screen.
2. Tap **Continue with Google**.
3. Complete OAuth.
4. App should log in and persist the session locally.

## Notes

- If IDs are not configured, the Google button is disabled and app shows a config hint.
- Local email/password login remains available as fallback.
