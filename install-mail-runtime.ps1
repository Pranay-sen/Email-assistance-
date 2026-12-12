[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$runtimeDir = Join-Path $PSScriptRoot '.runtime'
New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null

function Get-VerifiedFile($Url, $File, $ExpectedHash) {
    if (Test-Path -LiteralPath $File) {
        if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash -ieq $ExpectedHash) { return }
        throw "The checksum of $File differs from the pinned release. Move it aside before retrying."
    }
    $temporary = "$File.$([Guid]::NewGuid().ToString('N')).partial"
    try {
        & curl.exe -fsSL --retry 2 --max-time 900 $Url -o $temporary
        if ($LASTEXITCODE -ne 0) { throw 'Download failed.' }
        if ((Get-FileHash -LiteralPath $temporary -Algorithm SHA256).Hash -ine $ExpectedHash) { throw 'Download checksum mismatch.' }
        [IO.File]::Move($temporary, $File)
    } finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
    }
}

$archive = Join-Path $runtimeDir 'mongodb.zip'
$mongoBin = Join-Path $runtimeDir 'mongod.exe'
if (!(Test-Path -LiteralPath $mongoBin)) {
    Get-VerifiedFile 'https://fastdl.mongodb.org/windows/mongodb-windows-x86_64-8.0.38.zip' $archive '85147ae32f9bb9a2e5a0a3875b0ffcc4423ab7a49bc4f75cb4bbc9811883d3de'
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        $entry = $zip.Entries | Where-Object FullName -Match '[/\\]bin[/\\]mongod\.exe$' | Select-Object -First 1
        if (!$entry) { throw 'The verified release did not contain mongod.exe.' }
        $tempExe = Join-Path $runtimeDir "mongod-$([Guid]::NewGuid()).partial"
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $tempExe)
        [IO.File]::Move($tempExe, $mongoBin)
    } finally {
        $zip.Dispose()
    }
}
if ((Get-FileHash -LiteralPath $mongoBin -Algorithm SHA256).Hash -ine '33F04B3C295BA02D39683507C39132A27D38D2D19E5D0711971F3CB2569BCA68') { throw 'Installed database binary does not match the verified release.' }
Get-VerifiedFile 'https://github.com/cloudflare/cloudflared/releases/download/2026.11.2/cloudflared-windows-amd64.exe' (Join-Path $runtimeDir 'cloudflared.exe') '555b46c85582461d189cac30d14ad05480d612613801be9f110b8ce08c5b2113'
Write-Output 'Hawk Mail runtime is ready.'
