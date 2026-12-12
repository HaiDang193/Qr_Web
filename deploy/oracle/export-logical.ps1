# Export a portable dump on the source architecture, using the encrypted backup as the only input.
param([Parameter(Mandatory)][string]$Snapshot)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$directory = (Resolve-Path -LiteralPath $Snapshot).Path
$manifest = Get-Content -Raw -LiteralPath (Join-Path $directory 'manifest.json') | ConvertFrom-Json
$image = $manifest.sourceImage
if ($image -notmatch '^sha256:[a-f0-9]{64}$' -or $manifest.sourceArchitecture -notmatch '^linux/(amd64|arm64)$') { throw 'Invalid source image or architecture.' }
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
$source = [System.Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes((Join-Path $directory 'postgres.tar.gz.dpapi')),$null,$scope)
$sha = [System.Security.Cryptography.SHA256]::Create()
$digest = [BitConverter]::ToString($sha.ComputeHash($source)).Replace('-','').ToLowerInvariant()
$expected = @($manifest.files | Where-Object { $_.file -eq 'postgres.tar.gz.dpapi' })
if ($expected.Count -ne 1 -or $expected[0].plaintextSHA256 -ne $digest) { throw 'The cold archive differs from its manifest.' }
$target = Join-Path $directory 'qrcare.dump.dpapi'
if (Test-Path -LiteralPath $target) { throw 'A logical copy already exists here.' }
$tool = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'dump-copy.sh')).Path
if ($tool -match '[,"]') { throw 'The Docker bind mount path cannot contain a comma or quote.' }
$docker = (Get-Command docker.exe -ErrorAction SilentlyContinue).Source
if (-not $docker) { $docker = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe' }
$runner = [Diagnostics.ProcessStartInfo]::new()
$runner.FileName = $docker
$runner.Arguments = @('run --rm -i --pull=never --network none --read-only',
    '--tmpfs /var/lib/postgresql/data:rw,size=1g --tmpfs /var/run/postgresql --tmpfs /tmp:rw,size=256m',
    ('--mount "type=bind,src=' + $tool + ',dst=/dump-copy.sh,readonly"'),
    '--platform', $manifest.sourceArchitecture, '--entrypoint /bin/sh', $image, '/dump-copy.sh') -join ' '
$runner.UseShellExecute = $false
$runner.CreateNoWindow = $true
$runner.RedirectStandardInput = $true
$runner.RedirectStandardOutput = $true
$process = [Diagnostics.Process]::Start($runner)
$buffer = [IO.MemoryStream]::new()
try {
    $output = $process.StandardOutput.BaseStream.CopyToAsync($buffer)
    $process.StandardInput.BaseStream.Write($source,0,$source.Length)
    $process.StandardInput.Close()
    $process.WaitForExit()
    $output.GetAwaiter().GetResult() | Out-Null
    if ($process.ExitCode -ne 0) { throw 'The isolated export or pg_restore archive check failed.' }
    $dump = $buffer.ToArray()
    if ($dump.Length -lt 5 -or [Text.Encoding]::ASCII.GetString($dump,0,5) -ne 'PGDMP') { throw 'Invalid custom dump.' }
    $hash = [BitConverter]::ToString($sha.ComputeHash($dump))
    $cipher = [System.Security.Cryptography.ProtectedData]::Protect($dump,$null,$scope)
    $file = [IO.File]::Open($target,[IO.FileMode]::CreateNew)
    try { $file.Write($cipher,0,$cipher.Length) } finally { $file.Dispose() }
    $readback = [System.Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($target),$null,$scope)
    if ([BitConverter]::ToString($sha.ComputeHash($readback)) -ne $hash) { throw 'The saved dump failed verification.' }
    Write-Output "Verified portable dump: $target ($($dump.Length) bytes)"
} finally {
    $process.Dispose()
    $buffer.Dispose()
    $sha.Dispose()
}
