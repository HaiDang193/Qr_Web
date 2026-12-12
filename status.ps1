[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'deploy\laptop\operations.ps1')

$engine = Test-DockerEngine
Write-Host "Docker Desktop (desktop-linux) available: $engine"
if ($engine) {
    Invoke-QrCompose ps -a --format 'table {{.Service}}\t{{.Status}}\t{{.Ports}}'
}
$local = Test-QrSite $qrOrigin
$task = Get-QrTask $qrTunnelTask
$state = if ($task) { $task.State } else { 'Not installed' }
$connected = Test-QrTunnel
$public = Test-QrSite $qrPublic
$atLogon = Get-QrTask $qrStartupTask
Write-Host "Local frontend + API + PostgreSQL ($qrOrigin): $local"
Write-Host "Named tunnel task: $state / connected: $connected"
Write-Host "Public frontend + API + PostgreSQL ($qrPublic): $public"
Write-Host "Autostart at user logon: $([bool]($atLogon -and $atLogon.State -ne 'Disabled'))"
if (!($engine -and $local -and $connected -and $public)) { exit 1 }
