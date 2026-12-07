# Build a release tarball on Windows for the Raspberry Pi.
#
#   powershell -ExecutionPolicy Bypass -File deploy\make-release.ps1
#   scp releases\organic-farm-<commit>.tar.gz pi@pi.local:~
#
# The tarball holds backend/, deploy/, README.md and .env.example from the committed HEAD,
# plus web/dist built from this checkout. It never contains .env, databases, backups or secrets.
param([switch]$SkipBuild)

$ErrorActionPreference = 'Stop'
# Windows' own bsdtar: from Git Bash, plain `tar` is GNU tar, which reads `D:\...` as a remote host.
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
if (-not (Test-Path $tar)) { throw "$tar not found (Windows 10 1803 or later ships it)." }
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

$dirty = git status --porcelain -- backend deploy web/src web/index.html
if ($dirty) { throw "Commit the changes in backend/, deploy/ or web/ first: the release is built from HEAD." }

if (-not $SkipBuild) {
    Push-Location web
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build failed." }
    } finally { Pop-Location }
}
if (-not (Test-Path web/dist/index.html)) { throw "web/dist/index.html is missing; build the web app first." }

$commit = (git rev-parse --short HEAD).Trim()
$stage = Join-Path ([IO.Path]::GetTempPath()) "organic-farm-release-$commit"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force $stage | Out-Null

git archive --format=tar -o "$stage.tar" HEAD backend deploy README.md .env.example
if ($LASTEXITCODE -ne 0) { throw "git archive failed." }
& $tar -xf "$stage.tar" -C $stage
if ($LASTEXITCODE -ne 0) { throw "Extracting the git archive failed." }
Remove-Item "$stage.tar"
New-Item -ItemType Directory -Force (Join-Path $stage web) | Out-Null
Copy-Item -Recurse web/dist (Join-Path $stage web/dist)
"commit=$commit`nbuilt=$((Get-Date).ToString('s'))" | Set-Content -Encoding ascii (Join-Path $stage RELEASE)

New-Item -ItemType Directory -Force releases | Out-Null
$out = Join-Path $root "releases/organic-farm-$commit.tar.gz"
& $tar -czf $out -C $stage .
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $out)) { throw "Writing $out failed." }
Remove-Item -Recurse -Force $stage
Write-Host "Release written to $out"
