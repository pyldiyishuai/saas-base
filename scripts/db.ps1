# Local PostgreSQL 16 portable helper (ASCII only: Windows PowerShell 5.1 reads UTF-8 without BOM as ANSI)
#   powershell -ExecutionPolicy Bypass -File scripts\db.ps1 init
#   powershell -ExecutionPolicy Bypass -File scripts\db.ps1 start|stop|status
#   powershell -ExecutionPolicy Bypass -File scripts\db.ps1 psql "select 1"
param(
    [Parameter(Position = 0)]
    [ValidateSet('init', 'start', 'stop', 'status', 'psql')]
    [string]$Action = 'status',
    [Parameter(Position = 1)]
    [string]$Sql = ''
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'env.ps1')

$Port = 55432
$PgHome = $env:PG_HOME
$Bin = Join-Path $PgHome 'bin'
$Data = if ($env:PGDATA_SAAS) { $env:PGDATA_SAAS } else { Join-Path $PgHome 'data-saas' }
# Keep the log OUTSIDE the data dir: on crash recovery PostgreSQL fsyncs every file in the data dir,
# and an open log file inside it causes "sharing violation" and a 30s+ stall.
$Log = Join-Path $PgHome 'saas-pg-server.log'

function Test-DbUp {
    & (Join-Path $Bin 'pg_isready.exe') -h localhost -p $Port -q *> $null
    return ($LASTEXITCODE -eq 0)
}
function Start-Db {
    if (Test-DbUp) { Write-Host "PostgreSQL is already running on localhost:$Port"; return }
    if (-not (Test-Path $Data)) { throw "Data dir not found: $Data . Run 'init' first." }
    # Start through WMI so the server process is NOT a child of this shell/job (otherwise the caller's
    # output pipe stays open / the server dies when the launching shell exits).
    $cmdLine = '"' + (Join-Path $Bin 'pg_ctl.exe') + '" -D "' + $Data + '" -l "' + $Log + '" -o "-p ' + $Port + '" start'
    $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmdLine }
    if ($r.ReturnValue -ne 0) { throw "Failed to launch pg_ctl (Win32_Process.Create returned $($r.ReturnValue))" }
    $deadline = (Get-Date).AddSeconds(25)
    while ((Get-Date) -lt $deadline) {
        if (Test-DbUp) { Write-Host "PostgreSQL started: localhost:$Port"; return }
        Start-Sleep -Milliseconds 300
    }
    throw "Failed to start PostgreSQL. See $Log"
}

switch ($Action) {
    'init' {
        if (-not (Test-Path $Data)) {
            & (Join-Path $Bin 'initdb.exe') -D $Data -U postgres -A trust -E UTF8 --locale=C | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'initdb failed' }
            Write-Host "initdb done: $Data"
        }
        Start-Db
        $bootstrap = Join-Path (Split-Path $PSScriptRoot -Parent) 'db\00-bootstrap.sql'
        & (Join-Path $Bin 'psql.exe') -h localhost -p $Port -U postgres -v ON_ERROR_STOP=1 -q -f $bootstrap
        if ($LASTEXITCODE -ne 0) { throw 'bootstrap SQL failed' }
        Write-Host 'Roles and databases ready: saas_owner / saas_app / saas_base / saas_base_test'
    }
    'start' { Start-Db }
    'stop' {
        if (-not (Test-Path $Data)) { Write-Host 'Not initialized yet'; break }
        if (-not (Test-DbUp)) { Write-Host 'PostgreSQL is not running'; break }
        $ctlOut = Join-Path $env:TEMP 'saas-pgctl-stop.log'
        $cmdLine = '"' + (Join-Path $Bin 'pg_ctl.exe') + '" -D "' + $Data + '" -m fast -w stop > "' + $ctlOut + '" 2>&1'
        & cmd.exe /c $cmdLine
        Write-Host 'PostgreSQL stopped'
    }
    'status' {
        if (Test-DbUp) { Write-Host "PostgreSQL is running: localhost:$Port" } else { Write-Host "PostgreSQL is NOT running (port $Port)" }
    }
    'psql' {
        if (-not $Sql) { throw 'Usage: db.ps1 psql "SQL"' }
        $prev = $ErrorActionPreference
        $ErrorActionPreference = 'Continue'
        & (Join-Path $Bin 'psql.exe') -h localhost -p $Port -U postgres -v ON_ERROR_STOP=1 -c $Sql
        $code = $LASTEXITCODE
        $ErrorActionPreference = $prev
        exit $code
    }
}
