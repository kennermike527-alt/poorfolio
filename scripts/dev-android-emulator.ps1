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

$sdkRoot = if ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
$checkTool = Join-Path $sdkRoot 'emulator\emulator-check.exe'
if (Test-Path $checkTool) {
  & $checkTool accel | Out-Host
}

Write-Host "Starting emulator: $AvdName"
$emuProc = Start-Process -FilePath $emulator -ArgumentList "-avd $AvdName -no-snapshot-load" -PassThru

Write-Host "Waiting for emulator device registration..."
$deviceReady = $false
for ($i = 0; $i -lt 90; $i++) {
  $devs = & $adb devices
  if ($devs -match 'emulator-\d+\s+device') {
    $deviceReady = $true
    break
  }
  Start-Sleep -Seconds 2
}

if (-not $deviceReady) {
  Write-Host "Emulator did not reach 'device' state in time." -ForegroundColor Yellow
  Write-Host "Most common cause: CPU virtualization disabled in BIOS/UEFI or missing hypervisor driver." -ForegroundColor Yellow
  Write-Host "Fallback: run on a physical Android device with Expo Go." -ForegroundColor Yellow
  if ($emuProc -and -not $emuProc.HasExited) {
    try { Stop-Process -Id $emuProc.Id -Force } catch {}
  }
  exit 1
}

Write-Host "Waiting for Android boot completion..."
for ($i=0; $i -lt 120; $i++) {
  $boot = (& $adb shell getprop sys.boot_completed 2>$null).Trim()
  if ($boot -eq "1") { break }
  Start-Sleep -Seconds 2
}

Write-Host "Launching Expo on Android emulator..."
npx expo start --android
