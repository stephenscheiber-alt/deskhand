# Give Deskhand READ-ONLY access to one more folder. Run by the owner; restart Deskhand afterwards.
$DH = if ($env:DESKHAND_HOME) { $env:DESKHAND_HOME } else { Join-Path $HOME '.deskhand' }
param([Parameter(Mandatory)][string]$AddReadOnly)
$f = (Resolve-Path -LiteralPath $AddReadOnly -ErrorAction Stop).Path
$deny = '\.commander-state|\.engine-state|\.tunnel-profile|PrivateCommander|\.ssh|\.aws|\.gnupg|Credentials|Passwords|\\AppData\\Roaming\\Microsoft\\Protect|gateway-token|runtime-key'
if ($f -match $deny -or $f -eq (Split-Path $f -Qualifier) + '\') { throw "Refused: $f looks like a secrets or system area." }
$cfgPath = Join-Path $DH '.engine-state\config.json'; $polPath = Join-Path $DH 'private-policy.json'
Copy-Item $cfgPath "$cfgPath.before-roots.bak" -Force; Copy-Item $polPath "$polPath.before-roots.bak" -Force
$cfg = Get-Content $cfgPath -Raw | ConvertFrom-Json; $pol = Get-Content $polPath -Raw | ConvertFrom-Json
if ($cfg.allowedDirectories -notcontains $f) { $cfg.allowedDirectories = @($cfg.allowedDirectories) + $f }
$ro = @($pol.readOnlyFolders); if ($ro -notcontains $f) { $ro += $f }
$pol | Add-Member -NotePropertyName readOnlyFolders -NotePropertyValue $ro -Force
$cfg | ConvertTo-Json -Depth 20 | Set-Content $cfgPath; $pol | ConvertTo-Json -Depth 5 | Set-Content $polPath
"Added read-only: $f`nRestart Deskhand to apply (backups saved as *.before-roots.bak). Commands run through Deskhand are NOT limited by this."
