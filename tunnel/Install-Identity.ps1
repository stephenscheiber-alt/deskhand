# Pure installation identity; no filesystem or credential access.
function Get-PdcInstallIdentity {
    param([Parameter(Mandatory)][string]$Root,[Parameter(Mandatory)][string]$OwnerSid,[Parameter(Mandatory)][string]$LocalAppData)
    if ([string]::IsNullOrWhiteSpace($Root) -or [string]::IsNullOrWhiteSpace($LocalAppData) -or $OwnerSid -notmatch '^S-[0-9]+(?:-[0-9]+)+$') { throw 'Invalid installation identity.' }
    $rootPath=[IO.Path]::GetFullPath($Root).TrimEnd('\','/')
    $localPath=[IO.Path]::GetFullPath($LocalAppData)
    $identity="$($OwnerSid.ToUpperInvariant())|$($rootPath.ToUpperInvariant())"
    $sha=[Security.Cryptography.SHA256]::Create()
    try { $id=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($identity)))).Replace('-','').ToLowerInvariant().Substring(0,32) }
    finally { $sha.Dispose() }
    [pscustomobject]@{
        InstallId=$id
        TaskName="PrivateCommander-Standalone-$id"
        CredentialPath=(Join-Path (Join-Path $localPath "PrivateCommander-Standalone\$id") 'runtime-key.clixml')
        Root=$rootPath
    }
}
function Get-PdcCurrentIdentity {
    param([Parameter(Mandatory)][string]$Root)
    $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $local=[Environment]::GetFolderPath('LocalApplicationData')
    Get-PdcInstallIdentity -Root $Root -OwnerSid $sid -LocalAppData $local
}