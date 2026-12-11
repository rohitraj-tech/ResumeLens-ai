param([string[]]$Scenarios = @('smoke', 'normal', 'burst', 'target', 'spike', 'soak'), [ValidateRange(1, 8)][int]$ParserConcurrency = 4, [ValidatePattern('^([a-zA-Z0-9_-]{1,64})?$')][string]$ResultLabel = '')
$ErrorActionPreference = 'Stop'
$workspace = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$fixturePath = Join-Path $workspace 'tests\load\.fixtures.json'
$pdfPath = Join-Path $workspace 'tests\load\.synthetic.pdf'
$resultsPath = Join-Path $workspace 'tests\load\results'
if (!$ResultLabel) { $ResultLabel = 'run-' + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8) }
$resultsPath = Join-Path $resultsPath $ResultLabel
if (Test-Path -LiteralPath $resultsPath) { throw 'Result label already exists; refusing to overwrite prior measurements.' }
$k6Path = Join-Path $workspace 'tests\load\.tools\k6-v1.8.3-windows-amd64\k6.exe'
$allowed = @('smoke', 'normal', 'burst', 'target', 'spike', 'soak')
foreach ($scenario in $Scenarios) { if ($scenario -notin $allowed) { throw 'Unknown load-test scenario.' } }
if ((Test-Path -LiteralPath $fixturePath) -or (Test-Path -LiteralPath $pdfPath)) { throw 'Existing load fixtures must be handled before starting a new isolated run.' }
if (!(Test-Path -LiteralPath $k6Path)) { throw 'Verified local k6 executable not found.' }
$probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 27029)
try { $probe.Start() } catch { throw 'Port 27029 is in use; refusing to touch an existing database.' } finally { $probe.Stop() }
$dbPath = Join-Path $env:TEMP ('resumelens-load-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $dbPath | Out-Null
New-Item -ItemType Directory -Path $resultsPath -Force | Out-Null
$env:NODE_ENV = 'test'
$env:AI_PROVIDER = 'mock'
$env:MONGODB_URI = 'mongodb://127.0.0.1:27029/resumelens_load_audit'
$env:JWT_SECRET = 'synthetic-load-only-secret-at-least-32-characters'
$env:CORS_ORIGIN = 'http://127.0.0.1:5173'
$env:PORT = '4011'
$env:LOG_LEVEL = 'silent'
$env:AI_DAILY_REQUEST_CAP = '10000'
$env:AI_USER_DAILY_REQUEST_CAP = '10000'
$env:RATE_LIMIT_MAX = '100000'
$env:PARSER_CONCURRENCY = [string]$ParserConcurrency
$env:QUEUE_REDIS_URL = 'redis://127.0.0.1:6390'
$env:QUEUE_NAME = 'resumelens-load-' + [guid]::NewGuid().ToString('N')
$env:CACHE_REDIS_URL = 'redis://127.0.0.1:6391'
$env:ALLOW_LOAD_TEST = '1'
$env:BASE_URL = 'http://127.0.0.1:4011'
$env:LOAD_USERS = '150'
$mongo = $null; $api = $null; $worker = $null; $load = $null
try {
  $mongo = Start-Process -FilePath 'C:\Program Files\MongoDB\Server\7.0\bin\mongod.exe' -ArgumentList @('--dbpath', $dbPath, '--port', '27029', '--bind_ip', '127.0.0.1', '--quiet') -WindowStyle Hidden -PassThru
  Start-Sleep -Seconds 5
  node scripts/prepare-load-fixtures.js
  if ($LASTEXITCODE -ne 0) { throw 'Fixture preparation failed.' }
  $api = Start-Process -FilePath 'node.exe' -ArgumentList @('server/src/server.js') -WindowStyle Hidden -PassThru
  $worker = Start-Process -FilePath 'node.exe' -ArgumentList @('server/src/worker.js') -WindowStyle Hidden -PassThru
  $ready = $false
  for ($i = 0; $i -lt 45; $i++) {
    try { if ((Invoke-WebRequest 'http://127.0.0.1:4011/api/v1/readiness' -TimeoutSec 1 -UseBasicParsing).StatusCode -eq 200) { $ready = $true; break } } catch {}
    Start-Sleep -Seconds 1
  }
  if (!$ready -or $worker.HasExited) { throw 'Local API or worker did not become ready.' }
  foreach ($scenario in $Scenarios) {
    Write-Output "Starting $scenario load scenario."
    $env:LOAD_SCENARIO_START = [DateTime]::UtcNow.ToString('o')
    $summary = Join-Path $resultsPath "$scenario.json"
    $output = Join-Path $resultsPath "$scenario.out.log"
    $errors = Join-Path $resultsPath "$scenario.err.log"
    $env:LOAD_ACCEPTED_LOG = $errors
    $samples = Join-Path $resultsPath "$scenario.resources.csv"
    $manifest = Join-Path $resultsPath "$scenario.manifest.txt"
    @("node=$(node --version)", "k6=$(& $k6Path version)", "ai_provider=mock", "rate_limit_max=$env:RATE_LIMIT_MAX", "parser_concurrency=$env:PARSER_CONCURRENCY", "queue_name=$env:QUEUE_NAME") | Set-Content -LiteralPath $manifest
    Get-ChildItem -LiteralPath (Join-Path $workspace 'server\src'), (Join-Path $workspace 'client\src') -File -Recurse | Sort-Object FullName | ForEach-Object { $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash; "$hash $($_.FullName.Substring($workspace.Length).TrimStart('\'))" } | Add-Content -LiteralPath $manifest
    Get-ChildItem -LiteralPath (Join-Path $workspace 'tests\load') -Filter '*.js' -File | Sort-Object FullName | ForEach-Object { $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash; "$hash $($_.FullName.Substring($workspace.Length).TrimStart('\'))" } | Add-Content -LiteralPath $manifest
    'timestamp,available_memory_mb,api_working_set_mb,worker_working_set_mb,mongo_working_set_mb,k6_working_set_mb,api_cpu_seconds,worker_cpu_seconds,mongo_cpu_seconds,k6_cpu_seconds' | Set-Content -LiteralPath $samples
    $load = Start-Process -FilePath $k6Path -ArgumentList @('run', '--quiet', '--summary-export', $summary, (Join-Path $workspace "tests\load\$scenario.js")) -RedirectStandardOutput $output -RedirectStandardError $errors -WindowStyle Hidden -PassThru
    $null = $load.Handle
    do {
      Start-Sleep -Seconds 5
      $load.Refresh()
      $api.Refresh(); $worker.Refresh(); $mongo.Refresh()
      if (($api.HasExited -or $worker.HasExited -or $mongo.HasExited) -and !$load.HasExited) { Stop-Process -Id $load.Id; throw "Stopped $scenario because a test service exited." }
      $available = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024)
      $values = @($api, $worker, $mongo, $load) | ForEach-Object { $process = Get-Process -Id $_.Id -ErrorAction SilentlyContinue; if ($process) { [math]::Round($process.WorkingSet64 / 1MB) } else { 0 } }
      $cpu = @($api, $worker, $mongo, $load) | ForEach-Object { $process = Get-Process -Id $_.Id -ErrorAction SilentlyContinue; if ($process) { [math]::Round($process.CPU, 2) } else { 0 } }
      "$(Get-Date -Format o),$available,$($values -join ','),$($cpu -join ',')" | Add-Content -LiteralPath $samples
      if ($available -lt 350 -and !$load.HasExited) { Stop-Process -Id $load.Id; throw "Stopped $scenario because available memory fell below 350 MB." }
    } while (!$load.HasExited)
    $load.WaitForExit()
    Write-Output "$scenario finished with exit code $($load.ExitCode)."
    if (!(Test-Path -LiteralPath $summary)) { Get-Content -LiteralPath $errors; throw 'k6 produced no summary.' }
    node scripts/collect-load-outcomes.js | Set-Content -LiteralPath (Join-Path $resultsPath "$scenario.outcomes.json")
    if ($LASTEXITCODE -ne 0) { throw 'Could not collect load outcomes.' }
  }
  Write-Output "Synthetic MongoDB directory: $dbPath"
  Write-Output "Load test results: $resultsPath"
} finally {
  foreach ($process in @($load, $worker, $api, $mongo)) { if ($process -and !$process.HasExited) { Stop-Process -InputObject $process -ErrorAction SilentlyContinue } }
  # These exact, previously absent files were created by this script inside the workspace.
  if (Test-Path -LiteralPath $fixturePath) { Remove-Item -LiteralPath $fixturePath }
  if (Test-Path -LiteralPath $pdfPath) { Remove-Item -LiteralPath $pdfPath }
}
