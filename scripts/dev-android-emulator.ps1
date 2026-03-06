param(
  [string]$AvdName = "Poorfolio_API_35"
)

$ErrorActionPreference = "Stop"

function Find-Bin([string]$name) {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

$emulator = Find-Bin "emulator"
$adb = Find-Bin "adb"

if (-not $emulator -or -not $adb) {
  $sdkRoot = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
  $emulatorCandidate = Join-Path $sdkRoot 'emulator\emulator.exe'
  $adbCandidate = Join-Path $sdkRoot 'platform-tools\adb.exe'

  if (Test-Path $emulatorCandidate) { $emulator = $emulatorCandidate }
  if (Test-Path $adbCandidate) { $adb = $adbCandidate }

  if ($emulator -and $adb) {
    $env:ANDROID_SDK_ROOT = $sdkRoot
    $env:ANDROID_HOME = $sdkRoot
    $env:Path = "$sdkRoot\platform-tools;$sdkRoot\emulator;" + $env:Path
  }
}

if (-not $emulator -or -not $adb) {
  Write-Host "Android SDK tools not found." -ForegroundColor Yellow
  Write-Host "Run: npm run setup:android-sdk" -ForegroundColor Yellow
  exit 1
}

$avds = & $emulator -list-avds
if (-not ($avds -contains $AvdName)) {
  Write-Host "AVD '$AvdName' not found." -ForegroundColor Yellow
  Write-Host "Create one in Android Studio Device Manager, then rerun." -ForegroundColor Yellow
  exit 1
}

Write-Host "Starting emulator: $AvdName"
Start-Process -FilePath $emulator -ArgumentList "-avd $AvdName"

Write-Host "Waiting for emulator boot..."
& $adb wait-for-device | Out-Null

for ($i=0; $i -lt 90; $i++) {
  $boot = (& $adb shell getprop sys.boot_completed 2>$null).Trim()
  if ($boot -eq "1") { break }
  Start-Sleep -Seconds 2
}

Write-Host "Launching Expo on Android emulator..."
npx expo start --android
