# Blockfolio Reference Research

Date: 2026-03-06

## Objective
Find reusable code and UI references inspired by Blockfolio, then map them to Poorfolio implementation steps.

---

## 1) Code availability check

### A) Official Blockfolio source code
- No credible public repository found for the original official Blockfolio app codebase.
- GitHub search results for `blockfolio` are mostly wrappers/CLIs/export tools or small unrelated clones.

Examples found (not official app source):
- https://github.com/bob6664569/blockfolio-api-client
- https://github.com/maxmill/blockfolio
- https://github.com/consti/blockfolio-cli

### B) Best direct open-source reference
- **Openfolio** (explicitly inspired by original Blockfolio):
  - Website: https://openfolio.io/
  - Repo: https://github.com/apardes/openfolio
  - Stack: Flutter + Dart
  - Not directly drop-in for React Native/Expo, but very useful for IA, interaction patterns, and feature framing.

**Conclusion:** We should not wait for official Blockfolio code. Use Openfolio + market-leading portfolio apps as UI/UX references and continue building in current Expo foundation.

---

## 2) Screenshot/reference sources

### A) Blockfolio-inspired app screenshots
- BlockfolioX: Crypto Tracker
  - https://apps.apple.com/us/app/blockfoliox-crypto-tracker/id1610389403?uo=4
  - Sample screenshots:
    - https://is1-ssl.mzstatic.com/image/thumb/PurpleSource116/v4/78/59/5d/78595d15-3763-7f80-ed5b-562ff2d42119/6be77fd6-2213-4f19-aae3-1eb38d969226_iPhone_8_Plus-1_framed.png/392x696bb.png
    - https://is1-ssl.mzstatic.com/image/thumb/PurpleSource126/v4/65/43/4c/65434ca7-b31f-ac3b-649a-3016dbfbf9bf/c5c65964-a295-4070-9855-f6a3d1a48370_iPhone_8_Plus-2_framed.png/392x696bb.png

### B) Strong portfolio UI references (same product class)
- Crypto Pro: Live Coin Tracker
  - https://apps.apple.com/us/app/crypto-pro-live-coin-tracker/id980888073?uo=4
  - Sample screenshots:
    - https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/15/03/d7/1503d7d9-175d-a420-90ee-c29df8d418e1/13a2560c-0fce-4ebe-9e20-71c94456e3fe_1.png/392x696bb.png
    - https://is1-ssl.mzstatic.com/image/thumb/PurpleSource211/v4/81/2a/18/812a1865-d44e-00f0-b3ec-7e691d1af6e7/9f0ba5ea-fd85-4d96-8afe-1cb533de1eaa_2.png/392x696bb.png

- CoinTracker Crypto Portfolio
  - https://apps.apple.com/us/app/cointracker-crypto-portfolio/id1284469834?uo=4

### C) Concept explorations
- Dribbble concept result:
  - https://dribbble.com/shots/5805546-Blockfolio-design-concept

---

## 3) UI principles to apply in Poorfolio (Blockfolio-like)

1. **Portfolio summary first**
   - Total portfolio value
   - 24h change (absolute + percent)
   - Time-range switcher near chart

2. **Fast scan list**
   - Coin row = logo + ticker + holdings value + 24h delta color
   - Strict spacing hierarchy for thumb-scrolling

3. **Add transaction flow in <=2 taps**
   - FAB or primary CTA
   - Search coin + amount + entry price + date

4. **Watchlist separate from holdings**
   - clear toggle/segmented control for Portfolio vs Watchlist

5. **Detail screen for each asset**
   - sparkline/candlestick-lite
   - position metrics
   - optional notes/tags

6. **Dark mode parity**
   - crypto apps are often used in low-light contexts; ensure visual parity

---

## 4) Implementation plan for this repo (Expo/React Native)

### Phase A (Immediate)
- Normalize typography/spacing scale for list readability
- Tighten portfolio header component (value + 24h + chart range)
- Improve coin row information density

### Phase B
- Add watchlist/portfolio segmented switch
- Add asset detail route with mini chart + key metrics

### Phase C
- Add polish for release screenshots (App Store/Play listing quality)
- Prepare dark-mode QA pass

---

## 5) Alignment check

- Continue in existing Expo codebase: **YES** (avoids costly rewrite, keeps momentum)
- Use Blockfolio-inspired references instead of cloning proprietary code: **YES**
- Keep architecture evolvable for store launch: **YES**
