$ErrorActionPreference = "Stop"

$webRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$environmentNames = @(
  "PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH",
  "PLAYWRIGHT_SLOW_MO",
  "FFMPEG_PATH",
  "NODE_USE_SYSTEM_CA"
)
$previousEnvironment = @{}
foreach ($name in $environmentNames) {
  $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable(
    $name,
    "Process"
  )
}

$temporaryFfmpegRoot = $null
$exitCode = 1

try {
  $apiBaseUrl = $env:E2E_API_BASE_URL
  if ([string]::IsNullOrWhiteSpace($apiBaseUrl)) {
    $apiBaseUrl = "http://localhost:3000/api/v1"
  }
  $readyUrl = $apiBaseUrl.TrimEnd("/") + "/health/ready"
  try {
    Invoke-RestMethod -Uri $readyUrl -TimeoutSec 10 | Out-Null
  } catch {
    throw "The API is unavailable at $readyUrl. Start it with 'npm run dev:api' from the Application directory, then rerun this script. Details: $($_.Exception.Message)"
  }

  $browserPath = $env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  if (-not [string]::IsNullOrWhiteSpace($browserPath)) {
    if (-not (Test-Path -LiteralPath $browserPath)) {
      throw "PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH does not exist: $browserPath"
    }
  } else {
    $chromeCandidates = @(
      (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe"),
      (Join-Path ([Environment]::GetFolderPath("ProgramFilesX86")) "Google\Chrome\Application\chrome.exe"),
      (Join-Path $env:LOCALAPPDATA "Google\Chrome\Application\chrome.exe")
    )
    $browserPath = $chromeCandidates |
      Where-Object { $_ -and (Test-Path -LiteralPath $_) } |
      Select-Object -First 1
    if ($browserPath) {
      $env:PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH = $browserPath
      Write-Output "Using Chrome: $browserPath"
    } else {
      Write-Output "No system Chrome found; Playwright-managed Chromium will be used."
    }
  }

  $ffmpegPath = $env:FFMPEG_PATH
  if (-not [string]::IsNullOrWhiteSpace($ffmpegPath)) {
    if (-not (Test-Path -LiteralPath $ffmpegPath)) {
      throw "FFMPEG_PATH does not exist: $ffmpegPath"
    }
  } else {
    $ffmpegCommand = Get-Command ffmpeg -ErrorAction SilentlyContinue
    if ($ffmpegCommand) {
      $ffmpegPath = $ffmpegCommand.Source
    } else {
      $winget = Get-Command winget -ErrorAction SilentlyContinue
      if (-not $winget) {
        throw "FFmpeg is missing and winget is unavailable. Install full FFmpeg or set FFMPEG_PATH."
      }

      $temporaryFfmpegRoot = Join-Path $env:TEMP (
        "rms-e2e-ffmpeg-" + [Guid]::NewGuid().ToString("N")
      )
      $downloadDirectory = Join-Path $temporaryFfmpegRoot "download"
      $extractDirectory = Join-Path $temporaryFfmpegRoot "extract"
      New-Item -ItemType Directory -Force -Path $downloadDirectory | Out-Null

      & $winget.Source download `
        --id Gyan.FFmpeg.Shared `
        --exact `
        --download-directory $downloadDirectory `
        --accept-source-agreements
      if ($LASTEXITCODE -ne 0) {
        throw "winget could not download FFmpeg (exit code $LASTEXITCODE)."
      }

      $archive = Get-ChildItem $downloadDirectory -Filter "*.zip" |
        Select-Object -First 1
      if (-not $archive) {
        throw "winget downloaded no FFmpeg archive."
      }
      Expand-Archive -LiteralPath $archive.FullName -DestinationPath $extractDirectory
      $ffmpegPath = Get-ChildItem $extractDirectory -Recurse -Filter "ffmpeg.exe" |
        Select-Object -First 1 -ExpandProperty FullName
      if (-not $ffmpegPath) {
        throw "The FFmpeg executable was not found in the downloaded archive."
      }
    }
  }

  $env:FFMPEG_PATH = $ffmpegPath
  $env:PLAYWRIGHT_SLOW_MO = "1"
  $env:NODE_USE_SYSTEM_CA = "1"
  Write-Output "Using FFmpeg: $ffmpegPath"
  Write-Output "Running the E2E hiring journey with slow motion and MP4 export."

  Push-Location $webRoot
  try {
    $playwrightInstallArgs = @()
    if (-not $browserPath) {
      $playwrightInstallArgs += "chromium"
    }
    $playwrightInstallArgs += "ffmpeg"
    npx playwright install @playwrightInstallArgs
    if ($LASTEXITCODE -ne 0) {
      throw "Playwright browser utilities could not be installed (exit code $LASTEXITCODE)."
    }

    npm run test:e2e:mp4
    $exitCode = $LASTEXITCODE
  } finally {
    Pop-Location
  }
} catch {
  Write-Error $_
  $exitCode = 1
} finally {
  foreach ($name in $environmentNames) {
    [Environment]::SetEnvironmentVariable(
      $name,
      $previousEnvironment[$name],
      "Process"
    )
  }
  if (
    $temporaryFfmpegRoot -and
    (Test-Path -LiteralPath $temporaryFfmpegRoot)
  ) {
    Remove-Item -LiteralPath $temporaryFfmpegRoot -Recurse -Force
  }
}

exit $exitCode
