import { execFileSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const windowTitle = 'Agent Privacy Broker design preview'
const binary = 'target/debug/apb-desktop' + (process.platform === 'win32' ? '.exe' : '')
const samples = 12
const intervalMs = 500
const offlineArguments = '--host-resolver-rules="MAP * ~NOTFOUND , EXCLUDE localhost" --proxy-server=http://127.0.0.1:9'

if (!existsSync(binary)) throw new Error('Run native-check first: ' + binary + ' is missing')

const probe = pid => `
$ErrorActionPreference = 'Stop'
$procs = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, Name
$ids = [System.Collections.Generic.HashSet[int]]::new()
[void]$ids.Add(${pid})
do {
  $before = $ids.Count
  foreach ($p in $procs) { if ($ids.Contains([int]$p.ParentProcessId)) { [void]$ids.Add([int]$p.ProcessId) } }
} while ($ids.Count -gt $before)
$names = @($procs | Where-Object { $ids.Contains([int]$_.ProcessId) } | ForEach-Object { $_.Name })
$remote = @(Get-NetTCPConnection -ErrorAction Stop | Where-Object {
  $ids.Contains([int]$_.OwningProcess) -and $_.State -ne 'Listen' -and $_.State -ne 'Bound' -and
  @('127.0.0.1', '::1', '0.0.0.0', '::') -notcontains $_.RemoteAddress
} | ForEach-Object { $_.RemoteAddress + ':' + $_.RemotePort })
$title = (Get-Process -Id ${pid} -ErrorAction Stop).MainWindowTitle
@{ title = $title; names = $names; remote = $remote } | ConvertTo-Json -Compress
`

if (process.platform !== 'win32' && process.env.APB_SMOKE_PROCESS_ONLY !== '1') {
  throw new Error(
    'No trustworthy window or connection signal is implemented for ' + process.platform +
      '. Set APB_SMOKE_PROCESS_ONLY=1 to run a process-lifetime check, which proves nothing about offline start.',
  )
}

const env = process.platform === 'win32'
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

const seen = { title: false, webview: false, remote: new Set() }
for (let i = 0; i < samples; i++) {
  await new Promise(resolve => setTimeout(resolve, intervalMs))
  if (exitCode !== null) throw new Error('Preview exited early with code ' + exitCode)
  if (process.platform !== 'win32') continue
  const out = JSON.parse(
    execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', probe(child.pid)], { encoding: 'utf8' }),
  )
  if (out.title === windowTitle) seen.title = true
  if ([out.names].flat().some(name => /^msedgewebview2/i.test(name ?? ''))) seen.webview = true
  for (const address of [out.remote].flat()) if (address) seen.remote.add(address)
}
if (process.platform === 'win32') {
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
  if (seen.remote.size) throw new Error(seen.remote.size + ' distinct non-loopback TCP peers observed; addresses withheld')
  console.log('window present, webview started, no non-loopback TCP over ' + samples * intervalMs + ' ms')
  console.log(
    'Limitations: the offline simulation is Chromium resolver and proxy flags set only for this child through ' +
      'WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS, not a firewall or an adapter shutdown, and nothing here shows WebView2 ' +
      'honoured them. Only TCP is sampled every ' + intervalMs + ' ms, so UDP, DNS lookups and short connections can be missed. ' +
      'The keyboard probe checks Tab and Enter. Screen reader behaviour remains unverified.',
  )
} else {
  console.log('UNVERIFIED process lifetime only; no window or offline evidence on ' + process.platform)
}
