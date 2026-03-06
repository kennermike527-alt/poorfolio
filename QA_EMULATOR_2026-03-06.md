# Poorfolio Android Emulator QA — 2026-03-06

Environment:
- Device: Android Emulator (`emulator-5554`)
- Runtime: Expo Go + local dev server
- Build context: post Phase-A UI pass

## Click-flow matrix

1) **App launch + hydration** — ✅ PASS  
- App launches in emulator.
- Auto-boot identity visible (`autoboot@poorfolio.app`).

2) **Login/register gate + auto-boot behavior** — ❌ FAIL (blocked by UI action bug)  
- Could not transition to auth screen via header **Logout** action (tap has no effect).
- Auto-boot behavior itself is present and working.

3) **Add coin via search + holdings update** — ✅ PASS  
- Added BTC position (`0.5` @ `50000`).
- Portfolio updated to `Positions: 1` and BTC appears in allocation/holdings context.

4) **Portfolio chart + PnL refresh logic** — ⚠️ PARTIAL  
- PnL/valuation updated correctly (`PnL: $9378.50 (37.51%)` observed).
- Chart renders (placeholder gone).
- Header **Refresh** action appears non-responsive in emulator (timestamp unchanged after tap).

5) **Watchlist interactions** — ✅ PASS  
- Watchlist shows only non-held assets (ETH/SOL).
- BTC is correctly excluded once held.

6) **Share flow + permissions** — ✅ PASS  
- Share CTA opens Android chooser (`com.android.intentresolver`).
- Snapshot payload content is correctly generated in share preview.

7) **Cold restart state consistency** — ✅ PASS  
- After force-stop + relaunch, session and holding state persist (`Positions: 1`, BTC, PnL retained).

---

## Summary
- Passed: **5/7**
- Partial: **1/7**
- Failed: **1/7**

## Blockers to fix before release candidate
1. Header **Logout** button does not trigger on Android emulator.
2. Header **Refresh** button does not trigger on Android emulator.

## Suggested next action
- Instrument header button handlers with temporary console logs + touch feedback style to verify press events on Android.
- If press handlers are firing, investigate async action path; if not, investigate overlay/z-index/touch interception near header region.
