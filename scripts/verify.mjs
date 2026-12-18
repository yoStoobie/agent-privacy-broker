import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const lane = process.argv[2]
const lanes = ['ticket', 'full', 'smoke']
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd()

function requireCheck(ok, message) {
  if (!ok) throw new Error(message)
}

function read(path) {
  requireCheck(lstatSync(path).isFile(), 'Expected a regular input file')
  const text = readFileSync(path, 'utf8')
  requireCheck(text.trim(), 'Empty verification input')
  return text
}

function validConfig(config) {
  return config.integrationBranch === 'dev' && config.releaseBranch === 'main' &&
    !Object.hasOwn(config, 'hotfix') && lanes.every(name =>
      config.lanes?.[name]?.command === 'node scripts/verify.mjs ' + name)
}

function delivery() {
  const config = JSON.parse(read('lyra.repo.json'))
  requireCheck(validConfig(config), 'Invalid delivery configuration')
  requireCheck(!validConfig({ ...config, integrationBranch: 'main' }), 'Unsafe branch accepted')
  for (const name of lanes) {
    const missing = structuredClone(config)
    delete missing.lanes[name]
    requireCheck(!validConfig(missing), 'Missing lane accepted')
  }
  for (const file of ['CLAUDE.md', '.cursor/rules/project.mdc']) {
    requireCheck(read(file).includes('AGENTS.md'), 'Agent instructions disconnected')
  }
  requireCheck(read('.github/CODEOWNERS').includes('* @yoStoobie'), 'Missing default reviewer')
  for (const file of ['AGENTS.md', 'docs/DEVELOPMENT.md', 'docs/adr/template.md', 'SECURITY.md', '.gitignore']) read(file)
  const outputs = ['target/output', 'apps/desktop/dist/index.html', '.env', 'test-results/trace.zip']
  const inputs = ['tests/contract/verify.ps1', 'schemas/v1/examples.json', 'fixtures/demo-site/test.mjs', 'Cargo.lock', 'pnpm-lock.yaml']
  const ignored = git('check-ignore', '--no-index', '--', ...outputs, ...inputs).split(/\r?\n/)
  requireCheck(outputs.every(path => ignored.includes(path)) && !inputs.some(path => ignored.includes(path)), 'Ignore rules failed')
}

function governance() {
  const digest = createHash('sha256').update(read('LICENSE')).digest('hex')
  requireCheck(digest === 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30', 'License mismatch')
  for (const file of ['.github/ISSUE_TEMPLATE/bug.md', '.github/ISSUE_TEMPLATE/design.md', '.github/PULL_REQUEST_TEMPLATE.md']) {
    const text = read(file)
    requireCheck(/synthetic data only/i.test(text) && text.includes('SECURITY.md'), 'Unsafe contribution template')
  }
  requireCheck(read('.github/ISSUE_TEMPLATE/config.yml').trim() === 'blank_issues_enabled: false', 'Blank issues enabled')
  for (const file of ['README.md', 'SECURITY.md', 'CONTRIBUTING.md', 'ROADMAP.md', 'CHANGELOG.md', 'docs/adr/008-license.md', 'docs/IMPLEMENTATION.md', 'docs/RESEARCH-AND-LAUNCH.md']) {
    for (const [, link] of read(file).matchAll(/\]\((?!https?:\/\/)([^)#]+)/g)) {
      const path = resolve(dirname(file), link)
      requireCheck(path.startsWith(resolve('.') + '/') || path.startsWith(resolve('.') + '\\'), 'Link outside repository')
      requireCheck(lstatSync(path).isFile(), 'Broken documentation link')
    }
  }
}

function run(file, command, ...args) {
  read(file)
  execFileSync(command, [...args, file], { stdio: 'inherit' })
}

requireCheck(lanes.includes(lane), 'Expected ticket, full or smoke')
delivery()
const changed = lane === 'ticket' ? [
  ...git('diff', '--name-only', '-z', git('merge-base', 'HEAD', 'origin/dev'), '--').split('\0'),
  ...git('ls-files', '--others', '--exclude-standard', '-z').split('\0')
].filter(Boolean) : []
requireCheck(lane !== 'ticket' || changed.length, 'No ticket changes found')
const affected = pattern => lane !== 'ticket' || changed.some(path => pattern.test(path))
const native = affected(/^(apps\/|crates\/|Cargo\.|pnpm-|package\.json|\.github\/workflows\/|scripts\/native-)/)
if (lane !== 'smoke') {
  run('scripts/source-check.mjs', process.execPath)
  run('scripts/dependency-check.mjs', process.execPath)
  if (!(native && process.env.APB_QA_TICKET) && affected(/^(tests\/quality\/|scripts\/(source-check|dependency-|verify|quality|install-hook|advisories)|\.github\/workflows\/)/)) {
    run('scripts/quality.mjs', process.execPath)
  }
}
if (affected(/^(LICENSE|README|SECURITY|CONTRIBUTING|ROADMAP|CHANGELOG|\.github\/(ISSUE|PULL)|docs\/(adr\/008|IMPLEMENTATION|RESEARCH))/)) governance()
if (affected(/^(schemas|tests\/contract|fixtures)\//)) run('tests/contract/verify.ps1', 'pwsh', '-NoProfile', '-File')
for (const fixture of ['demo-site', 'mock-api']) {
  if (affected(new RegExp('^fixtures/' + fixture + '/'))) run('fixtures/' + fixture + '/test.mjs', process.execPath, '--test')
}
if (lane !== 'smoke' && affected(/^(tests\/security|fixtures|schemas)\//)) run('tests/security/test.mjs', process.execPath, '--test')
if (native) {
  run(lane === 'smoke' ? 'scripts/native-smoke.mjs' : 'scripts/native-check.mjs', process.execPath)
}
console.log(lane + ' checks passed')
