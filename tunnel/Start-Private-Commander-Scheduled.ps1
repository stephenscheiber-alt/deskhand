# Scheduled entry: never prompt or start alongside any existing tunnel-client.
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'Install-Identity.ps1')
$identity=Get-PdcCurrentIdentity -Root $PSScriptRoot
if (Get-Process tunnel-client -ErrorAction SilentlyContinue) {
    Write-Host 'Another tunnel-client is running; no start attempted.'
    return
}
if (-not (Test-Path -LiteralPath $identity.CredentialPath -PathType Leaf)) {
    Write-Host 'No saved key for this installation; finish manual setup.'
    return
}
Set-Location -LiteralPath $PSScriptRoot
& (Join-Path $PSScriptRoot 'Connect-Private-Commander.ps1')