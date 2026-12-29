# Optional Windows user sign-in startup. Configure only after manual acceptance.
param([switch]$PlanOnly)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'Install-Identity.ps1')
$identity=Get-PdcCurrentIdentity -Root $PSScriptRoot
$name=$identity.TaskName
$launcher=Join-Path $PSScriptRoot 'Start-Private-Commander-Scheduled.ps1'
if ($PlanOnly) {
    [pscustomobject]@{TaskName=$name;CredentialPath=$identity.CredentialPath;Launcher=$launcher}
    return
}
if (-not (Test-Path -LiteralPath $identity.CredentialPath -PathType Leaf)) {
    throw 'No saved key for this installation. Complete the manual connection and acceptance first.'
}
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
    throw "Task '$name' already exists; no replacement made. Review the exact existing entry before removing it."
}
$pwsh=(Get-Command pwsh -ErrorAction Stop).Source
$action=New-ScheduledTaskAction -Execute $pwsh -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -File `"$launcher`"" -WorkingDirectory $PSScriptRoot
$t1=New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$t2=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 3)
$set=New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal=New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger @($t1,$t2) -Settings $set -Principal $principal -Description "Private Commander standalone ($($identity.InstallId))" | Out-Null
"Registered task '$name'."