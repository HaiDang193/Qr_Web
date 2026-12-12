# Stop only this named connector and the QR Care production containers. Keep their volumes.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'deploy\laptop\operations.ps1')

$lock = Enter-QrOperation
try {
    $task = Get-QrTask $qrTunnelTask
    if ($task -and $task.State -in @('Running', 'Queued')) {
        Stop-ScheduledTask -TaskPath '\' -TaskName $qrTunnelTask
    }
    if (!(Test-DockerEngine)) { throw 'The tunnel task is stopped. Docker Desktop is unavailable, so the container state could not be verified.' }
    Invoke-QrCompose stop --timeout 30 app db
    Write-Host 'QR Care stopped. Database and avatar volumes are preserved.'
} finally {
    $lock.ReleaseMutex()
    $lock.Dispose()
}
