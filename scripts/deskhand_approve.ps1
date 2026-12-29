# Owner approval for risky commands held by Deskhand. Run by the owner at the PC.
$DH = if ($env:DESKHAND_HOME) { $env:DESKHAND_HOME } else { Join-Path $HOME '.deskhand' }
# Shows each held command in a Yes/No box on his screen; Yes marks it approved for 30 minutes, one use.
param([switch]$List)
$dir = Join-Path $DH '.commander-state\pending'
if (-not (Test-Path $dir)) { 'Nothing is waiting.'; return }
$items = Get-ChildItem $dir -Filter *.json | ForEach-Object { Get-Content $_.FullName -Raw | ConvertFrom-Json } |
  Where-Object { -not $_.approved -and -not $_.used -and ((Get-Date) - [datetime]$_.created).TotalMinutes -lt 30 }
if (-not $items) { 'Nothing is waiting.'; return }
if ($List) { $items | ForEach-Object { "$($_.id)  $($_.created)  $($_.command)" }; return }
Add-Type -AssemblyName System.Windows.Forms
foreach ($i in $items) {
  $r = [System.Windows.Forms.MessageBox]::Show("Deskhand is holding this command:`n`n$($i.command)`n`nApprove it for 30 minutes, one use?", 'Deskhand approval', 'YesNo', 'Warning')
  if ($r -eq 'Yes') { $i.approved = $true; $i | ConvertTo-Json | Set-Content (Join-Path $dir "$($i.id).json"); "Approved $($i.id)" } else { "Left held $($i.id)" }
}
