import { execFileSync, execSync, spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const remoteCommand = 'set "CARGO_BUILD_JOBS=3" && node scripts/quality.mjs && node scripts/native-check.mjs && node scripts/native-smoke.mjs'
const maxBundleBytes = 400_000
const dist = 'apps/desktop/dist'

const pnpm = 'corepack pnpm'
const buildStep = pnpm + ' --filter @apb/desktop build'

const steps = [
  'node scripts/advisories.mjs',
  pnpm + ' install --frozen-lockfile --ignore-scripts',
  'cargo fmt --all --check',
  'cargo test --locked --release -p apb-vault -- --test-threads=1',
  'cargo build --locked --release -p apb-vault',
  process.platform === 'win32'
    ? 'powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/native-vault.ps1'
    : 'pwsh -NoProfile -File scripts/native-vault.ps1',
  pnpm + ' --filter @apb/desktop typecheck',
  pnpm + ' --filter @apb/desktop lint',
  pnpm + ' --filter @apb/desktop test',
  buildStep,
  'cargo clippy --workspace --all-targets --locked -- -D warnings',
  'cargo build --workspace --locked',
]

function size(dir) {
  return readdirSync(dir, { withFileTypes: true }).reduce(
    (total, entry) => total + (entry.isDirectory() ? size(join(dir, entry.name)) : statSync(join(dir, entry.name)).size),
    0,
  )
}

function bundle() {
  const bytes = size(dist)
  if (bytes > maxBundleBytes) throw new Error(`Bundle is ${bytes} bytes, limit ${maxBundleBytes}`)
  if (/https?:\/\/|\/\/cdn\./i.test(readFileSync(join(dist, 'index.html'), 'utf8'))) {
    throw new Error('index.html references a remote origin')
  }
  console.log(`bundle ${bytes} bytes within ${maxBundleBytes}`)
}

const cli = join(homedir(), '.agent-tools', 'qa', 'cli.mjs')
const options = { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }

function submit(ticket) {
  const worker = process.env.APB_QA_WORKER
  if (worker !== undefined && !/^win-qa-[0-9]+$/.test(worker)) throw new Error('Invalid Windows QA worker')
  const job = {
    id: 'desktop', name: 'APB native checks', command: remoteCommand, shell: 'cmd',
    timeoutSeconds: 3600, heavy: true, required: true, cache: 'desktop-v1',
    requirements: { os: 'windows', arch: 'x64', memoryMiB: 12288, desktop: true },
    workerIds: worker ? [worker] : undefined,
  }
  const jobs = join(tmpdir(), 'apb-' + randomUUID() + '.json')
  writeFileSync(jobs, JSON.stringify([job]), { flag: 'wx', mode: 0o600 })
  let submitted
  try {
    submitted = execFileSync(process.execPath, [
      cli, 'submit', '--ticket', ticket, '--repo', '.', '--base', 'origin/dev', '--jobs', jobs,
    ], options)
  } finally {
    unlinkSync(jobs)
  }
  return JSON.parse(submitted).id
}

async function monitor(ticket, id) {
  if (typeof id !== 'string' || !/^q-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
    throw new Error('QA submission returned no valid request id')
  }
  console.log('QA request ' + id)
  let failures = 0
  for (;;) {
    const result = spawnSync(process.execPath, [cli, 'status', id], options)
    if (result.status !== 0) {
      if (/ECONNRESET|ETIMEDOUT|request timed out/.test(result.stderr) && ++failures < 3) {
        await delay(5000)
        continue
      }
      throw new Error('Cannot read QA status for ' + id)
    }
    failures = 0
    const request = JSON.parse(result.stdout)
    if (request.id !== id || request.ticket !== ticket || !request.jobs.some(job =>
      job.key === 'desktop' && job.command === remoteCommand
    )) throw new Error('Unexpected QA request')
    if (request.phase === 'complete') {
      if (request.outcome !== 'passed') throw new Error('QA checks failed for ' + id)
      break
    }
    if (request.phase.endsWith('_paused') || request.jobs.some(job =>
      job.state === 'blocked' || job.attempts.some(attempt => attempt.state === 'uncertain')
    )) throw new Error('QA needs attention for ' + id)
    await delay(15000)
  }
  console.log('QA request ' + id + ' passed')
}

const ticket = process.env.APB_QA_TICKET
if (ticket !== undefined || process.argv[2] === '--wait') {
  if (!/^APB-[1-9][0-9]*$/.test(ticket)) throw new Error('APB_QA_TICKET must match APB-<number>')
  await monitor(ticket, process.argv[2] === '--wait' ? process.argv[3] : submit(ticket))
} else {
  for (const step of steps) {
    console.log('> ' + step)
    execSync(step, { stdio: 'inherit' })
    if (step === buildStep) bundle()
  }
  console.log('native checks passed')
}
