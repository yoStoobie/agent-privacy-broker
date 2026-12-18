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
  if ($LASTEXITCODE) { throw 'Windows smoke failed' }
} finally {
  foreach ($rule in $rules) { Remove-NetFirewallRule -Name $rule.Name }
}
