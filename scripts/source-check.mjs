import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

const maxBytes = 4 * 1024 * 1024
const icons = new Map([
  ['apps/desktop/src-tauri/icons/icon.ico', '16f4b640fb46a04ffafba3f1642a2eb71febbf31db773bb76e7d602aa0a07b71'],
  ['apps/desktop/src-tauri/icons/icon.png', '82b587a4e51cccb7c02c288363b0fa009927b7fefffeb8f738d856f8343a8915']
])
const codeExtension = /\.(?:[cm]?[jt]sx?|json|jsonc|rs|toml|ya?ml|css|html|md|mdc|ps1|sh|mjs|txt)$/i
const trailingSpaceExempt = /\.(?:md|mdc|txt)$/i
const part = (...pieces) => pieces.join('')

const secretRules = [
  ['private-key', new RegExp(part('-----BEGIN ', '[A-Z0-9 ]*PRIVATE', ' KEY', '(?: BLOCK)?-----'))],
  ['aws-key', new RegExp(part('\\b(?:AKIA|ASIA)', '[0-9A-Z]{16}\\b'))],
  ['github-token', new RegExp(part('\\bgh[pousr]', '_[A-Za-z0-9]{36,}'))],
  ['github-token', new RegExp(part('\\bgithub', '_pat_[A-Za-z0-9_]{22,}'))],
  ['slack-token', new RegExp(part('\\bxox[abposr]', '-[A-Za-z0-9-]{10,}'))],
  ['google-key', new RegExp(part('\\bAI', 'za[0-9A-Za-z_-]{35}\\b'))],
  ['stripe-key', new RegExp(part('\\b[sr]k', '_live_[0-9A-Za-z]{24,}'))],
  ['api-key', new RegExp(part('\\bs', 'k-(?:proj-|ant-)?[A-Za-z0-9_-]{32,}'))],
  ['npm-token', new RegExp(part('\\bnpm', '_[A-Za-z0-9]{36}\\b'))],
  ['jwt', new RegExp(part('\\bey', 'J[A-Za-z0-9_-]{8,}\\.ey', 'J[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}'))]
]

const assignment = new RegExp(part(
  '(?:pass(?:word|wd)?|secret|token|api[_-]?key|private[_-]?key|credential|auth)[A-Za-z0-9_]*',
  '["\']?\\s*[:=]\\s*["\']([^"\'\\s]{12,})["\']'
), 'i')
const urlCredential = /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:([^\s/@]{6,})@/i
const placeholder = /synthetic|example|canary|fake|dummy|sample|placeholder|changeme|redacted|not-a-|test|\$\{|\{\{|<[^>]+>|process\.env|xxxx|0000|\*{4}/i

const protectedPath = [
  ['env-file', /(?:^|\/)\.env(?:\.(?!example$|sample$|template$)[^/]*)?$/i],
  ['key-material', /\.(?:pem|key|p12|pfx|jks|keystore|kdbx|gpg|asc|ppk|age)$|(?:^|\/)id_(?:rsa|dsa|ecdsa|ed25519)$/i],
  ['vault-artifact', /\.(?:vault|sqlite3?|db|dump|dmp|bak|har|pcap)$/i],
  ['build-artifact', /(?:^|\/)(?:node_modules|target|dist|test-results|playwright-report|coverage)\//],
  ['trace-artifact', /(?:^|\/)(?:trace\.zip|[^/]+\.log)$/i]
]

const pathLabel = path => createHash('sha256').update(path).digest('hex').slice(0, 10)

export function scanPath(path) {
  return protectedPath.filter(([, pattern]) => pattern.test(path)).map(([rule]) => ({ rule, line: 0 }))
}

export function scanContent(path, buffer) {
  if (buffer.includes(0) || icons.has(path)) {
    return icons.get(path) === createHash('sha256').update(buffer).digest('hex') ? [] : [{ rule: 'binary-file', line: 0 }]
  }
  const found = []
  const lines = buffer.toString('utf8').split('\n')
  const code = codeExtension.test(path)
  lines.forEach((text, index) => {
    const line = index + 1
    for (const [rule, pattern] of secretRules) if (pattern.test(text)) found.push({ rule, line })
    const value = assignment.exec(text)?.[1]
    if (value && /[A-Za-z]/.test(value) && /\d/.test(value) && !placeholder.test(value)) found.push({ rule: 'credential', line })
    const url = urlCredential.exec(text)?.[1]
    if (url && !placeholder.test(url)) found.push({ rule: 'url-credential', line })
    if (code) {
      if (text.includes('\r')) found.push({ rule: 'line-ending', line })
      if (!trailingSpaceExempt.test(path) && /[ \t]+\r?$/.test(text)) found.push({ rule: 'trailing-space', line })
    }
  })
  return found
}

function git(args, options = {}) {
  return execFileSync('git', args, { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: maxBytes + 1, ...options })
}

function entries(staged) {
  const wanted = staged
    ? new Set(git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']).toString('utf8').split('\0').filter(Boolean))
    : null
  return git(['ls-files', '-s', '-z', '--full-name']).toString('utf8').split('\0').filter(Boolean).map(record => {
    const tab = record.indexOf('\t')
    const [mode, hash, stage] = record.slice(0, tab).split(' ')
    return { mode, hash, stage, path: record.slice(tab + 1) }
  }).filter(entry => !wanted || wanted.has(entry.path))
}

function check(staged) {
  const violations = []
  for (const { mode, hash, stage, path } of entries(staged)) {
    const label = pathLabel(path)
    const add = found => violations.push(...found.map(({ rule, line }) => ({ rule, label, line })))
    add(scanPath(path))
    if (stage !== '0') add([{ rule: 'unmerged', line: 0 }])
    else if (mode === '120000') add([{ rule: 'symlink', line: 0 }])
    else if (mode !== '100644' && mode !== '100755') add([{ rule: 'not-regular', line: 0 }])
    else {
      let buffer
      try {
        buffer = git(['cat-file', 'blob', hash])
      } catch {
        add([{ rule: 'unreadable-or-large', line: 0 }])
        continue
      }
      add(scanContent(path, buffer))
    }
  }
  return violations
}

function main() {
  const flags = process.argv.slice(2)
  if (flags.some(flag => flag !== '--staged') || flags.length > 1) {
    console.error('Usage: node scripts/source-check.mjs [--staged]')
    process.exitCode = 2
    return
  }
  let violations
  try {
    violations = check(flags.length === 1)
  } catch {
    console.error('source-check: unable to read the Git index')
    process.exitCode = 2
    return
  }
  if (!violations.length) {
    console.log('source-check passed')
    return
  }
  for (const { rule, label, line } of violations) console.error('source-check: ' + rule + ' path#' + label + ' line ' + line)
  console.error('source-check: ' + violations.length + ' violation(s); contents and names withheld')
  process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) main()
