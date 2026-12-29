param([switch]$DiagnosticsOnly, [switch]$RotateKey, [switch]$ForgetKey, [Nullable[DateTimeOffset]]$KeyExpiresUtc)
$ErrorActionPreference = 'Stop'
function Get-PrivateCommanderUtcNow { [DateTimeOffset]::UtcNow }
function Save-PrivateCommanderKey {
    param([string]$Path, [string]$Key, [DateTimeOffset]$ExpiresUtc)
    $now = Get-PrivateCommanderUtcNow
    if ($Key -cnotmatch '\A[0-9A-Za-z_-]+\z' -or $ExpiresUtc -le $now -or $ExpiresUtc -gt $now.AddDays(30)) {
        throw 'Credential input or expiry invalid; nothing was saved.'
    }
    $sealed = $null
    $temp = $Path + '.' + [Guid]::NewGuid().ToString('N') + '.tmp'
    try {
        $envelope = @{Version=1; CreatedUtcTicks=$now.UtcDateTime.Ticks; ExpiresUtcTicks=$ExpiresUtc.UtcDateTime.Ticks; Key=$Key} | ConvertTo-Json -Compress
        $sealed = ConvertTo-SecureString $envelope -AsPlainText -Force
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Path))
        # On Windows, Export-Clixml encrypts this SecureString with same-user/machine DPAPI.
        # All metadata and the key are inside that protected envelope. Temp is ciphertext only.
        Export-Clixml -InputObject $sealed -LiteralPath $temp -ErrorAction Stop
        if ([IO.File]::Exists($Path)) { [IO.File]::Replace($temp, $Path, [System.Management.Automation.Language.NullString]::Value) }
        else { [IO.File]::Move($temp, $Path) }
    } catch {
        throw 'Encrypted key save failed. Tunnel was not started; an earlier saved key, if present, was retained.'
    } finally {
        if ($null -ne $sealed) { $sealed.Dispose() }
        $envelope = $null
        $Key = $null
        if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) }
    }
}
function Read-PrivateCommanderKey {
    param([string]$Path)
    $sealed = $null
    $pointer = [IntPtr]::Zero
    try {
        if ((Get-Item -LiteralPath $Path -ErrorAction Stop).Length -gt 1048576) { throw 'Invalid record size' }
        $sealed = Import-Clixml -LiteralPath $Path -ErrorAction Stop
        if ($sealed -isnot [Security.SecureString]) { throw 'Invalid record type' }
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sealed)
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        $record = $plain | ConvertFrom-Json -ErrorAction Stop
        if ($record.Version -ne 1 -or $record.Key -isnot [string] -or $record.Key -cnotmatch '\A[0-9A-Za-z_-]+\z') { throw 'Invalid record' }
        $created = [DateTimeOffset]::new([long]$record.CreatedUtcTicks, [TimeSpan]::Zero)
        $expires = [DateTimeOffset]::new([long]$record.ExpiresUtcTicks, [TimeSpan]::Zero)
        $now = Get-PrivateCommanderUtcNow
        if ($created -gt $now.AddMinutes(5) -or $expires -le $now -or $expires -le $created -or $expires -gt $created.AddDays(30)) { throw 'Invalid or expired lifetime' }
        return $record.Key
    } catch {
        throw 'Saved key is expired, corrupt, or unavailable to this Windows account/PC. No startup attempted. Use -RotateKey for private replacement, or -ForgetKey to remove it.'
    } finally {
        if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
        if ($null -ne $sealed) { $sealed.Dispose() }
        $plain = $null
        $record = $null
    }
}

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'Encrypted storage requires Windows.' }
if ($ForgetKey -and ($RotateKey -or $DiagnosticsOnly -or $null -ne $KeyExpiresUtc)) { throw 'Use -ForgetKey alone.' }
. (Join-Path $PSScriptRoot 'Install-Identity.ps1')
$installIdentity = Get-PdcCurrentIdentity -Root $PSScriptRoot
$credentialPath = $installIdentity.CredentialPath
if ($ForgetKey) {
    if (Test-Path -LiteralPath $credentialPath) { Remove-Item -LiteralPath $credentialPath -Force -ErrorAction Stop }
    Remove-Item Env:CONTROL_PLANE_API_KEY -ErrorAction SilentlyContinue
    Write-Host 'Saved encrypted key forgotten locally. Stop any running tunnel separately. To revoke the API key itself, revoke that key in OpenAI Platform.'
    return
}


$pkgRoot = Split-Path $PSScriptRoot
$DH = if ($env:DESKHAND_HOME) { $env:DESKHAND_HOME } else { Join-Path $HOME '.deskhand' }
Set-Location -LiteralPath $pkgRoot

$tunnelExe = Join-Path $DH '.tools\tunnel-client\tunnel-client.exe'

$profileDir = Join-Path $DH '.tunnel-profile'

$healthFile = Join-Path $profileDir 'health.url'

# Avoid Python os.execv on Windows: it can split an unquoted Node argv[0].

$nodeExe = (Get-Command node -CommandType Application | Select-Object -First 1).Source

$serverEntry = Join-Path $pkgRoot 'bin\deskhand.mjs'

if (-not (Test-Path -LiteralPath $nodeExe -PathType Leaf) -or -not (Test-Path -LiteralPath $serverEntry -PathType Leaf)) {

    throw 'Node.js or Private Commander entry point is missing.'

}

$mcpCommand = 'command=node bin/deskhand.mjs,channel=main'



