# Per-user installation. Does not change registry settings or install dependencies.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'KOVOSFX'
$target = Join-Path $env:APPDATA 'Adobe\CEP\extensions\KOVOSFX'
$parts = @('CSXS','host','client\dist')
if (Get-Process -Name 'Adobe Premiere Pro' -ErrorAction SilentlyContinue) { throw 'Close Premiere Pro, then run the installer again.' }
foreach ($relative in @('CSXS\manifest.xml','client\dist\index.html','client\dist\CSInterface.js','host\host.jsx')) {
    if (-not (Test-Path -LiteralPath (Join-Path $source $relative) -PathType Leaf)) { throw "Incomplete installer package: $relative" }
}
[xml]$manifest = Get-Content -LiteralPath (Join-Path $source 'CSXS\manifest.xml') -Raw
if ($manifest.ExtensionManifest.ExtensionBundleId -ne 'com.kovochiisan.kovosfx') { throw 'Unexpected extension ID.' }
if ([IO.Path]::GetFullPath($source).TrimEnd('\') -eq [IO.Path]::GetFullPath($target).TrimEnd('\')) { throw 'Extract the installer outside the CEP extensions directory.' }
Write-Host "Install KOVOSFX to: $target"
Write-Host 'Existing runtime folders will be backed up. Your source files and .git directory are not deleted.'
if ((Read-Host 'Type INSTALL to continue') -cne 'INSTALL') { Write-Host 'Installation cancelled.'; return }
$backup = Join-Path $env:LOCALAPPDATA ('KOVOSFX\Backups\' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0,8))
$changed = New-Object 'System.Collections.Generic.List[string]'
$moved = New-Object 'System.Collections.Generic.List[string]'
New-Item -ItemType Directory -Path $target -Force | Out-Null
# Do not follow junctions/symlinks at runtime paths during replacement.
foreach ($p in @($target,(Join-Path $target 'client')) + @($parts | ForEach-Object { Join-Path $target $_ })) {
    if ((Test-Path -LiteralPath $p) -and ((Get-Item -LiteralPath $p -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "Refusing to replace a reparse point: $p" }
}
try {
    foreach ($part in $parts) {
        $dest = Join-Path $target $part
        $saved = Join-Path $backup $part
        New-Item -ItemType Directory -Path (Split-Path -Parent $dest) -Force | Out-Null
        if (Test-Path -LiteralPath $dest) {
            New-Item -ItemType Directory -Path (Split-Path -Parent $saved) -Force | Out-Null
            Move-Item -LiteralPath $dest -Destination $saved
            $moved.Add($part)
        }
        $changed.Add($part)
        Copy-Item -LiteralPath (Join-Path $source $part) -Destination $dest -Recurse
    }
} catch {
    $failure = $_
    foreach ($part in $changed) {
        $dest = Join-Path $target $part
        if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Recurse -Force -ErrorAction Continue }
        if ($moved.Contains($part)) {
            Move-Item -LiteralPath (Join-Path $backup $part) -Destination $dest -ErrorAction Continue
        }
    }
    throw "Installation failed. Rollback attempted; check backup at $backup. $failure"
}
Write-Host 'KOVOSFX runtime installed.' -ForegroundColor Green
if ($moved.Count -gt 0) { Write-Host "Previous runtime backup: $backup" }
Write-Host 'Open Premiere Pro > Window > Extensions (Legacy) > KovoSFX.'
Write-Host 'Unsigned CEP development mode and FFmpeg are not configured by this installer. See INSTALL.txt.'
