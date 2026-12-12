# Start the existing laptop stack. Add -Build after a source update.
[CmdletBinding()]
param([switch]$Build, [switch]$LocalOnly)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'deploy\laptop\operations.ps1')

$lock = Enter-QrOperation
try {
    Start-DockerEngine
    Confirm-LaptopCompose
    $options = @('up', '-d', '--wait', '--wait-timeout', '120')
    if ($Build) { $options += '--build' }
    Invoke-QrCompose @options
    if (!(Test-QrSite $qrOrigin)) { throw "Frontend or API/database check failed at $qrOrigin. Run logs.ps1." }
    Write-Host "Local frontend, API and PostgreSQL ready at $qrOrigin."
    if ($LocalOnly) {
        if ((Get-QrTask $qrTunnelTask).State -eq 'Running') { Write-Host 'The existing public connector is running.' }
        return
    }
    Start-QrTunnel
} finally {
    $lock.ReleaseMutex()
    $lock.Dispose()
}
$deadline = [DateTime]::UtcNow.AddSeconds(90)
do {
    if ((Test-QrTunnel) -and (Test-QrSite $qrPublic)) {
        Write-Host "Online at $qrPublic. You can close this terminal."
        return
    }
    Start-Sleep -Seconds 3
} while ([DateTime]::UtcNow -lt $deadline)
throw 'The local app is ready but the public HTTPS check failed. Run status.ps1 and logs.ps1 -Service tunnel.'
