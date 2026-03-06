$ErrorActionPreference = 'Stop'

$SdkRoot = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$CmdToolsLatest = Join-Path $SdkRoot 'cmdline-tools\latest'
$SdkManager = Join-Path $CmdToolsLatest 'bin\sdkmanager.bat'
$AvdManager = Join-Path $CmdToolsLatest 'bin\avdmanager.bat'
$TempZip = Join-Path $env:TEMP 'commandlinetools-win-latest.zip'
$TempExtract = Join-Path $env:TEMP 'android-cmdline-tools'

function Ensure-CmdlineTools {
  if (Test-Path $SdkManager) {
    Write-Host 'Android cmdline-tools already present.'
    return
  }

  New-Item -ItemType Directory -Force -Path $SdkRoot | Out-Null
  if (Test-Path $TempExtract) { Remove-Item -Recurse -Force $TempExtract }
  New-Item -ItemType Directory -Force -Path $TempExtract | Out-Null

  $url = 'https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip'
  Write-Host "Downloading cmdline-tools from $url"
  Invoke-WebRequest -Uri $url -OutFile $TempZip -UseBasicParsing

  Write-Host 'Extracting cmdline-tools...'
  Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force

  $src = Join-Path $TempExtract 'cmdline-tools'
  New-Item -ItemType Directory -Force -Path (Join-Path $SdkRoot 'cmdline-tools') | Out-Null
  if (Test-Path $CmdToolsLatest) { Remove-Item -Recurse -Force $CmdToolsLatest }
  Move-Item -Path $src -Destination $CmdToolsLatest

  if (-not (Test-Path $SdkManager)) {
    throw "sdkmanager not found at $SdkManager after extraction"
  }
}

function Run-SdkManager([string[]]$args) {
  & $SdkManager --sdk_root=$SdkRoot @args
  if ($LASTEXITCODE -ne 0) {
    throw "sdkmanager failed: $($args -join ' ')"
  }
}

Ensure-CmdlineTools

Write-Host 'Accepting Android SDK licenses...'
cmd /c "for /l %i in (1,1,200) do @echo y" | & $SdkManager --sdk_root=$SdkRoot --licenses | Out-Null

Write-Host 'Installing required Android packages...'
Run-SdkManager @('platform-tools','emulator','platforms;android-35','system-images;android-35;google_apis;x86_64')

$env:ANDROID_SDK_ROOT = $SdkRoot
$env:ANDROID_HOME = $SdkRoot

$AvdName = 'Poorfolio_API_35'
Write-Host "Ensuring AVD '$AvdName' exists..."
$existing = & $AvdManager list avd
if ($existing -match "Name: $AvdName") {
  Write-Host "AVD '$AvdName' already exists."
} else {
  cmd /c "echo no" | & $AvdManager create avd -n $AvdName -k "system-images;android-35;google_apis;x86_64" --device "pixel_7"
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'AVD create with pixel_7 failed; retrying default device profile...'
    cmd /c "echo no" | & $AvdManager create avd -n $AvdName -k "system-images;android-35;google_apis;x86_64"
    if ($LASTEXITCODE -ne 0) {
      throw 'Failed to create AVD'
    }
  }
}

Write-Host 'Android SDK + emulator setup complete.'
