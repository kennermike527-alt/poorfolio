# Android Dev Workflow (No Store Fee)

This is the proper app-dev flow to simulate mobile behavior on desktop while we keep costs at zero.

## 0) Tooling baseline

- Android Studio + Android Emulator
- Node + npm
- Expo CLI (via `npx`)

## 1) Daily development modes

### A) Fast UI iteration on desktop browser

```bash
npm run web:desktop
```

Open: `http://localhost:19006`

Use for quick layout, state, and copy iteration.

### B) Native-behavior simulation (desktop Android emulator)

1. Start an Android Virtual Device (Pixel class preferred).
2. In project:

```bash
npm run dev:android
```

This launches Expo and opens app in emulator with native runtime behavior.

### C) Real installable build (internal APK)

```bash
npm run build:android:preview
```

Use generated Expo build link to install and test end-to-end outside dev mode.

## 2) Click-flow validation checklist

For each release candidate, test these flows in emulator + APK:

1. App launch + hydration from local storage
2. Login/register gate + auto-boot account behavior
3. Add coin via search + holdings update
4. Portfolio chart + PnL refresh logic
5. Watchlist interactions
6. Share flow + permissions
7. Cold restart state consistency

## 3) Recommended cadence

- During build: emulator + hot reload
- Before handoff: internal APK + full click-flow checklist
- Before store submission: production build + screenshot pass + policy checklist

## 4) Commands (quick ref)

```bash
npm install
npm run web:desktop
npm run dev:android
npm run build:android:preview
npm run build:android:preview:ci
npm run build:android:prod
```

## 5) Notes

- No Google Play fee is needed for local dev, emulator, or internal APK installs.
- Google Play fee is only needed when we decide to publish publicly.
