[CmdletBinding()]
param([switch]$SkipDns)

$ErrorActionPreference = 'Stop'
$cloudflared = (Get-Command cloudflared -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$tunnelName = 'qrcare-qranmove'
$publicHost = 'qranmove.com'
$credentialDir = Join-Path $env:USERPROFILE '.cloudflared'
$certificate = Join-Path $credentialDir 'cert.pem'
$configDir = Join-Path $env:LOCALAPPDATA 'QR-Care\tunnel'
$configPath = Join-Path $configDir 'config.yml'

if (!(Test-Path -LiteralPath $certificate -PathType Leaf)) {
    throw "Run 'cloudflared tunnel login', authorize qranmove.com in the browser, then run this script again."
}

function Invoke-Cloudflared([string[]]$Arguments) {
    # Windows PowerShell 5.1 turns native stderr into errors even for successful commands.
    $ErrorActionPreference = 'Continue'
    $stdout = & $cloudflared @Arguments 2>$null
    [pscustomobject]@{ ExitCode = $LASTEXITCODE; Output = $stdout -join "`n" }
}

function Get-DemoTunnel {
    $result = Invoke-Cloudflared @('tunnel', '--origincert', $certificate, 'list', '--name', $tunnelName, '--output', 'json')
    if ($result.ExitCode -ne 0 -or !$result.Output.Trim()) {
        throw 'Cannot list Cloudflare tunnels. Check the account certificate, connectivity and account permissions.'
    }
    $matchesByName = @(($result.Output | ConvertFrom-Json) | Where-Object { $_ -and $_.name -ceq $tunnelName })
    if ($matchesByName.Count -gt 1) { throw "Multiple active tunnels match $tunnelName. Review the Cloudflare account." }
    if ($matchesByName.Count -eq 1) { return ([guid]$matchesByName[0].id).ToString() }
}

$tunnelId = Get-DemoTunnel
if (!$tunnelId) {
    if (Test-Path -LiteralPath $configPath) {
        throw "A local config already exists at $configPath but the authorized account has no matching tunnel. Check the account."
    }
    # Use cloudflared's default UUID-based credential file in the logged-in user's profile.
    if ($env:TUNNEL_CRED_FILE) { throw 'Unset TUNNEL_CRED_FILE for this setup so cloudflared can use a unique file for the new tunnel.' }
    $null = Invoke-Cloudflared @('tunnel', '--origincert', $certificate, 'create', $tunnelName)
    $tunnelId = Get-DemoTunnel
    if (!$tunnelId) { throw "Could not create $tunnelName. Verify the account permissions and run setup again." }
}

$credentials = Join-Path $credentialDir "$tunnelId.json"
if (!(Test-Path -LiteralPath $credentials -PathType Leaf)) {
    throw "Cloudflare already has tunnel $tunnelName ($tunnelId). Restore its original credential file to $credentials before continuing."
}
$quotedPath = $credentials.Replace("'", "''")
$configText = @"
tunnel: $tunnelId
credentials-file: '$quotedPath'
ingress:
  - hostname: $publicHost
    service: http://127.0.0.1:4800
  - service: http_status:404
"@
$configText += "`n"

[void][IO.Directory]::CreateDirectory($configDir)
if ([IO.File]::Exists($configPath)) {
    $current = [IO.File]::ReadAllText($configPath).Replace("`r`n", "`n")
    if ($current -cne $configText.Replace("`r`n", "`n")) {
        throw "Existing config at $configPath differs. Review it before rerunning setup."
    }
} else {
    $stagedConfig = Join-Path $configDir ("config-" + [guid]::NewGuid() + '.yml')
    try {
        [IO.File]::WriteAllText($stagedConfig, $configText, [Text.UTF8Encoding]::new($false))
        $validation = Invoke-Cloudflared @('tunnel', '--config', $stagedConfig, 'ingress', 'validate')
        if ($validation.ExitCode -ne 0) { throw 'cloudflared rejected the QR Care ingress configuration.' }
        [IO.File]::Move($stagedConfig, $configPath)
    } finally {
        if ([IO.File]::Exists($stagedConfig)) { [IO.File]::Delete($stagedConfig) }
    }
}
Write-Host "Configured $tunnelName ($tunnelId) at $configPath"
if (!$SkipDns) {
    # An explicit false also overrides a pre-existing TUNNEL_FORCE_PROVISIONING_DNS setting.
    $route = Invoke-Cloudflared @('tunnel', '--origincert', $certificate, 'route', 'dns', '--overwrite-dns=false', $tunnelId, $publicHost)
    if ($route.ExitCode -ne 0) {
        throw "DNS routing failed. Verify the authorized zone is $publicHost and inspect existing apex DNS records in Cloudflare before retrying."
    }
    Write-Host "Cloudflare accepted the DNS route for $publicHost."
}
