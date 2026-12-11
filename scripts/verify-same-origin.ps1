param([int]$Port = 4012, [switch]$Background)
$ErrorActionPreference = 'Stop'
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
try { $listener.Start() } catch { throw "Port $Port is already in use; refusing to stop an existing service." } finally { $listener.Stop() }
$env:NODE_ENV = 'test'
$env:SERVE_CLIENT = 'true'
$env:PORT = [string]$Port
$env:MONGODB_URI = 'mongodb://127.0.0.1:27017/resumelens_same_origin_synthetic'
$env:JWT_SECRET = 'synthetic-same-origin-test-secret-not-for-deployment'
$env:CORS_ORIGIN = "http://127.0.0.1:$Port"
$env:AI_PROVIDER = 'mock'
$env:AI_DAILY_REQUEST_CAP = '1000'
$env:AI_USER_DAILY_REQUEST_CAP = '100'
$env:LOG_LEVEL = 'silent'
$env:PLAYWRIGHT_BASE_URL = "http://127.0.0.1:$Port"
$env:QUEUE_REDIS_URL = 'redis://127.0.0.1:6390'
$env:CACHE_REDIS_URL = 'redis://127.0.0.1:6391'
$env:QUEUE_NAME = 'resumelens-same-origin-' + [guid]::NewGuid().ToString('N')
$server = $null
$worker = $null
try {
  $server = Start-Process -FilePath 'node.exe' -ArgumentList @('server/src/server.js') -WindowStyle Hidden -PassThru
  $ready = $false
  for ($i = 0; $i -lt 45; $i++) {
    try { if ((Invoke-WebRequest "http://127.0.0.1:$Port/api/v1/readiness" -TimeoutSec 1 -UseBasicParsing).StatusCode -eq 200) { $ready = $true; break } } catch {}
    Start-Sleep -Seconds 1
  }
  if (!$ready) { throw 'Same-origin API did not become ready; check local MongoDB on port 27017.' }
  if ($Background) {
    $worker = Start-Process -FilePath 'node.exe' -ArgumentList @('server/src/worker.js') -WindowStyle Hidden -PassThru
    npx playwright test background.spec.js --config client/playwright.config.js
  } else {
    npx playwright test journey.spec.js --config client/playwright.config.js
  }
  if ($LASTEXITCODE -ne 0) { throw 'Same-origin browser test failed.' }
} finally {
  if ($worker -and !$worker.HasExited) { Stop-Process -InputObject $worker -ErrorAction SilentlyContinue }
  if ($server -and !$server.HasExited) { Stop-Process -InputObject $server -ErrorAction SilentlyContinue }
}
