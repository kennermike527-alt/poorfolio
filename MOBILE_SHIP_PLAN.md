# Poorfolio Mobile Ship Plan

## Phase 1 — Dev Environment (in progress)
- [x] Expo project health checks passing (`expo-doctor`, TypeScript)
- [x] Internal Android preview build pipeline working (EAS)
- [x] Installable APK generated and shared
- [ ] Android Studio + Emulator fully installed locally
- [x] Emulator launch helper script added (`scripts/dev-android-emulator.ps1`)

## Phase 2 — Product Completion
- [x] Blockfolio-style reference research + UI direction captured (`BLOCKFOLIO_REFERENCE_RESEARCH.md`)
- [x] Structured design pack added (`design/01_user_loop.md` ... `design/06_screen_contracts.md`)
- [x] Motion system baseline defined (`MOTION_SYSTEM.md`)
- [x] Motion experiment framework defined (`MOTION_EXPERIMENT_PLAN.md`)
- [ ] Motion Sprint v1 implementation (press feedback, tab transitions, pull-to-refresh success cue, skeleton loading)
- [x] Portfolio Home design correction pass (numbers-first, line chart, reduced chrome)
- [x] Complete alert engine (not placeholder UI)
- [x] Asset detail + per-asset transaction edit flow
- [x] Add crash reporting + basic analytics
- [ ] Harden auth/session flows (cold start + sign-out edge cases)
- [ ] Add empty/loading/error states for all portfolio and watchlist views

## Phase 3 — QA + Release Readiness
- [x] End-to-end click-flow test pass on emulator (7/7 pass; see `QA_EMULATOR_2026-03-06.md`)
- [ ] End-to-end click-flow pass on internal APK
- [ ] Performance sanity pass (launch time, scrolling, chart interactions)
- [ ] Final app metadata + screenshots for store submission

## Phase 4 — Distribution
- [x] Internal distribution via Expo build link (no store fee)
- [ ] Google Play Console setup (one-time fee) when ready for public launch
- [ ] Production AAB build and staged rollout

## Current command set
- `npm run web:desktop`
- `npm run dev:android`
- `npm run dev:android:emulator`
- `npm run build:android:preview`
- `npm run build:android:prod`
