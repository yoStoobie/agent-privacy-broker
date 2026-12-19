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

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class PreviewFirewall {
    const string Dll = "fwpuclnt.dll";
    const uint UInt32Type = 3, BlobType = 12, ClassifyDrop = 3;
    static readonly Guid AppId = new Guid("d78e1e87-8644-4ea5-9437-d809ecefc971");
    static readonly Guid EventType = new Guid("206e9996-490e-40cf-b831-b38641eb6fcb");

    [StructLayout(LayoutKind.Sequential)]
    struct Value { public uint Type; public IntPtr Data; }
    [StructLayout(LayoutKind.Sequential)]
    struct Condition { public Guid Key; public uint Match; public Value Value; }
    [StructLayout(LayoutKind.Sequential)]
    struct Query { public long Start, End; public uint Count; public IntPtr Conditions; }

    [DllImport(Dll)] static extern uint FwpmEngineOpen0(IntPtr server, uint auth, IntPtr identity, IntPtr session, out IntPtr engine);
    [DllImport(Dll)] static extern uint FwpmEngineGetOption0(IntPtr engine, uint option, out IntPtr value);
    [DllImport(Dll)] static extern uint FwpmEngineClose0(IntPtr engine);
    [DllImport(Dll, CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern uint FwpmGetAppIdFromFileName0(string path, out IntPtr app);
    [DllImport(Dll)] static extern uint FwpmNetEventCreateEnumHandle0(IntPtr engine, ref Query query, out IntPtr handle);
    [DllImport(Dll)] static extern uint FwpmNetEventEnum0(IntPtr engine, IntPtr handle, uint limit, out IntPtr events, out uint count);
    [DllImport(Dll)] static extern uint FwpmNetEventDestroyEnumHandle0(IntPtr engine, IntPtr handle);
    [DllImport(Dll)] static extern void FwpmFreeMemory0(ref IntPtr ptr);

    static void Check(uint code, string step) {
        if (code != 0) throw new InvalidOperationException($"WFP {step} failed ({code})");
    }

    public static bool HasDrop(string image, long start) {
        IntPtr engine = IntPtr.Zero, handle = IntPtr.Zero, app = IntPtr.Zero, events = IntPtr.Zero, option = IntPtr.Zero;
        GCHandle pinned = default;
        try {
            Check(FwpmEngineOpen0(IntPtr.Zero, 10, IntPtr.Zero, IntPtr.Zero, out engine), "open");
            Check(FwpmEngineGetOption0(engine, 0, out option), "collection check");
            var setting = Marshal.PtrToStructure<Value>(option);
            if (setting.Type != UInt32Type || unchecked((uint)setting.Data.ToInt64()) != 1)
                throw new InvalidOperationException("WFP event collection unavailable");
            Check(FwpmGetAppIdFromFileName0(image, out app), "application lookup");
            var conditions = new[] {
                new Condition { Key = AppId, Value = new Value { Type = BlobType, Data = app } },
                new Condition { Key = EventType, Value = new Value { Type = UInt32Type, Data = (IntPtr)ClassifyDrop } }
            };
            pinned = GCHandle.Alloc(conditions, GCHandleType.Pinned);
            var query = new Query { Start = start, End = DateTime.UtcNow.ToFileTimeUtc(),
                                    Count = (uint)conditions.Length, Conditions = pinned.AddrOfPinnedObject() };
            Check(FwpmNetEventCreateEnumHandle0(engine, ref query, out handle), "filter");
            Check(FwpmNetEventEnum0(engine, handle, 1, out events, out uint count), "drop lookup");
            return count != 0;
        } finally {
            if (events != IntPtr.Zero) FwpmFreeMemory0(ref events);
            if (handle != IntPtr.Zero) FwpmNetEventDestroyEnumHandle0(engine, handle);
            if (pinned.IsAllocated) pinned.Free();
            if (app != IntPtr.Zero) FwpmFreeMemory0(ref app);
            if (option != IntPtr.Zero) FwpmFreeMemory0(ref option);
            if (engine != IntPtr.Zero) FwpmEngineClose0(engine);
        }
    }
}
'@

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
  $start = [DateTime]::UtcNow.ToFileTimeUtc()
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
  if ([PreviewFirewall]::HasDrop($preview, $start)) { throw 'WFP drop recorded for preview' }
  if ([PreviewFirewall]::HasDrop($webview, $start)) { throw 'WFP drop recorded for WebView2' }
  Write-Host 'WFP no recorded drops for preview or private WebView2'
  if ($proxyFailed -or $ordinaryFailed) { throw 'Windows smoke failed or connection activity observed' }
} finally {
  foreach ($rule in $rules) { Remove-NetFirewallRule -Name $rule.Name }
}
