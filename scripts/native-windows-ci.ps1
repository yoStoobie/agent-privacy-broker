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

function Get-AuditPath($program) {
  $device = [Text.StringBuilder]::new(512)
  if (![Apb.AuditDevice]::QueryDosDevice($program.Substring(0, 2), $device, $device.Capacity)) { throw 'Cannot resolve audit application' }
  return ($device.ToString() + $program.Substring(2)).ToLowerInvariant()
}

function Get-BlockedTraffic($program, $role) {
  $stage = 'query'
  try {
    $path = Get-AuditPath $program
    $raw = netsh.exe wfp show netevents file=- "appid=$path" timewindow=180 2>$null
    if ($LASTEXITCODE -ne 0) {
      Write-Host "WFP device path query failed for $role, checking the same image by drive path"
      $raw = netsh.exe wfp show netevents file=- "appid=$program" timewindow=180 2>$null
    }
    if ($LASTEXITCODE -ne 0) {
      $reason = switch -Regex ($raw -join ' ') {
        'denied|elevation' { 'access'; break }
        'invalid handle|handle is invalid' { 'handle'; break }
        'incorrect parameter|parameter is incorrect' { 'parameter'; break }
        'invalid.*appid|appid.*invalid' { 'image'; break }
        'invalid.*timewindow|timewindow.*invalid' { 'window'; break }
        'invalid|incorrect|parameter|syntax' { 'arguments'; break }
        'disabled|not enabled' { 'disabled'; break }
        'not found|cannot find|does not exist' { 'missing'; break }
        'no .*events' { 'empty'; break }
        default { 'unknown' }
      }
      $stage = "query exit $LASTEXITCODE $reason"
      throw 'Query failed'
    }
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

$subcategory = '{0CCE9226-69AE-11D9-BED3-505054503030}'
function Get-ConnectionAudit {
  $info = [IntPtr]::Zero
  $id = [guid]$subcategory
  if (![Apb.AuditDevice]::AuditQuerySystemPolicy([ref]$id, 1, [ref]$info)) { throw 'Cannot read connection audit state' }
  try {
    $state = [Runtime.InteropServices.Marshal]::PtrToStructure($info, [type][Apb.AuditDevice+Policy])
    if ($state.Subcategory -ne $id -or $state.Flags -gt 4) { throw 'Unexpected audit state' }
    return $state.Flags -band 3
  } finally { [Apb.AuditDevice]::AuditFree($info) }
}

function Set-ConnectionAudit($mode) {
  $success = if ($mode -band 1) { 'enable' } else { 'disable' }
  $failure = if ($mode -band 2) { 'enable' } else { 'disable' }
  auditpol.exe /set "/subcategory:$subcategory" "/success:$success" "/failure:$failure" | Out-Null
  if ($LASTEXITCODE -or (Get-ConnectionAudit) -ne $mode) { throw 'Cannot verify connection audit state' }
}

Add-Type -Namespace Apb -Name AuditDevice -MemberDefinition @'
[System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
public struct Policy { public System.Guid Subcategory; public uint Flags; public System.Guid Category; }
[System.Runtime.InteropServices.DllImport("advapi32.dll")]
[return: System.Runtime.InteropServices.MarshalAs(System.Runtime.InteropServices.UnmanagedType.U1)]
public static extern bool AuditQuerySystemPolicy(ref System.Guid id, uint count, out System.IntPtr result);
[System.Runtime.InteropServices.DllImport("advapi32.dll")]
public static extern void AuditFree(System.IntPtr info);
[System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern uint QueryDosDevice(string drive, System.Text.StringBuilder target, int capacity);
'@

function Read-ConnectionAudit($program, $role, $since) {
  $path = Get-AuditPath $program
  if ($path.Contains("'")) { throw 'Unexpected image path' }
  $query = "*[System[Provider[@Name='Microsoft-Windows-Security-Auditing'] and (EventID=5156 or EventID=5157 or EventID=5158) and TimeCreated[@SystemTime >= '$since']]] and *[EventData[Data[@Name='Application']='$path']]"
  $reader = [System.Diagnostics.Eventing.Reader.EventLogReader]::new([System.Diagnostics.Eventing.Reader.EventLogQuery]::new('Security', 'LogName', $query))
  $counts = @{}
  $external = 0
  try {
    while ($null -ne ($record = $reader.ReadEvent())) {
      try {
        $fields = @{}
        foreach ($item in ([xml]$record.ToXml()).Event.EventData.Data) { $fields[$item.Name] = $item.InnerText }
        if ($fields.Application -ne $path) { throw 'Unexpected application' }
        $protocol = switch ($fields.Protocol) { '6' { 'TCP' } '17' { 'UDP' } default { 'other' } }
        $action = if ($record.Id -eq 5158) { 'bind' } else {
          $address = [ipaddress]::Parse($fields.DestAddress)
          if ($address.IsIPv4MappedToIPv6) { $address = $address.MapToIPv4() }
          if ($fields.Direction -eq '%%14592') { 'inbound' }
          elseif ($fields.Direction -ne '%%14593') { throw 'Unexpected direction' }
          elseif ([ipaddress]::IsLoopback($address)) { 'loopback' }
          else {
            $external++
            if ($record.Id -eq 5157) { 'blocked-outbound' } else { 'permitted-outbound' }
          }
        }
        $counts["$protocol $action"]++
      } finally { $record.Dispose() }
    }
  } catch { throw 'Cannot classify preview audit events' }
  finally { $reader.Dispose() }
  Write-Host "WFP audit $role external=$external"
  foreach ($key in $counts.Keys) { Write-Host "WFP audit $role $key count=$($counts[$key])" }
  if ($role -eq 'WebView2' -and !$counts.Count) { throw 'No WebView2 audit events' }
  return $external
}

function Read-StartupResult($status, $since) {
  Start-Sleep -Seconds 2
  $external = Read-ConnectionAudit $preview 'preview' $since
  $external += Read-ConnectionAudit $webview 'WebView2' $since
  return $status -ne 0 -or $external -gt 0
}

$rules = @()
try {
  foreach ($program in $preview, $webview) {
    $rule = New-NetFirewallRule -DisplayName $group -Direction Outbound -Action Block -Profile Any -Program $program
    $rules += $rule
    $active = Get-NetFirewallRule -PolicyStore ActiveStore -Name $rule.Name
    if ($active.Enabled -ne 'True' -or $active.Action -ne 'Block') { throw 'Outbound block unavailable' }
  }
  $prior = Get-ConnectionAudit
  try {
    Set-ConnectionAudit 3
    Write-Host 'WFP connection auditing active'
    $env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER = $private
    $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP "$group-profile"
    $env:APB_CI_WEBVIEW = $webview
    Write-Output 'Windows offline probe has active outbound blocks for the preview and private WebView2 runtime'
    $since = [DateTime]::UtcNow.ToString('o')
    node scripts/verify.mjs smoke
    $proxyFailed = Read-StartupResult $LASTEXITCODE $since

    if ($env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS) { throw 'Unexpected inherited browser overrides' }
    $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP "$group-ordinary"
    Write-Output 'Windows ordinary startup under the same outbound blocks without smoke proxy overrides'
    $since = [DateTime]::UtcNow.ToString('o')
    node scripts/native-smoke.mjs --ordinary-startup
    $ordinaryFailed = Read-StartupResult $LASTEXITCODE $since
  } finally {
    Set-ConnectionAudit $prior
    Write-Host 'WFP connection auditing restored'
  }
  $blocked = Get-BlockedTraffic $preview 'preview'
  $blocked += Get-BlockedTraffic $webview 'WebView2'
  if ($proxyFailed -or $ordinaryFailed -or $blocked) { throw 'Windows smoke failed or connection activity observed' }
} finally {
  foreach ($rule in $rules) { Remove-NetFirewallRule -Name $rule.Name }
}
