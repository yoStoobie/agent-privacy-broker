import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const windowTitle = 'Agent Privacy Broker design preview'
const binary = 'target/debug/apb-desktop' + (process.platform === 'win32' ? '.exe' : '')
const samples = 12
const intervalMs = 500
const offlineArguments = '--proxy-server=http://127.0.0.1:9'

if (!existsSync(binary)) throw new Error('Run native-check first: ' + binary + ' is missing')

const probe = pid => `
$ErrorActionPreference = 'Stop'
$procs = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name, ExecutablePath
$ids = [System.Collections.Generic.HashSet[int]]::new()
[void]$ids.Add(${pid})
do {
  $before = $ids.Count
  foreach ($p in $procs) { if ($ids.Contains([int]$p.ParentProcessId)) { [void]$ids.Add([int]$p.ProcessId) } }
} while ($ids.Count -gt $before)
$children = @($procs | Where-Object { $ids.Contains([int]$_.ProcessId) })
$web = @($children | Where-Object Name -eq 'msedgewebview2.exe')
if ($env:APB_CI_WEBVIEW -and ($web | Where-Object { $_.ExecutablePath -ne $env:APB_CI_WEBVIEW })) {
  throw 'Unexpected WebView2 executable in the smoke process tree'
}
$background = $false
$resolver = $false
foreach ($browser in $web | Where-Object ParentProcessId -eq ${pid}) {
  $command = (Get-CimInstance Win32_Process -Filter "ProcessId=$($browser.ProcessId)" -Property CommandLine).CommandLine
  if (!$command -or $command -match ' --type=') { continue }
  $argsText = $command.Replace('"', '')
  $background = $argsText.Contains('--disable-background-networking')
  $resolver = $argsText.Contains('--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost')
  if (${ordinaryStartup ? '$true' : '$false'} -and $argsText.Contains('--proxy-server=http://127.0.0.1:9')) {
    throw 'Unexpected test proxy during ordinary startup'
  }
  break
}
$remote = @(Get-NetTCPConnection -ErrorAction Stop | Where-Object {
  $ids.Contains([int]$_.OwningProcess) -and $_.State -ne 'Listen' -and $_.State -ne 'Bound' -and
  @('127.0.0.1', '::1', '0.0.0.0', '::') -notcontains $_.RemoteAddress
} | ForEach-Object {
  $role = if ($_.OwningProcess -eq ${pid}) { 'preview' } elseif ($web.ProcessId -contains $_.OwningProcess) { 'WebView2' } else { 'helper' }
  $role + '/' + $_.State
})
$title = (Get-Process -Id ${pid} -ErrorAction Stop).MainWindowTitle
@{ title = $title; webview = ($web.Count -gt 0); background = $background; resolver = $resolver; remote = $remote } | ConvertTo-Json -Compress
`

if (process.platform === 'linux') {
  const interfaces = readFileSync('/proc/self/net/dev', 'utf8').trimEnd().split('\n').slice(2)
  if (process.getuid() === 0 || interfaces.length !== 1 || !/^\s*lo:/.test(interfaces[0])) {
    throw new Error('Linux smoke requires a non-root user in a loopback-only network namespace')
  }
  console.log('Linux smoke has only the loopback interface')
  execFileSync('bash', ['scripts/native-linux.sh', windowTitle], { stdio: 'inherit', timeout: 160000 })
  process.exit(0)
}
if (!['darwin', 'win32'].includes(process.platform)) {
  throw new Error('No native smoke probe for this platform')
}

const ordinaryStartup = process.env.APB_CI_WEBVIEW && process.argv[2] === '--ordinary-startup'
const env = process.platform === 'win32' && !ordinaryStartup
  ? { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: offlineArguments }
  : process.env
const child = spawn(binary, [], { stdio: 'ignore', env })
process.on('exit', () => child.kill())
let exitCode = null
child.on('exit', code => {
  exitCode = code ?? 1
})
child.on('error', error => {
  throw error
})

const seen = { title: false, webview: false, background: false, resolver: false, remote: new Set() }
for (let i = 0; i < samples; i++) {
  await new Promise(resolve => setTimeout(resolve, intervalMs))
  if (exitCode !== null) throw new Error('Preview exited early with code ' + exitCode)
  if (process.platform === 'darwin') {
    const files = execFileSync('/usr/sbin/lsof', ['-nP', '-p', String(child.pid), '-Fpt'], {
      encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'],
    })
    if (!files.startsWith('p' + child.pid + '\n') || !files.includes('\nt')) throw new Error('Cannot inspect preview descriptors')
    if (/^tIPv[46]$/m.test(files)) throw new Error('Preview process opened an IP socket')
    continue
  }
  const out = JSON.parse(
    execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', probe(child.pid)], { encoding: 'utf8' }),
  )
  if (out.title === windowTitle) seen.title = true
  if (out.webview) seen.webview = true
  if (out.background) seen.background = true
  if (out.resolver) seen.resolver = true
  for (const category of [out.remote].flat()) if (category) seen.remote.add(category)
}
if (process.platform === 'darwin') {
  execFileSync('/usr/bin/swift', ['scripts/native-macos.swift', String(child.pid), windowTitle], {
    stdio: 'inherit', timeout: 120000,
  })
  console.log('No IP sockets sampled in the macOS preview process. WebKit services are outside this sample.')
} else {
  const keyboardScript = new URL('./native-keyboard.ps1', import.meta.url)
  const keyboard = execFileSync(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', fileURLToPath(keyboardScript), '-ProcessId', String(child.pid)],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 60_000 },
  )
  console.log(keyboard.trim())
}
child.kill()

if (process.platform === 'win32') {
  if (!seen.title) throw new Error('No native window titled "' + windowTitle + '" appeared')
  if (!seen.webview) throw new Error('No WebView2 helper process started under the preview')
  if (seen.remote.size) throw new Error('Non-loopback TCP observed by process/state: ' + [...seen.remote].join(', '))
  if (!seen.background || !seen.resolver) {
    throw new Error('WebView2 startup flags missing. Background=' + seen.background + ' resolver=' + seen.resolver)
  }
  console.log('WebView2 startup flags verified for background networking and hostname resolution')
  console.log('window present, webview started, no non-loopback TCP over ' + samples * intervalMs + ' ms')
  console.log(
    'Only TCP is sampled at intervals of at least ' + intervalMs + ' ms. UDP, DNS lookups and short connections can be missed. ' +
      'The keyboard probe checks Tab, Shift+Tab, Enter and Space. It does not exercise a Windows screen reader.',
  )
}
