import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { scanContent, scanPath } from '../../scripts/source-check.mjs'

const script = resolve(import.meta.dirname, '../../scripts/source-check.mjs')
const rules = (path, text) => scanContent(path, Buffer.from(text)).map(found => found.rule)
const tail = (length, char) => char.repeat(length)

const positives = {
  'private-key': ['-----BEGIN ', 'PRIVATE', ' KEY-----'].join(''),
  'aws-key': ['AK', 'IA', tail(16, 'Q')].join(''),
  'github-token': ['gh', 'p_', tail(36, 'a')].join(''),
  'slack-token': ['xo', 'xb-', tail(12, '1')].join(''),
  'google-key': ['AI', 'za', tail(35, 'b')].join(''),
  'stripe-key': ['sk', '_live_', tail(24, 'c')].join(''),
  'api-key': ['s', 'k-', tail(40, 'd')].join(''),
  'npm-token': ['npm', '_', tail(36, 'e')].join(''),
  jwt: ['ey', 'J', tail(10, 'a'), '.ey', 'J', tail(10, 'b'), '.', tail(10, 'c')].join(''),
  credential: ['pass', 'word = "', 'Zq8', tail(8, 'k'), '41"'].join(''),
  'url-credential': ['https', '://svc:', 'Zq8', tail(6, 'k'), '41@host.invalid/'].join('')
}

for (const [rule, sample] of Object.entries(positives)) {
  test('detects ' + rule, () => {
    assert.ok(rules('src/a.mjs', 'const a = ' + sample + '\n').includes(rule))
  })
}

test('accepts clearly synthetic placeholders and ordinary code', () => {
  const text = [
    'const token = "synthetic-canary-value-123"',
    'const password = process.env.FIXTURE_VALUE',
    'const url = "https://user:example-pass@host.invalid/"',
    'export const ok = true',
    ''
  ].join('\n')
  assert.deepEqual(rules('src/a.mjs', text), [])
})

test('checks line endings and trailing spaces on code', () => {
  assert.deepEqual(rules('src/a.mjs', 'a \nb\r\n'), ['trailing-space', 'line-ending'])
  assert.deepEqual(rules('docs/a.md', 'a  \n'), [])
  assert.deepEqual(rules('assets/a.bin', 'a \r\n'), [])
})

test('rejects binary files unless reviewed', () => {
  assert.deepEqual(rules('assets/a.bin', 'a\0b'), ['binary-file'])
})

test('rejects protected paths but allows templates', () => {
  for (const path of ['.env', 'apps/.env.local', 'keys/a.pem', 'a/node_modules/b.js', 'target/output', 'x/trace.zip', 'data/a.sqlite']) {
    assert.ok(scanPath(path).length, path)
  }
  for (const path of ['.env.example', 'src/environment.mjs', 'docs/keys.md']) assert.deepEqual(scanPath(path), [], path)
})

function runIn(directory, ...args) {
  return spawnSync(process.execPath, [script, ...args], { cwd: directory, encoding: 'utf8' })
}

function repo(files) {
  const directory = mkdtempSync(join(tmpdir(), 'apb-source-'))
  const git = (...args) => spawnSync('git', args, { cwd: directory, encoding: 'utf8' })
  git('init', '-q')
  for (const [name, text] of Object.entries(files)) {
    const path = join(directory, name)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, text)
  }
  git('add', '-f', '-A')
  return directory
}

test('passes a clean staged and tracked repository', () => {
  const directory = repo({ 'src/a.mjs': 'export const a = 1\n' })
  try {
    for (const args of [['--staged'], []]) {
      const result = runIn(directory, ...args)
      assert.equal(result.status, 0)
      assert.match(result.stdout, /source-check passed/)
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('fails closed without printing matches, contents or names', () => {
  const secret = positives['github-token']
  const directory = repo({ 'src/leaky-name-marker.mjs': 'const a = "' + secret + '"\n', '.env': 'A=1\n' })
  try {
    for (const args of [['--staged'], []]) {
      const result = runIn(directory, ...args)
      const output = result.stdout + result.stderr
      assert.equal(result.status, 1)
      assert.match(output, /github-token path#[0-9a-f]{10} line 1/)
      assert.match(output, /env-file/)
      assert.ok(!output.includes(secret))
      assert.ok(!output.includes('leaky-name-marker'))
      assert.ok(!output.includes('.env'))
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('staged mode ignores unstaged changes and rejects bad usage', () => {
  const directory = repo({ 'src/a.mjs': 'export const a = 1\n' })
  try {
    writeFileSync(join(directory, 'src/a.mjs'), 'const a = "' + positives['aws-key'] + '"\n')
    assert.equal(runIn(directory, '--staged').status, 0)
    assert.equal(runIn(directory, '--bogus').status, 2)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
