# Poorfolio APK build helper (EAS cloud)
# Requirements:
# 1) Expo account logged in: npx eas login
# 2) EAS project configured

$ErrorActionPreference = 'Stop'

Write-Host "Building Poorfolio Android APK via EAS preview profile..." -ForegroundColor Cyan
npx eas build -p android --profile preview

Write-Host "If build succeeds, copy the APK URL from output and share/install it." -ForegroundColor Green
