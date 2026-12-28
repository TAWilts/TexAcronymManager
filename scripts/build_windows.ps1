#Requires -Version 7.4
# Run from the repository root with the Python selected by actions/setup-python.
param(
    [Parameter(Mandatory)]
    [ValidatePattern('\A(?:dev-[0-9a-f]{7,40}|[0-9]+\.[0-9]+\.[0-9]+(?:-[a-z0-9-]+(?:\.[a-z0-9-]+)*)?(?:\+[a-z0-9-]+(?:\.[a-z0-9-]+)*)?)\z')]
    [string]$Version
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

python -c "import sys, sysconfig; sys.exit(0 if sys.version_info[:2] == (3, 12) and sysconfig.get_platform() == 'win-amd64' else 'Expected Python 3.12 for Windows x64')"

$work = Join-Path ([System.IO.Path]::GetTempPath()) "tacroman-$([guid]::NewGuid().ToString('N'))"
$stage = Join-Path $work 'TAcroMan'
$archive = Join-Path $work "TAcroMan-$Version-windows-x64.zip"
$extract = Join-Path $work 'Unpacked application'
$report = Join-Path $work 'smoke-result.json'
New-Item -ItemType Directory -Path $work | Out-Null
try {
    # Install into an empty environment so unrelated runner packages cannot be bundled.
    python -m venv (Join-Path $work 'venv')
    $python = Join-Path $work 'venv\Scripts\python.exe'
    & $python -m pip install --require-hashes -r requirements/windows-build.txt
    & $python -m pip install --no-deps --no-build-isolation -e .
    & $python -m pip check

    & $python -m PyInstaller --noconfirm --clean --onefile --noupx --windowed `
        --name TAcroMan --paths src --collect-data tacroman --hidden-import webview.platforms.winforms `
        --distpath $stage --specpath $work --workpath (Join-Path $work 'build') run.py

    Copy-Item -LiteralPath 'README.md', 'LICENSE' -Destination $stage
    # Unlike pip freeze, pip list --format=freeze omits editable checkout paths.
    @(
        "TAcroMan Windows x64 ($Version)"
        & $python --version
        & $python -m pip --disable-pip-version-check list --format freeze
    ) | Set-Content -LiteralPath (Join-Path $stage 'BUILD-INFO.txt') -Encoding utf8
    Compress-Archive -LiteralPath $stage -DestinationPath $archive

    # Exercise the actual archive from a clean working directory with spaces.
    Expand-Archive -LiteralPath $archive -DestinationPath $extract
    $app = Join-Path $extract 'TAcroMan'
    $process = Start-Process -FilePath (Join-Path $app 'TAcroMan.exe') `
        -WorkingDirectory $app -ArgumentList '--smoke-test' -PassThru `
        -Environment @{ TACROMAN_SMOKE_REPORT = $report }
    try {
        if (-not $process.WaitForExit(90000)) {
            $process.Kill($true)
            $null = $process.WaitForExit(5000)
            throw 'TAcroMan.exe --smoke-test timed out after 90 seconds.'
        }
        if (-not (Test-Path -LiteralPath $report -PathType Leaf)) {
            throw "TAcroMan.exe exited with code $($process.ExitCode) without a smoke report."
        }
        $json = Get-Content -LiteralPath $report -Raw
        Write-Host "Smoke report: $json"
        $result = $json | ConvertFrom-Json
        if ($process.ExitCode -ne 0 -or $result.ok -isnot [bool] -or -not $result.ok -or $result.renderer -ne 'edgechromium') {
            throw "The packaged Windows UI failed its smoke test (exit code $($process.ExitCode))."
        }
    } finally {
        $process.Dispose()
    }

    $output = New-Item -ItemType Directory -Path 'package' -Force
    Copy-Item -LiteralPath $archive -Destination $output.FullName -Force
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force
}
