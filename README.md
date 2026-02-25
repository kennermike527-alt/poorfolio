# Poorfolio (v1 MVP)

A lean, Android-first crypto portfolio tracker built with Expo / React Native.

## What v1 includes

- Manual portfolio entries (symbol, amount, buy price)
- Live prices for BTC / ETH / SOL (CoinGecko)
- Portfolio value + PnL summary
- Watchlist screen with 24h change
- Price alerts placeholder screen (UI stub)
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

- This MVP keeps data in memory (session only).
- Next upgrade should add persistent storage (AsyncStorage/SQLite).
- Ads are placeholders only in v1 (ready spot for AdMob or another provider).

## Suggested next tasks (App Boy backlog)

1. Add persistent local storage for holdings.
2. Add real alert engine + push notifications.
3. Add wallet import APIs (read-only).
4. Add premium toggle (remove ads + advanced alerts).
5. Add analytics + crash reporting.
