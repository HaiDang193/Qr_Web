# Package only the source and configuration used by the private OCI deployment.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$fixed = @(
    '.dockerignore', 'Dockerfile', 'package.json', 'package-lock.json', 'tsconfig.base.json',
    'shared/package.json', 'shared/tsconfig.json',
    'backend/package.json', 'backend/tsconfig.json', 'backend/tsconfig.build.json',
    'backend/migrations/meta/_journal.json',
    'frontend/package.json', 'frontend/tsconfig.json', 'frontend/vite.config.ts', 'frontend/index.html',
    'frontend/public/anmove-bg.png', 'frontend/public/anmove-logo.png',
    'frontend/public/favicon.png', 'frontend/public/favicon.svg', 'frontend/public/theme-init.js',
    'frontend/src/assets/anmove-bg.png', 'frontend/src/assets/anmove-logo.png',
    'deploy/compose.yml', 'deploy/backup.sh'
)
$stage = @(
    'deploy/oracle/bootstrap.sh', 'deploy/oracle/stage.sh', 'deploy/oracle/preview.conf',
    'deploy/oracle/compose.private.yml', 'deploy/oracle/qrcare-private-backup.service',
    'deploy/oracle/qrcare-private-backup.timer'
)
$tracked = @(git -C $repo ls-files)
if ($LASTEXITCODE -ne 0) { throw 'Cannot read the tracked source list.' }
foreach ($name in $fixed) {
    if ($name -cnotin $tracked) { throw "Missing tracked build input: $name" }
}
$sources = @($tracked | Where-Object {
    ($_ -cmatch '^(backend|shared)/src/([\w-]+/)*[\w.-]+\.ts$' -or
     $_ -cmatch '^frontend/src/([\w-]+/)*[\w.-]+\.(tsx?|css)$' -or
     $_ -cmatch '^backend/migrations/\d+_[\w-]+\.sql$') -and
    $_ -cnotmatch '/(__tests__|tests|fixtures)/|\.(test|spec)\.[^/]+$'
})
$members = @(($fixed + $sources + $stage) | Sort-Object -Unique)
foreach ($name in $members) {
    $file = Get-Item -LiteralPath (Join-Path $repo $name) -Force
    if ($file.PSIsContainer -or $file.Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) {
        throw "Expected a regular source file: $name"
    }
    for ($dir = $file.Directory; $dir.FullName -ne $repo; $dir = $dir.Parent) {
        if ($null -eq $dir -or $dir.Attributes.HasFlag([IO.FileAttributes]::ReparsePoint)) {
            throw "Unexpected source directory: $name"
        }
    }
}

$out = Join-Path ([IO.Path]::GetTempPath()) ('qrcare-source-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($out)
$list = Join-Path $out 'members.txt'
$archive = Join-Path $out 'qrcare-source.tar.gz'
try {
    [IO.File]::WriteAllLines($list, $members, [Text.UTF8Encoding]::new($false))
    tar -czf $archive -C $repo -T $list
    if ($LASTEXITCODE -ne 0) { throw 'Archive creation failed.' }
    $actual = @(tar -tzf $archive)
    if ($LASTEXITCODE -ne 0 -or $actual.Count -ne $members.Count -or
        (Compare-Object -ReferenceObject $members -DifferenceObject $actual -CaseSensitive)) {
        throw 'Archive contents differ from the allowlist.'
    }
    $hash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Output "Archive: $archive"
    Write-Output "Files: $($members.Count)"
    Write-Output "SHA256: $hash"
} catch {
    if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive }
    throw
} finally {
    if (Test-Path -LiteralPath $list) { Remove-Item -LiteralPath $list }
}
