$ErrorActionPreference = 'Stop'
$binary = Join-Path (Get-Location) 'target/release/apb-vault'
rustc -Vv
if ($LASTEXITCODE -ne 0) { throw 'Rust version unavailable' }
'Optimized synthetic probe, 64 MiB workspace limit, 120 s timeout'
if ($IsMacOS) {
    sw_vers
    uname -m
    sysctl machdep.cpu.brand_string hw.memsize
    clang --version
} elseif ($IsLinux) {
    Get-Content /etc/os-release | Select-String '^PRETTY_NAME='
    uname -m
    Get-Content /proc/cpuinfo | Select-String '^model name' | Select-Object -First 1
    Get-Content /proc/meminfo | Select-String '^MemTotal:'
    cc --version
} else {
    (Get-CimInstance Win32_OperatingSystem).Version
    (Get-CimInstance Win32_Processor | Select-Object -First 1).Name
    "ram_bytes=$((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory)"
}
if ($IsMacOS -or $IsLinux) {
    python3 -c @'
import os, signal, sys
pid = os.fork()
if pid == 0:
    signal.alarm(120)
    os.execl(sys.argv[1], 'apb-vault')
_, status, usage = os.wait4(pid, 0)
if status:
    sys.exit(1)
peak = usage.ru_maxrss
print('peak_bytes=' + str(peak if sys.platform == 'darwin' else peak * 1024))
'@ $binary
    if ($LASTEXITCODE -ne 0) { throw 'Vault probe failed' }
    exit 0
}
$probe = [System.Diagnostics.Process]::new()
$probe.StartInfo.FileName = "$binary.exe"
$probe.StartInfo.UseShellExecute = $false
$probe.StartInfo.CreateNoWindow = $true
$probe.StartInfo.RedirectStandardOutput = $true
$probe.StartInfo.RedirectStandardError = $true
$peak = 0
try {
    if (!$probe.Start()) { throw 'Vault probe did not start' }
    $limit = [DateTime]::UtcNow.AddSeconds(120)
    while (!$probe.WaitForExit(20)) {
        if ([DateTime]::UtcNow -gt $limit) {
            $probe.Kill()
            throw 'Vault probe exceeded its time budget'
        }
        $probe.Refresh()
        if (!$probe.HasExited) { $peak = [Math]::Max([long]$peak, $probe.PeakWorkingSet64) }
    }
    if ($probe.ExitCode -ne 0 -or $peak -le 0) { throw 'Vault probe failed' }
    $probe.StandardOutput.ReadToEnd().Trim()
    "sampled_peak_bytes=$peak"
} finally {
    $probe.Dispose()
}
