# Poorfolio — App Store Launch Checklist

## 1) Apple setup

- [ ] Apple Developer account active ($99/year)
- [ ] App created in App Store Connect
- [ ] Bundle ID created: `com.galt.poorfolio`
- [ ] App Store Connect app linked to correct Bundle ID

## 2) Project config

- [x] `app.json` has `ios.bundleIdentifier`
- [x] `app.json` has `ios.buildNumber`
- [x] `eas.json` exists with production build + submit profiles
- [ ] Replace `eas.json` placeholders:
  - `ascAppId`
  - `appleTeamId`

## 3) Build + submit

```bash
cd poorfolio
npm i -g eas-cli
eas login
eas build -p ios --profile production
eas submit -p ios --profile production --latest
```

## 4) App Store listing assets

- [ ] App name: **Poorfolio**
- [ ] Subtitle (<=30 chars)
- [ ] Description
- [ ] Keywords
- [ ] Support URL
- [ ] Marketing URL (optional)
- [ ] Privacy Policy URL
- [ ] App icon 1024x1024 (no alpha)
- [ ] iPhone screenshots (required)

## 5) Content/compliance forms

- [ ] Age rating
- [ ] App Privacy questionnaire (data collected + tracking)
- [ ] Export compliance (encryption)
- [ ] Ads declaration if ad SDK added

## 6) TestFlight

- [ ] Internal testing build distributed
- [ ] Smoke test: add holdings, refresh prices, share snapshot
- [ ] Crash-free run on at least 1 physical iPhone

## 7) Release

- [ ] Submit for review
- [ ] Monitor review notes / metadata rejections
- [ ] Prepare quick patch branch for fast resubmission
