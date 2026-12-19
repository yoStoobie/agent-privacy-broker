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

    [StructLayout(LayoutKind.Explicit, Size=160)]
    struct NetEvent1X64 {
        [FieldOffset(8)] public uint Flags;
        [FieldOffset(16)] public byte Protocol;
        [FieldOffset(144)] public uint Type;
        [FieldOffset(152)] public IntPtr Drop;
    }
    [StructLayout(LayoutKind.Explicit, Size=32)]
    struct ClassifyDrop1 {
        [FieldOffset(8)] public ushort Layer;
        [FieldOffset(24)] public uint Direction;
        [FieldOffset(28)] public int Loopback;
    }

    static string Describe(uint flags, byte protocol, ClassifyDrop1 drop) {
        string transport = (flags & 1) == 0 ? "unknown" : protocol switch {
            6 => "tcp", 17 => "udp", 1 => "icmp", 58 => "icmpv6", _ => "other"
        };
        string direction = drop.Direction switch {
            0x3900 => "inbound", 0x3901 => "outbound", 0x3902 => "forward", _ => "unknown"
        };
        string category = drop.Loopback != 0 ? "loopback" :
            (flags & 0x104) == 0x104 ? "non-loopback" : "unknown";
        return $"protocol={transport} direction={direction} layer={drop.Layer} address={category}";
    }

    [DllImport(Dll)] static extern uint FwpmEngineOpen0(IntPtr server, uint auth, IntPtr identity, IntPtr session, out IntPtr engine);
    [DllImport(Dll)] static extern uint FwpmEngineGetOption0(IntPtr engine, uint option, out IntPtr value);
    [DllImport(Dll)] static extern uint FwpmEngineClose0(IntPtr engine);
    [DllImport(Dll, CharSet=CharSet.Unicode, ExactSpelling=true)]
    static extern uint FwpmGetAppIdFromFileName0(string path, out IntPtr app);
    [DllImport(Dll)] static extern uint FwpmNetEventCreateEnumHandle0(IntPtr engine, ref Query query, out IntPtr handle);
    [DllImport(Dll)] static extern uint FwpmNetEventEnum0(IntPtr engine, IntPtr handle, uint limit, out IntPtr events, out uint count);
    [DllImport(Dll)] static extern uint FwpmNetEventEnum1(IntPtr engine, IntPtr handle, uint limit, out IntPtr events, out uint count);
    [DllImport(Dll)] static extern uint FwpmNetEventDestroyEnumHandle0(IntPtr engine, IntPtr handle);
    [DllImport(Dll)] static extern void FwpmFreeMemory0(ref IntPtr ptr);

    static void Check(uint code, string step) {
        if (code != 0) throw new InvalidOperationException($"WFP {step} failed ({code})");
    }

    public static bool HasDrop(string image, long start, long end, string interval) {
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
            var query = new Query { Start = start, End = end,
                                    Count = (uint)conditions.Length, Conditions = pinned.AddrOfPinnedObject() };
            Check(FwpmNetEventCreateEnumHandle0(engine, ref query, out handle), "filter");
            uint count;
            if (String.IsNullOrEmpty(interval)) {
                Check(FwpmNetEventEnum0(engine, handle, 1, out events, out count), "drop lookup");
                return count != 0;
            }
            if (RuntimeInformation.ProcessArchitecture != Architecture.X64)
                throw new InvalidOperationException("Expected Windows x64 WFP layout");
            Check(FwpmNetEventEnum1(engine, handle, 16, out events, out count), "drop diagnostics");
            Console.WriteLine($"WFP {interval} drops={count}{(count == 16 ? "+" : "")}");
            for (int i = 0; i < count; i++) {
                var item = Marshal.PtrToStructure<NetEvent1X64>(Marshal.ReadIntPtr(events, i * IntPtr.Size));
                if (item.Type != ClassifyDrop || item.Drop == IntPtr.Zero)
                    throw new InvalidOperationException("Unexpected WFP drop record");
                var drop = Marshal.PtrToStructure<ClassifyDrop1>(item.Drop);
                Console.WriteLine($"WFP {interval} {Describe(item.Flags, item.Protocol, drop)}");
            }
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

$rules = @()
try {
  foreach ($program in $preview, $webview) {
    $rule = New-NetFirewallRule -DisplayName $group -Direction Outbound -Action Block -Profile Any -Program $program
    $rules += $rule
    $active = Get-NetFirewallRule -PolicyStore ActiveStore -Name $rule.Name
    if ($active.Enabled -ne 'True' -or $active.Action -ne 'Block') { throw 'Outbound block unavailable' }
  }
  $start = [DateTime]::UtcNow.ToFileTimeUtc()
  $env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER = $private
  $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP "$group-profile"
  $env:APB_CI_WEBVIEW = $webview
  Write-Output 'Windows offline probe has active outbound blocks for the preview and private WebView2 runtime'
  node scripts/verify.mjs smoke
  $proxyFailed = $LASTEXITCODE -ne 0
  $proxyEnd = [DateTime]::UtcNow.ToFileTimeUtc()
  $proxyPreview = [PreviewFirewall]::HasDrop($preview, $start, $proxyEnd, 'proxy preview')
  $proxyWebView = [PreviewFirewall]::HasDrop($webview, $start, $proxyEnd, 'proxy WebView2')

  if ($env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS) { throw 'Unexpected inherited browser overrides' }
  $env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP "$group-ordinary"
  Write-Output 'Windows ordinary startup under the same outbound blocks without smoke proxy overrides'
  $ordinaryStart = [DateTime]::UtcNow.ToFileTimeUtc()
  node scripts/native-smoke.mjs --ordinary-startup
  $ordinaryFailed = $LASTEXITCODE -ne 0
  $ordinaryEnd = [DateTime]::UtcNow.ToFileTimeUtc()
  $ordinaryPreview = [PreviewFirewall]::HasDrop($preview, $ordinaryStart, $ordinaryEnd, 'ordinary preview')
  $ordinaryWebView = [PreviewFirewall]::HasDrop($webview, $ordinaryStart, $ordinaryEnd, 'ordinary WebView2')

  $previewDrop = [PreviewFirewall]::HasDrop($preview, $start, [DateTime]::UtcNow.ToFileTimeUtc(), '')
  $webViewDrop = [PreviewFirewall]::HasDrop($webview, $start, [DateTime]::UtcNow.ToFileTimeUtc(), '')
  if ($previewDrop -or $proxyPreview -or $ordinaryPreview) { throw 'WFP drop recorded for preview' }
  if ($webViewDrop -or $proxyWebView -or $ordinaryWebView) { throw 'WFP drop recorded for WebView2' }
  Write-Host 'WFP no recorded drops for preview or private WebView2'
  if ($proxyFailed -or $ordinaryFailed) { throw 'Windows smoke failed or connection activity observed' }
} finally {
  foreach ($rule in $rules) { Remove-NetFirewallRule -Name $rule.Name }
}
