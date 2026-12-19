import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { check, publicPins } from '../../scripts/dependency-check.mjs'

const source = resolve(import.meta.dirname, '../..')
const files = [
  'Cargo.toml', 'Cargo.lock', 'package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml',
  'apps/desktop/package.json', 'apps/desktop/src-tauri/Cargo.toml', 'crates/vault/Cargo.toml', '.cargo/config.toml'
]

function workspace(mutate = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'apb-dependency-'))
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    cpSync(join(source, file), join(root, file))
  }
  mutate(root)
  return root
}

function edit(root, file, change) {
  const path = join(root, file)
  writeFileSync(path, change(readFileSync(path, 'utf8').replace(/\r\n/g, '\n')))
}

function review(root) {
  const hashes = Object.fromEntries(files.map(file => [file,
    createHash('sha256').update(readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n')).digest('hex')]))
  mkdirSync(join(root, 'scripts'), { recursive: true })
  writeFileSync(join(root, 'scripts/dependency-review.json'), JSON.stringify({
    files: hashes,
    licenses: Object.fromEntries(publicPins(root).map(pin => [pin.ecosystem + ':' + pin.name + '@' + pin.version, 'MIT']))
  }))
}

function withRoot(mutate, body) {
  const root = workspace(mutate)
  try {
    return body(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

test('reviewed workspace passes and exports both public ecosystems', () => {
  withRoot(() => {}, root => {
    review(root)
    assert.ok(check(root) > 0)
    const pins = publicPins(root)
    assert.ok(pins.some(pin => pin.ecosystem === 'npm' && pin.name === 'react'))
    assert.ok(pins.some(pin => pin.ecosystem === 'crates.io' && pin.name === 'tauri'))
    assert.ok(!pins.some(pin => pin.name === 'apb-desktop'))
    assert.ok(!pins.some(pin => pin.name === 'apb-vault'))
    assert.ok(pins.some(pin => pin.name === 'aes-gcm' && pin.version === '0.11.1'))
  })
})

test('lockfile pin drift is denied', () => {
  withRoot(root => edit(root, 'crates/vault/Cargo.toml', text => text.replace('"=0.11.1"', '"0.11.1"')), root => {
    review(root)
    assert.throws(() => check(root), /not pinned/)
  })
  withRoot(root => edit(root, 'pnpm-lock.yaml', text => text.replace('specifier: 19.3.1\n        version: 19.3.1\n', 'specifier: 19.3.1\n        version: 19.3.0\n')), root => {
    review(root)
    assert.throws(() => check(root), /Lockfile pin drift: react/)
  })
  withRoot(root => edit(root, 'apps/desktop/package.json', text => text.replace('"react": "19.3.1"', '"react": "^19.3.1"')), root => {
    review(root)
    assert.throws(() => check(root), /not pinned|drift/)
  })
  withRoot(root => edit(root, 'apps/desktop/src-tauri/Cargo.toml', text => text.replace('"=2.13.1"', '"2.13.1"')), root => {
    review(root)
    assert.throws(() => check(root), /not pinned/)
  })
})

test('unreviewed sources are denied', () => {
  withRoot(root => edit(root, 'Cargo.lock', text => text.replace('registry+https://github.com/rust-lang/crates.io-index', 'git+https://example.invalid/synthetic.git')), root => {
    assert.throws(() => publicPins(root), /Unreviewed crate source/)
  })
  withRoot(root => edit(root, 'pnpm-lock.yaml', text => text.replace(/resolution: \{integrity: sha512-[^}]+\}/, 'resolution: {tarball: https://example.invalid/synthetic.tgz}')), root => {
    assert.throws(() => publicPins(root), /Unreviewed package source/)
  })
})

test('missing license evidence is denied', () => {
  withRoot(() => {}, root => {
    review(root)
    const path = join(root, 'scripts/dependency-review.json')
    const manifest = JSON.parse(readFileSync(path, 'utf8'))
    delete manifest.licenses['npm:react@19.3.1']
    writeFileSync(path, JSON.stringify(manifest))
    assert.throws(() => check(root), /Missing license evidence: npm:react@19.3.1/)
  })
})

test('unreviewed modification and weak Corepack pin are denied', () => {
  withRoot(() => {}, root => {
    review(root)
    edit(root, 'Cargo.toml', text => text + '\n')
    assert.throws(() => check(root), /Unreviewed modification: Cargo.toml/)
  })
  withRoot(root => edit(root, 'package.json', text => text.replace(/\+sha512\.[0-9a-f]+/, '')), root => {
    review(root)
    assert.throws(() => check(root), /Corepack pin/)
  })
})
