# Create a Windows-user-protected cold snapshot of the stopped laptop deployment.
# Source volumes stay read-only. This snapshot is for PostgreSQL 17 on the source architecture.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$docker = (Get-Command docker.exe -ErrorAction SilentlyContinue).Source
if (-not $docker) { $docker = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe' }
if (-not (Test-Path -LiteralPath $docker)) { throw 'Docker Desktop CLI was not found.' }

function Read-Docker([string[]]$Command) {
    $result = & $docker @Command
    if ($LASTEXITCODE -ne 0) { throw "Docker command failed: $($Command[0])" }
    return $result
}
function Confirm-ColdSource {
    foreach ($container in 'qrcare-prod-db-1','qrcare-prod-app-1') {
        $state = Read-Docker @('inspect','--format','{{.State.Status}}/{{.State.ExitCode}}',$container)
        if ($state -ne 'exited/0') { throw "Expected a cleanly stopped container: $container" }
    }
    foreach ($vol in 'qrcare-prod_db','qrcare-prod_storage') {
        $null = Read-Docker @('volume','inspect','--format','{{.Name}}',$vol)
        if (@(Read-Docker @('ps','--filter',"volume=$vol",'-q')).Count) { throw "An active container uses $vol." }
    }
}
Confirm-ColdSource
$dbMount = Read-Docker @('inspect','--format','{{range .Mounts}}{{.Name}}:{{.Destination}} {{end}}','qrcare-prod-db-1')
$avatarMount = Read-Docker @('inspect','--format','{{range .Mounts}}{{.Name}}:{{.Destination}} {{end}}','qrcare-prod-app-1')
if ($dbMount.Trim() -ne 'qrcare-prod_db:/var/lib/postgresql/data' -or $avatarMount.Trim() -ne 'qrcare-prod_storage:/data/storage') {
    throw 'The actual source mounts differ from the expected deployment.'
}
$dbImage = Read-Docker @('inspect','--format','{{.Image}}','qrcare-prod-db-1')
$arch = Read-Docker @('image','inspect','--format','{{.Os}}/{{.Architecture}}',$dbImage)
$declared = Read-Docker @('image','inspect','--format','{{json .Config.Volumes}}',$dbImage)
if (@(($declared | ConvertFrom-Json).PSObject.Properties.Name) -ne '/var/lib/postgresql/data') { throw 'Unexpected volumes on PostgreSQL image.' }
$helper = @('run','--rm','--pull=never','--network','none','--read-only','--security-opt','no-new-privileges',
    '--mount','type=volume,src=qrcare-prod_db,dst=/var/lib/postgresql/data,readonly,volume-nocopy',
    '--mount','type=volume,src=qrcare-prod_storage,dst=/data/storage,readonly,volume-nocopy','-e','LC_ALL=C')
$control = Read-Docker ($helper + @('--entrypoint','pg_controldata',$dbImage,'/var/lib/postgresql/data'))
if (-not ($control -match '^Database cluster state:\s+shut down\s*$')) { throw 'PostgreSQL did not shut down cleanly.' }
$links = Read-Docker ($helper + @('--entrypoint','find',$dbImage,'/var/lib/postgresql/data','-type','l'))
if ($links) { throw 'The data directory has symlinks; review WAL and tablespace targets before backup.' }

$out = Join-Path $env:LOCALAPPDATA ('QrCareOracleBackups\' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -Path $out -ItemType Directory -Force
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User
$acl = [System.Security.AccessControl.DirectorySecurity]::new()
$acl.SetOwner($sid)
$acl.SetAccessRuleProtection($true, $false)
$acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))
Set-Acl -LiteralPath $out -AclObject $acl
$entries = @()
$scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
foreach ($part in @(@('postgres','/var/lib/postgresql','data'),@('avatars','/data','storage'))) {
    $argsList = $helper + @('--entrypoint','tar',$dbImage,'-C',$part[1],'-czf','-',$part[2])
    # Docker arguments here consist solely of validated IDs and constant tokens without whitespace.
    $processInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $processInfo.FileName = $docker
    $processInfo.Arguments = $argsList -join ' '
    $processInfo.UseShellExecute = $false
    $processInfo.CreateNoWindow = $true
    $processInfo.RedirectStandardOutput = $true
    $process = [System.Diagnostics.Process]::Start($processInfo)
    $stream = [System.IO.MemoryStream]::new()
    try {
        $process.StandardOutput.BaseStream.CopyTo($stream)
        $process.WaitForExit()
        if ($process.ExitCode -ne 0) { throw 'Archiving the read-only source failed.' }
        $bytes = $stream.ToArray()
    } finally {
        $process.Dispose()
        $stream.Dispose()
    }
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $plainDigest = [BitConverter]::ToString($sha.ComputeHash($bytes)).Replace('-','').ToLowerInvariant()
    $dst = Join-Path $out ($part[0] + '.tar.gz.dpapi')
    [IO.File]::WriteAllBytes($dst, [System.Security.Cryptography.ProtectedData]::Protect($bytes,$null,$scope))
    $recovered = [System.Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($dst),$null,$scope)
    if ([BitConverter]::ToString($sha.ComputeHash($recovered)).Replace('-','').ToLowerInvariant() -ne $plainDigest) {
        throw 'Snapshot verification failed.'
    }
    $reader = [Diagnostics.ProcessStartInfo]::new()
    $reader.FileName = (Get-Command tar.exe).Source
    $reader.Arguments = '-tzf -'
    $reader.UseShellExecute = $false
    $reader.CreateNoWindow = $true
    $reader.RedirectStandardInput = $true
    $reader.RedirectStandardOutput = $true
    $proc = [Diagnostics.Process]::Start($reader)
    $listing = $proc.StandardOutput.ReadToEndAsync()
    $proc.StandardInput.BaseStream.Write($recovered,0,$recovered.Length)
    $proc.StandardInput.Close()
    $proc.WaitForExit()
    if ($proc.ExitCode -ne 0) { throw 'The recovered data was not a readable tar archive.' }
    $names = @(($listing.GetAwaiter().GetResult() -split '\r?\n') | Where-Object { $_ })
    if ($part[0] -eq 'postgres' -and ('data/PG_VERSION' -notin $names -or 'data/global/pg_control' -notin $names)) { throw 'Incomplete PostgreSQL archive.' }
    if ($part[0] -eq 'avatars' -and 'storage/' -notin $names) { throw 'Incomplete storage archive.' }
    $entries += [ordered]@{ file=[IO.Path]::GetFileName($dst); plaintextSHA256=$plainDigest; bytes=$recovered.Length; archiveEntries=$names.Count }
    $proc.Dispose()
    $sha.Dispose()
}
Confirm-ColdSource
$manifest = [ordered]@{ createdUTC=[DateTime]::UtcNow.ToString('o'); sourceArchitecture=$arch; sourceImage=$dbImage; scope='Windows DPAPI CurrentUser'; files=$entries }
$manifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $out 'manifest.json') -Encoding UTF8
Write-Output "Verified cold snapshot: $out"
Write-Output "Source architecture: $arch"
foreach ($e in $entries) { Write-Output "$($e.file): $($e.archiveEntries) tar entries, $($e.bytes) compressed bytes." }
