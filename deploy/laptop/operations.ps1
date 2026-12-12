# Shared Windows PowerShell 5.1 helpers for the existing laptop deployment.
$qrRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$qrDeploy = Join-Path $qrRoot 'deploy'
$qrOrigin = 'http://127.0.0.1:4800'
$qrPublic = 'https://qranmove.com'
$qrTunnelDir = Join-Path $env:LOCALAPPDATA 'QR-Care\tunnel'
$qrConfig = Join-Path $qrTunnelDir 'config.yml'
$qrTunnelLog = Join-Path $qrTunnelDir 'cloudflared.log'
$qrMetrics = '127.0.0.1:20481'
$qrTunnelTask = 'QR Care - qranmove.com tunnel'
$qrStartupTask = 'QR Care - qranmove.com startup'
$qrTaskDescription = 'QR Care laptop deployment for qranmove.com'

function Enter-QrOperation {
    # Serialize the logon task and manual start/stop while they change service state.
    $mutex = [System.Threading.Mutex]::new($false, 'Local\QR-Care-qranmove-operations')
    try { [void]$mutex.WaitOne() } catch [System.Threading.AbandonedMutexException] { }
    return $mutex
}

function Get-DockerCli {
    $candidates = @(
        (Get-Command docker.exe -ErrorAction SilentlyContinue).Source
        (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe')
        (Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe')
    )
    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path -LiteralPath $candidate -PathType Leaf)) { return $candidate }
    }
    throw 'Docker Desktop CLI was not found.'
}

function Invoke-LocalDocker {
    & (Get-DockerCli) --context desktop-linux @args
    if ($LASTEXITCODE -ne 0) { throw "Docker command failed ($($args[0]), exit $LASTEXITCODE)." }
}

function Invoke-QrCompose {
    $envFile = Join-Path $qrDeploy 'production.env'
    if (!(Test-Path -LiteralPath $envFile -PathType Leaf)) {
        throw 'Restore deploy/production.env from this deployment before starting its existing database.'
    }
    Invoke-LocalDocker compose -p qrcare-prod --env-file $envFile -f (Join-Path $qrDeploy 'compose.yml') @args
}

function Test-DockerEngine {
    $cli = Get-DockerCli
    try {
        & $cli --context desktop-linux version --format '{{.Server.Version}}' *> $null
        return $LASTEXITCODE -eq 0
    } catch { return $false }
}

function Start-DockerEngine {
    if (Test-DockerEngine) { return }
    if (!(Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) {
        $desktop = @(
            (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe')
            (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe')
        ) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
        if (!$desktop) { throw 'Docker Desktop was not found.' }
        Start-Process -FilePath $desktop -WindowStyle Hidden
    }
    Write-Host 'Waiting for Docker Desktop...'
    $deadline = [DateTime]::UtcNow.AddMinutes(3)
    do {
        Start-Sleep -Seconds 3
        if (Test-DockerEngine) { return }
    } while ([DateTime]::UtcNow -lt $deadline)
    throw 'Docker Desktop did not start the desktop-linux engine in time.'
}

function Confirm-LaptopCompose {
    # Read the resolved configuration in memory. It contains credentials.
    $cfg = (Invoke-QrCompose config --format json | Out-String) | ConvertFrom-Json
    $ports = @($cfg.services.app.ports)
    if ($ports.Count -ne 1 -or $ports[0].host_ip -ne '127.0.0.1' -or
        $ports[0].published -ne '4800' -or $ports[0].target -ne 4000 -or $cfg.services.db.ports) {
        throw 'Expected app on 127.0.0.1:4800 and no published database ports. Check deploy/production.env and compose.yml.'
    }
    $appEnv = $cfg.services.app.environment
    if ($appEnv.APP_ORIGIN -cne $qrPublic -or $appEnv.PUBLIC_QR_BASE_URL -cne $qrPublic -or
        $appEnv.NODE_ENV -cne 'production' -or $appEnv.TRUST_PROXY -ne '1' -or
        ($null -ne $appEnv.COOKIE_SECURE -and $appEnv.COOKIE_SECURE -notin @('true', '1'))) {
        throw 'Check the production origin, public QR URL, proxy hop count and secure cookies in deploy/production.env.'
    }
    if ($appEnv.POSTGRES_PASSWORD -cne $cfg.services.db.environment.POSTGRES_PASSWORD) {
        throw 'A shell variable overrides the saved PostgreSQL credential. Use a clean shell.'
    }
    if ($cfg.volumes.db.name -ne 'qrcare-prod_db' -or $cfg.volumes.storage.name -ne 'qrcare-prod_storage') {
        throw 'The configured volume names differ from the existing laptop deployment.'
    }
    Invoke-LocalDocker volume inspect --format '{{.Name}}' qrcare-prod_db qrcare-prod_storage | Out-Null
}

function Test-QrSite([string]$BaseUrl) {
    try {
        $health = Invoke-RestMethod "$BaseUrl/api/health" -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 6
        if ($health.success -ne $true -or $health.data.database -ne 'up') { return $false }
        $login = Invoke-WebRequest "$BaseUrl/login" -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 6
        return $login.StatusCode -eq 200 -and $login.Content -match 'id="root"' -and $login.Content -match '/assets/'
    } catch { return $false }
}

function Get-QrTask([string]$Name) {
    $task = Get-ScheduledTask -TaskPath '\' -TaskName $Name -ErrorAction SilentlyContinue
    if ($task -and $task.Description -ne $qrTaskDescription) {
        throw "An unrelated scheduled task uses the name '$Name'."
    }
    return $task
}

function Register-QrTask($Name, $Action, $Trigger) {
    $existing = Get-QrTask $Name
    if ($existing) {
        $oldAction = @($existing.Actions)[0]
        if ($oldAction.Execute -ne $Action.Execute -or $oldAction.Arguments -cne $Action.Arguments) {
            throw "Check the existing action of scheduled task '$Name' before replacing it."
        }
        return
    }
    $user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable `
        -RestartInterval (New-TimeSpan -Minutes 1) -RestartCount 3
    $options = @{ TaskName = $Name; TaskPath = '\'; Action = $Action; Principal = $principal
        Settings = $settings; Description = $qrTaskDescription }
    if ($Trigger) { $options.Trigger = $Trigger }
    Register-ScheduledTask @options | Out-Null
}

function Install-QrTunnelTask {
    $binary = (Get-Command cloudflared.exe -ErrorAction Stop).Source
    $arguments = 'tunnel --config "{0}" --no-autoupdate --metrics {1} --loglevel warn --logfile "{2}" run' -f $qrConfig, $qrMetrics, $qrTunnelLog
    $action = New-ScheduledTaskAction -Execute $binary -Argument $arguments
    Register-QrTask $qrTunnelTask $action $null
}

function Start-QrTunnel {
    if (!(Test-Path -LiteralPath $qrConfig -PathType Leaf)) {
        throw 'Cloudflare Named Tunnel configuration is missing. Run deploy\laptop\setup-tunnel.ps1, then start.ps1.'
    }
    Install-QrTunnelTask
    if ((Get-QrTask $qrTunnelTask).State -ne 'Running') {
        Start-ScheduledTask -TaskPath '\' -TaskName $qrTunnelTask
    }
}

function Test-QrTunnel {
    if ((Get-QrTask $qrTunnelTask).State -ne 'Running') { return $false }
    try {
        return (Invoke-WebRequest "http://$qrMetrics/ready" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200
    } catch { return $false }
}