# Deskhand start banner (cosmetic only)
Write-Host '██████╗ ███████╗███████╗██╗  ██╗██╗  ██╗ █████╗ ███╗   ██╗██████╗ '
Write-Host '██╔══██╗██╔════╝██╔════╝██║ ██╔╝██║  ██║██╔══██╗████╗  ██║██╔══██╗'
Write-Host '██║  ██║█████╗  ███████╗█████╔╝ ███████║███████║██╔██╗ ██║██║  ██║'
Write-Host '██║  ██║██╔══╝  ╚════██║██╔═██╗ ██╔══██║██╔══██║██║╚██╗██║██║  ██║'
Write-Host '██████╔╝███████╗███████║██║  ██╗██║  ██║██║  ██║██║ ╚████║██████╔╝'
Write-Host '╚═════╝ ╚══════╝╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═══╝╚═════╝ '
Write-Host ''
Write-Host 'Private Commander: saved keys use Windows encryption for this account/PC, for at most 30 days.'

Write-Host 'First entry or -RotateKey saves encrypted before startup. -ForgetKey removes the saved copy. Never paste a key into chat.'

try {
    if ((Test-Path -LiteralPath $credentialPath) -and -not $RotateKey) {
        if ($null -ne $KeyExpiresUtc) { throw 'To change the saved key or its expiry, use -RotateKey.' }
        $env:CONTROL_PLANE_API_KEY = Read-PrivateCommanderKey -Path $credentialPath
        Write-Host 'Using the unexpired encrypted key saved for this Windows account/PC.'
    } else {
        $now = Get-PrivateCommanderUtcNow
        $expires = if ($null -ne $KeyExpiresUtc) { [DateTimeOffset]$KeyExpiresUtc } else { $now.AddDays(30) }
        if ($expires -le $now -or $expires -gt $now.AddDays(30)) { throw 'Key expiry must be in the future and no more than 30 days away.' }
    do {
        $runtimeSecret = Read-Host 'Runtime API key (hidden)' -AsSecureString
        $secretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($runtimeSecret)
        try {
            $localInput = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPointer).Trim()
            $validInput = $localInput.Length -gt 0 -and $localInput -cmatch '\A[0-9A-Za-z_-]+\z'
            if ($validInput) { $newRuntimeKey = $localInput }
        } finally {
            $localInput = $null
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPointer)
            $runtimeSecret.Dispose()
        }
        if (-not $validInput) {
            Write-Host 'Input rejected locally: paste only the complete runtime key, without quotes, a Bearer prefix, or internal whitespace. No request was sent. Retry or press Ctrl+C.'
        }
    } until ($validInput)
        Save-PrivateCommanderKey -Path $credentialPath -Key $newRuntimeKey -ExpiresUtc $expires
        $env:CONTROL_PLANE_API_KEY = $newRuntimeKey
        $newRuntimeKey = $null
        Write-Host 'Encrypted key saved before startup. Local reuse expires no later than 30 days; earlier server expiry or revocation still applies.'
    }
    # Keep raw diagnostics in memory; output only safe categories, never key values/evidence.
    $doctorText = & $tunnelExe doctor --profile private-commander --profile-dir $profileDir --mcp.command $mcpCommand --json 2>$null
    $doctorExit = $LASTEXITCODE
    try { $doctorReport = ($doctorText -join "`n") | ConvertFrom-Json -ErrorAction Stop }
    catch { throw 'DIAGNOSTICS ERROR: doctor did not return valid JSON. Tunnel was not started; no raw output was saved.' }
    if ($null -eq $doctorReport.checks -or $doctorReport.result -notin @('ok','fail')) {
        throw 'DIAGNOSTICS ERROR: unexpected doctor report. Tunnel was not started.'
    }
    $failed = @($doctorReport.checks | Where-Object { $_.status -eq 'FAIL' })
    if ($doctorExit -ne 0 -or $doctorReport.result -ne 'ok' -or $failed.Count -gt 0) {
        foreach ($check in $failed) {
            $safeId = if ($check.id -cmatch '\A[a-z0-9_]+\z') { $check.id } else { 'unknown_check' }
            $reason = 'Local configuration validation failed; raw details withheld.'
            if ($safeId -eq 'control_plane_api_key') {
                switch -Regex ([string]$check.summary) {
                    '^control plane API key is malformed$' { $reason = 'Runtime key format is malformed locally; no remote permission check occurred.'; break }
                    '^control plane API key is required' { $reason = 'Runtime key is missing from the selected local configuration.'; break }
                    'referenced by --control-plane.api-key is empty$' { $reason = 'Selected credential reference resolves to an empty value.'; break }
                    'referenced by --control-plane.api-key is not set$' { $reason = 'Selected credential reference points to an unset environment variable.'; break }
                    '^invalid control-plane.api-key:' { $reason = 'Selected credential reference is invalid; an env: or file: reference is required.'; break }
                }
            }
            Write-Host "DIAGNOSTICS FAIL ${safeId}: $reason"
        }
        if ($failed.Count -eq 0) { Write-Host 'DIAGNOSTICS ERROR: doctor exited unsuccessfully without a failed-check reason. Tunnel was not started.' }
        throw 'Tunnel was not started. Share only the DIAGNOSTICS line above; never share the key.'
    }
    Write-Host 'DIAGNOSTICS PASS: local configuration checks passed. This does not verify remote authorization or server readiness.'
    if ($DiagnosticsOnly) { return }
    Write-Host 'Starting tunnel. Keep this window open; press Ctrl+C to stop.'

    & $tunnelExe run --profile private-commander --profile-dir $profileDir --health.url-file $healthFile --mcp.command $mcpCommand

} finally {

    $localInput = $null
    $newRuntimeKey = $null
    $doctorText = $null
    $doctorReport = $null
    Remove-Item Env:CONTROL_PLANE_API_KEY -ErrorAction SilentlyContinue

}

