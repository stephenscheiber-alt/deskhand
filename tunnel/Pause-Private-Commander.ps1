param([switch]$Resume)
$ErrorActionPreference = 'Stop'
$pauseDirectory = Join-Path $(if ($env:DESKHAND_HOME) { $env:DESKHAND_HOME } else { Join-Path $HOME '.deskhand' }) '.commander-state'
New-Item -ItemType Directory -Path $pauseDirectory -Force | Out-Null
$pauseFile = Join-Path $pauseDirectory 'PAUSED'
if ($Resume) {
    Remove-Item -LiteralPath $pauseFile -ErrorAction SilentlyContinue
    Write-Host 'New work resumed.'
} else {
    New-Item -ItemType File -Path $pauseFile -Force | Out-Null
    Write-Host 'New work paused. Running commands are not terminated.'
}
