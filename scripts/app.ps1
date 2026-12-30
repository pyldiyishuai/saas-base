# saas-base local helper (ASCII only: Windows PowerShell 5.1 reads UTF-8 without BOM as ANSI)
#   powershell -ExecutionPolicy Bypass -File scripts\app.ps1 build     (frontend build + backend jar)
#   powershell -ExecutionPolicy Bypass -File scripts\app.ps1 start|stop|restart|status
param(
    [Parameter(Position = 0)]
    [ValidateSet('build', 'start', 'stop', 'restart', 'status')]
    [string]$Action = 'status'
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'env.ps1')

$Root = Split-Path $PSScriptRoot -Parent
$Backend = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'
$Jar = Get-ChildItem (Join-Path $Backend 'target') -Filter 'saas-base-backend-*.jar' -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -notlike '*.original' } |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1 |
    ForEach-Object { $_.FullName }
$Log = Join-Path $Backend 'target\app.log'
$Port = 8080

function Test-AppUp {
    try {
        $r = Invoke-WebRequest -Uri "http://localhost:$Port/api/health" -UseBasicParsing -TimeoutSec 2
        return ($r.StatusCode -eq 200)
    } catch {
        return $false
    }
}

function Stop-App {
    $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) { Write-Host "Port $Port is not in use"; return }
    $procIds = $conns | Select-Object -ExpandProperty OwningProcess -Unique
    foreach ($procId in $procIds) {
        try {
            Stop-Process -Id $procId -Force -ErrorAction Stop
            Write-Host "Stopped process $procId"
        } catch {
            Write-Host "Could not stop process ${procId}: $($_.Exception.Message)"
        }
    }
    Start-Sleep -Milliseconds 600
}

function Start-App {
    if (Test-AppUp) { Write-Host "Backend is already running on localhost:$Port"; return }
    if (-not $Jar -or -not (Test-Path $Jar)) { throw "Jar not found under backend\target . Run 'app.ps1 build' first." }
    $java = Join-Path $env:JAVA_HOME 'bin\java.exe'
    # Launch through WMI so the backend is NOT a child of this shell/job: it keeps running after the
    # launching shell exits (same trick as scripts\db.ps1 uses for pg_ctl).
    $cmdLine = 'cmd.exe /c ""' + $java + '" -jar "' + $Jar + '" > "' + $Log + '" 2>&1"'
    $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmdLine; CurrentDirectory = $Backend }
    if ($r.ReturnValue -ne 0) { throw "Failed to launch backend (Win32_Process.Create returned $($r.ReturnValue))" }
    $deadline = (Get-Date).AddSeconds(75)
    while ((Get-Date) -lt $deadline) {
        if (Test-AppUp) { Write-Host "Backend started: http://localhost:$Port"; return }
        Start-Sleep -Milliseconds 500
    }
    throw "Backend did not become healthy in 75s. See $Log"
}

switch ($Action) {
    'build' {
        Push-Location $Frontend
        try {
            & npm run build
            if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
        } finally {
            Pop-Location
        }
        & mvn -f (Join-Path $Backend 'pom.xml') -DskipTests package
        if ($LASTEXITCODE -ne 0) { throw 'Backend package failed' }
        Write-Host 'Build finished. Start with: scripts\app.ps1 start'
    }
    'start' { Start-App }
    'stop' { Stop-App }
    'restart' { Stop-App; Start-App }
    'status' {
        if (Test-AppUp) { Write-Host "Backend is running: http://localhost:$Port" } else { Write-Host "Backend is NOT running (port $Port)" }
    }
}
