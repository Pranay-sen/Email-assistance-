[CmdletBinding()]
param([switch]$Share, [switch]$DatabaseOnly)

$ErrorActionPreference = 'Stop'
$runtimeDir = Join-Path $PSScriptRoot '.runtime'
$backendDir = Join-Path $PSScriptRoot 'backend'
$dataDir = Join-Path $runtimeDir 'data'
$mongoBin = Join-Path $runtimeDir 'mongod.exe'
$tunnelBin = Join-Path $runtimeDir 'cloudflared.exe'

function Test-Listening([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $client.Connect('127.0.0.1', $Port)
        return $true
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

function Get-MailHealth {
    try {
        $health = Invoke-RestMethod -Uri 'http://127.0.0.1:3001/api/health' -TimeoutSec 3
        return ($health.app -eq 'hawk-mail' -and $health.status -eq 'ok')
    } catch {
        return $false
    }
}

function Start-OwnedProcess($Executable, $Arguments, $Directory, $Label) {
    $outputFile = Join-Path $runtimeDir "$Label.out.log"
    $errorFile = Join-Path $runtimeDir "$Label.err.log"
    $process = Start-Process -FilePath $Executable -ArgumentList $Arguments -WorkingDirectory $Directory -RedirectStandardOutput $outputFile -RedirectStandardError $errorFile -WindowStyle Hidden -PassThru
    Set-Content -LiteralPath (Join-Path $runtimeDir "$Label.pid") -Value $process.Id
    return $process
}

New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
$remoteDatabase = $false
$envPath = Join-Path $backendDir '.env'
if (Test-Path -LiteralPath $envPath) {
    $configured = [regex]::Match((Get-Content -Raw -LiteralPath $envPath), '(?m)^MONGODB_URL=(.+)$').Groups[1].Value.Trim().Trim('"').Trim("'")
    $remoteDatabase = $configured -and ($configured -notmatch '^mongodb://(?:[^@/]+@)?127\.0\.0\.1:27028/hawkmail(?:\?|$)')
}
if (!$remoteDatabase) {
    if (!(Test-Path -LiteralPath $mongoBin)) { throw 'Install the project runtime with ./install-mail-runtime.ps1 first.' }
    New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
    if (!(Test-Listening 27028)) {
        $mongo = Start-OwnedProcess $mongoBin @('--bind_ip', '127.0.0.1', '--port', '27028', '--auth', '--dbpath', ('"' + $dataDir + '"'), '--logpath', ('"' + (Join-Path $runtimeDir 'mongo.log') + '"'), '--logappend') $runtimeDir 'mongo'
        for ($attempt = 0; $attempt -lt 60 -and !(Test-Listening 27028); $attempt++) {
            if ($mongo.HasExited) { throw 'Local database startup failed. See .runtime/mongo.log.' }
            Start-Sleep -Milliseconds 500
        }
    }
    $mongoPidFile = Join-Path $runtimeDir 'mongo.pid'
    if (!(Test-Path -LiteralPath $mongoPidFile)) { throw 'Port 27028 already has a listener. Stop the other service before starting this database.' }
    $mongoPid = [int](Get-Content -Raw -LiteralPath $mongoPidFile)
    $owner = Get-Process -Id $mongoPid -ErrorAction SilentlyContinue
    if (!$owner -or $owner.Path -ne $mongoBin -or !(Test-Listening 27028)) { throw 'Database ownership could not be verified. Check .runtime/mongo.log.' }
    & node (Join-Path $PSScriptRoot 'mail-database.cjs') setup
    if ($LASTEXITCODE -ne 0) { throw 'Could not configure the local database.' }
}
if ($DatabaseOnly) { return }
if (!(Test-Path -LiteralPath (Join-Path $PSScriptRoot 'frontend/dist/index.html'))) { throw 'Build the frontend with npm.cmd --prefix frontend run build first.' }
if (!(Get-MailHealth)) {
    if (Test-Listening 3001) { throw 'Port 3001 already belongs to a service that did not pass the Hawk Mail health check.' }
    $server = Start-OwnedProcess (Get-Command node).Source @('server.js') $backendDir 'mail'
    for ($attempt = 0; $attempt -lt 30 -and !(Get-MailHealth); $attempt++) {
        if ($server.HasExited) { throw 'Hawk Mail could not start. See .runtime/mail.err.log.' }
        Start-Sleep -Milliseconds 500
    }
}
if (!(Get-MailHealth)) { throw 'Hawk Mail did not become ready. Check .runtime/mail.err.log.' }
Write-Output 'Hawk Mail is running at http://127.0.0.1:3001'
if (!$Share) { return }
if (!(Test-Path -LiteralPath $tunnelBin)) { throw 'Install the sharing helper with ./install-mail-runtime.ps1 first.' }
$tunnelPidFile = Join-Path $runtimeDir 'tunnel.pid'
$tunnel = $null
if (Test-Path -LiteralPath $tunnelPidFile) {
    $tunnel = Get-Process -Id ([int](Get-Content -LiteralPath $tunnelPidFile -Raw)) -ErrorAction SilentlyContinue
    if ($tunnel -and $tunnel.Path -ne $tunnelBin) { $tunnel = $null }
}
if (!$tunnel) {
    $tunnel = Start-OwnedProcess $tunnelBin @('tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', 'http://127.0.0.1:3001') $runtimeDir 'tunnel'
}
$tunnelLog = Join-Path $runtimeDir 'tunnel.err.log'
for ($attempt = 0; $attempt -lt 45; $attempt++) {
    if ($tunnel.HasExited) { throw 'HTTPS sharing exited. Check .runtime/tunnel.err.log.' }
    $log = Get-Content -Raw -LiteralPath $tunnelLog -ErrorAction SilentlyContinue
    if ($log -match 'https://[a-z0-9-]+\.trycloudflare\.com' -and $log -match 'Registered tunnel connection') {
        Write-Output ([regex]::Match($log, 'https://[a-z0-9-]+\.trycloudflare\.com').Value)
        return
    }
    Start-Sleep -Seconds 1
}
throw 'The tunnel has not connected. Check .runtime/tunnel.err.log.'
