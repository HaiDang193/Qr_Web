[CmdletBinding()]
param(
    [ValidateSet('all', 'app', 'db', 'tunnel')][string]$Service = 'all',
    [ValidateRange(1, 5000)][int]$Tail = 50
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'deploy\laptop\operations.ps1')

if ($Service -in @('all', 'app', 'db')) {
    if (Test-DockerEngine) {
        $services = @($Service)
        if ($Service -eq 'all') { $services = @('app', 'db') }
        Invoke-QrCompose logs --no-color --tail $Tail @services | ForEach-Object {
            # SQL statements, query parameters and row details may contain personal data.
            if ($_ -notmatch '\b(?:STATEMENT|DETAIL|CONTEXT|QUERY|HINT):') { Write-Output $_ }
        }
    } else { Write-Warning 'Docker Desktop is unavailable.' }
}
if ($Service -in @('all', 'tunnel')) {
    if (Test-Path -LiteralPath $qrTunnelLog -PathType Leaf) {
        Get-Content -LiteralPath $qrTunnelLog -Tail $Tail | ForEach-Object {
            # An origin failure may include a private QR link in the destination URL.
            $_ -replace '(?i)/(api/)?qr/[^/\s"?#]+', '/qr/[redacted]'
        }
    } else { Write-Host 'No named tunnel log yet.' }
}
