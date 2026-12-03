# Builds a Windows ZIP installer using the project's existing audited dependencies.
[CmdletBinding()]
param([string]$OutputDirectory = [Environment]::GetFolderPath('Desktop'))
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$stage = Join-Path ([IO.Path]::GetTempPath()) ('KOVOSFX-package-' + [guid]::NewGuid().ToString('N'))
try {
    Push-Location $root
    try {
        & npm.cmd --prefix frontend run build
        if ($LASTEXITCODE -ne 0) { throw 'Vite build failed. No installer was created.' }
        & node.exe tests/smoke.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Smoke tests failed.' }
        & node.exe tests/ui-helpers.cjs
        if ($LASTEXITCODE -ne 0) { throw 'UI helper tests failed.' }
    } finally { Pop-Location }
    foreach ($relative in @('CSXS\manifest.xml','client\dist\index.html','client\dist\CSInterface.js','host\host.jsx')) {
        if (-not (Test-Path -LiteralPath (Join-Path $root $relative) -PathType Leaf)) { throw "Required runtime file missing: $relative" }
    }
    $runtime = Join-Path $stage 'KOVOSFX'
    New-Item -ItemType Directory -Path (Join-Path $runtime 'client') -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $root 'CSXS') -Destination $runtime -Recurse
    Copy-Item -LiteralPath (Join-Path $root 'host') -Destination $runtime -Recurse
    Copy-Item -LiteralPath (Join-Path $root 'client\dist') -Destination (Join-Path $runtime 'client') -Recurse
    foreach ($name in @('Install-KOVOSFX.ps1','Install-KOVOSFX.cmd','INSTALL.txt')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $stage
    }
    New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
    $output = Join-Path $OutputDirectory 'KOVOSFX_Windows_Installer.zip'
    Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $output -Force
    Write-Host "Installer package created: $output" -ForegroundColor Green
} finally {
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
}
