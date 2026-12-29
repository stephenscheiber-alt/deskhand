# Deskhand health: tunnel running, engine ready, saved key age. Prints OK or WARN lines; writes deskhand_health.json.
$DH = if ($env:DESKHAND_HOME) { $env:DESKHAND_HOME } else { Join-Path $HOME '.deskhand' }
$base = $DH; $w = @(); $r = [ordered]@{ time = (Get-Date).ToString('s') }
$t = Get-Process tunnel-client -ErrorAction SilentlyContinue
$r.tunnel = [bool]$t; if (-not $t) { $w += 'Deskhand tunnel is NOT running' }
try { $h = Get-Content (Join-Path $base '.tunnel-profile\health.url') -ErrorAction Stop | Select-Object -First 1
      $j = Invoke-RestMethod "$h/health" -TimeoutSec 5; $r.ready = [bool]$j.ready; if (-not $j.ready) { $w += 'Engine not ready' } }
catch { $r.ready = $false; $w += 'Health check failed: ' + $_.Exception.Message }
$tun = Join-Path (Split-Path $PSScriptRoot) 'tunnel'; . (Join-Path $tun 'Install-Identity.ps1'); $k = (Get-PdcCurrentIdentity -Root $tun).CredentialPath   # file date only; the key itself is never read
if (Test-Path $k) { $days = 30 - [int]((Get-Date) - (Get-Item $k).LastWriteTime).TotalDays; $r.keyDaysLeft = $days
  if ($days -le 5) { $w += "Saved key expires in about $days days: renew it" } } else { $w += 'No saved key file' }
$r.warnings = $w; $r | ConvertTo-Json | Set-Content (Join-Path $base 'deskhand_health.json')
if ($w) { $w | ForEach-Object { "WARN: $_" }; exit 1 } else { "OK: tunnel running, engine ready, key has about $($r.keyDaysLeft) days left"; exit 0 }
