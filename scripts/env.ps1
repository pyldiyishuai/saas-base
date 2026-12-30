# Load local portable toolchain (dot-source: . .\scripts\env.ps1)
# ASCII only: Windows PowerShell 5.1 reads UTF-8 without BOM as ANSI.
$jdk = Get-ChildItem "$env:LOCALAPPDATA\Programs\Eclipse Adoptium" -Directory -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -like 'jdk-21*' } | Select-Object -First 1
if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
if (-not $env:MAVEN_HOME) { $env:MAVEN_HOME = "$env:LOCALAPPDATA\Programs\apache-maven-3.9.16" }
if (-not $env:NODE_HOME)  { $env:NODE_HOME  = "$env:LOCALAPPDATA\Programs\node-v22.24.0-win-x64" }
if (-not $env:PG_HOME)    { $env:PG_HOME    = "$env:LOCALAPPDATA\Programs\pgsql" }

$parts = @(
    $(if ($env:JAVA_HOME) { "$env:JAVA_HOME\bin" }),
    "$env:MAVEN_HOME\bin",
    $env:NODE_HOME,
    "$env:PG_HOME\bin"
)
$env:Path = ($parts -join ';') + ';' + $env:Path

try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
