# Install or remove the interactive user's QR Care startup task.
[CmdletBinding()]
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'operations.ps1')

if ($Remove) {
    if (Get-QrTask $qrStartupTask) {
        Unregister-ScheduledTask -TaskPath '\' -TaskName $qrStartupTask -Confirm:$false
    }
    Write-Host 'QR Care autostart at logon is disabled.'
    return
}
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$startup = Join-Path $qrRoot 'start.ps1'
$arguments = '-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "{0}"' -f $startup
$action = New-ScheduledTaskAction -Execute $powershell -Argument $arguments -WorkingDirectory $qrRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)
Register-QrTask $qrStartupTask $action $trigger
Write-Host 'QR Care will start after this Windows user signs in.'
