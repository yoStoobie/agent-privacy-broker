$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'Requires a disposable GitHub-hosted Windows runner'
}

$preview = (Resolve-Path -LiteralPath 'target/debug/apb-desktop.exe').Path
$root = Join-Path ${env:ProgramFiles(x86)} 'Microsoft/EdgeWebView/Application'
$runtime = Get-ChildItem -LiteralPath $root -Directory |
  Where-Object { $_.Name -match '^\d+\.\d+\.\d+\.\d+$' -and (Test-Path -LiteralPath (Join-Path $_.FullName 'msedgewebview2.exe')) } |
  Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (!$runtime) { throw 'Installed WebView2 runtime not found' }
$group = 'APB-smoke-' + [guid]::NewGuid()
$private = Join-Path $env:RUNNER_TEMP $group
Copy-Item -LiteralPath $runtime.FullName -Destination $private -Recurse
$webview = Join-Path $private 'msedgewebview2.exe'
if ((Get-FileHash -LiteralPath $webview).Hash -ne (Get-FileHash -LiteralPath (Join-Path $runtime.FullName 'msedgewebview2.exe')).Hash) {
  throw 'WebView2 runtime copy differs'
}
$profiles = @(Get-NetConnectionProfile | ForEach-Object {
  if ($_.NetworkCategory -eq 'DomainAuthenticated') { 'Domain' } else { [string]$_.NetworkCategory }
} | Sort-Object -Unique)
if (!$profiles.Count -or (Get-NetFirewallProfile -PolicyStore ActiveStore -Name $profiles | Where-Object Enabled -ne 'True')) {
  throw 'Active firewall required for the offline smoke test'
}

function Get-BlockedTraffic($program, $role) {
  $stage = 'query'
  try {
    $raw = netsh.exe wfp show netevents file=- "appid=$program" timewindow=180 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'Query failed' }
    $text = ($raw -join "`n").Replace([string][char]0, '').Trim().TrimStart([char]0xfeff)
    $stage = 'no event document'
    $first = $text.IndexOf('<')
    $last = $text.LastIndexOf('>')
    if ($first -lt 0 -or $last -le $first) { throw 'No XML' }
    $stage = 'event document parsing'
    $xml = [xml]$text.Substring($first, $last - $first + 1)
    $stage = 'event container'
    if (!$xml.SelectSingleNode('//netEvents')) { throw 'Unexpected event format' }
    $stage = 'event classification'
    $counts = @{ TCP = 0; UDP = 0; Other = 0 }
    foreach ($event in $xml.SelectNodes("//*[type='FWPM_NET_EVENT_TYPE_CLASSIFY_DROP']")) {
      if ($event.classifyDrop.msFwpDirection -eq 'MS_FWP_DIRECTION_IN' -or $event.classifyDrop.isLoopback -eq 'true') { continue }
      if ($event.classifyDrop.msFwpDirection -ne 'MS_FWP_DIRECTION_OUT' -or $event.classifyDrop.isLoopback -ne 'false') {
        throw 'Unknown direction'
      }
      switch ($event.header.ipProtocol) {
        '6' { $counts.TCP++ }
        '17' { $counts.UDP++ }
        default { $counts.Other++ }
      }
    }
  } catch {
    throw "Cannot verify filtered Windows firewall events for $role at $stage"
  }
  Write-Host "WFP outbound drops for $role TCP=$($counts.TCP) UDP=$($counts.UDP) other=$($counts.Other)"
  return $counts.TCP + $counts.UDP + $counts.Other
}

function Assert-OfflineStartup($status) {
  $blocked = Get-BlockedTraffic $preview 'preview'
  $blocked += Get-BlockedTraffic $webview 'WebView2'
  if ($status) { throw 'Windows smoke failed' }
  if ($blocked) { throw 'Windows firewall blocked outbound traffic during smoke' }
}

$rules = @()
try {
  foreach ($program in $preview, $webview) {
    $rule = New-NetFirewallRule -DisplayName $group -Direction Outbound -Action Block -Profile Any -Program $program
    $rules += $rule
    $active = Get-NetFirewallRule -PolicyStore ActiveStore -Name $rule.Name
    if ($active.Enabled -ne 'True' -or $active.Action -ne 'Block') { throw 'Outbound block unavailable' }
  }
  $env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER = $private
  $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP "$group-profile"
  $env:APB_CI_WEBVIEW = $webview
  Write-Output 'Windows offline probe has active outbound blocks for the preview and private WebView2 runtime'
  node scripts/verify.mjs smoke
  Assert-OfflineStartup $LASTEXITCODE

  if ($env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS) { throw 'Unexpected inherited browser overrides' }
  $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP "$group-ordinary"
  Write-Output 'Windows ordinary startup under the same outbound blocks without smoke proxy overrides'
  node scripts/native-smoke.mjs --ordinary-startup
  Assert-OfflineStartup $LASTEXITCODE
} finally {
  foreach ($rule in $rules) { Remove-NetFirewallRule -Name $rule.Name }
}
