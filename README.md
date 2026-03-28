# Poorfolio (v1 MVP)

A lean, Android-first crypto portfolio tracker built with Expo / React Native.

## What v1 includes

- Manual portfolio entries (coin, amount, buy price, **buy date**)
- Search + add **any coin** from open market catalog (CoinGecko-backed, CoinMarketCap-style coverage)
- Ranked search + symbol disambiguation (`symbol · id`) + “show more” result pagination
- Live prices + 24h change for tracked coins
- Portfolio value + PnL summary
- **Default top card growth graph** (portfolio history rebuilt from buy dates + historical coin prices)
- **Pro dashboard polish** (clearer metric hierarchy, details panel, allocation bars)
- Interactive chart scrub (`vs now` delta + sentiment strip)
- Automatic price refresh every 60 seconds (while app is active)
- Local auth gate (register/login) + optional **Google social login**
- Optional cross-device cloud sync (Supabase-backed)
- Watchlist screen
- Asset detail drawer (per-asset overview + transaction history)
- Edit/delete transaction history per asset
- Screenshot warning for green-balance flex moments
- Local alert engine (create rules, trigger checks on refresh, rule history)
- In-app diagnostics (feed health, cloud sync state, local analytics/crash logs)
- Ad placeholders:
  - banner placeholder blocks
  - interstitial placeholder trigger button

## Run locally

```bash
cd poorfolio
npm install
npm run android
```

or

```bash
npm start
```

## Notes

- Holdings + local user/session are persisted with AsyncStorage.
- Auth is local-first with optional Google OAuth login client-side.
- Optional cloud sync (Supabase) for cross-device holdings state.
- First launch auto-bootstraps a local account/session (`autoboot@poorfolio.app`) so no manual signup blocker.
- Google OAuth configuration steps: `GOOGLE_LOGIN_SETUP.md`.
- Cloud sync setup steps: `CLOUD_SYNC_SETUP.md`.
- Ads are placeholders only in v1 (ready spot for AdMob or another provider).

## App Store prep (already scaffolded)

`app.json` now includes iOS/Android bundle identifiers and build numbers.
`eas.json` is added for build/submit profiles.

Before first iOS submission:

1. Create Apple Developer + App Store Connect app record.
2. Replace placeholders in `eas.json`:
   - `ascAppId`
   - `appleTeamId`
3. Install/login EAS:

```bash
npm i -g eas-cli
eas login
```

4. Build + submit:

```bash
eas build -p ios --profile production
eas submit -p ios --profile production --latest
```

See `APP_STORE_CHECKLIST.md` for full launch checklist.

## Proper Android simulation workflow

Use:
- `ANDROID_DEV_WORKFLOW.md` for the professional desktop/mobile dev loop
- `MOBILE_SHIP_PLAN.md` for release steps/checklist

Quick emulator launcher (after Android Studio setup):
```bash
npm run dev:android:emulator
```

## Suggested next tasks (App Boy backlog)

1. Add push notifications for alert triggers (current engine is local/in-app).
2. Add wallet import APIs (read-only).
3. Add premium toggle (remove ads + advanced alerts).
4. Add remote crash sink + event export (current telemetry is local-only).
5. Add performance pass (launch time, list scroll, chart updates).
