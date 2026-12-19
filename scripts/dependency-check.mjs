import { createHash } from 'node:crypto'
import { lstatSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const requiredFiles = [
  'Cargo.toml', 'Cargo.lock', 'package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml',
  'apps/desktop/package.json', 'apps/desktop/src-tauri/Cargo.toml', 'crates/vault/Cargo.toml', '.cargo/config.toml'
]
const manifestPath = 'scripts/dependency-review.json'
const crateRegistry = 'registry+https://github.com/rust-lang/crates.io-index'
const localCrates = new Set(['apb-desktop', 'apb-vault'])
const exactVersion = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
const corepackPin = /^pnpm@\d+\.\d+\.\d+\+sha512\.[0-9a-f]{128}$/

function requireCheck(ok, message) {
  if (!ok) throw new Error(message)
}

function read(root, path) {
  const file = join(root, path)
  requireCheck(lstatSync(file).isFile(), 'Expected a regular input file: ' + path)
  const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
  requireCheck(text.trim(), 'Empty dependency input: ' + path)
  return text
}

function section(text, name) {
  const start = text.indexOf('\n' + name + ':\n')
  requireCheck(start >= 0, 'Missing lockfile section: ' + name)
  const body = text.slice(start + name.length + 3)
  const end = body.search(/^\S/m)
  return end < 0 ? body : body.slice(0, end)
}

function npmPins(root) {
  const body = section('\n' + read(root, 'pnpm-lock.yaml'), 'packages')
  const pins = []
  for (const entry of body.split(/\n\n+/).map(part => part.replace(/^\n+|\s+$/g, '')).filter(Boolean)) {
    const [head, ...rest] = entry.split('\n')
    const key = /^ {2}('?)(.+)@(\d[^'\s()]*)\1:$/.exec(head)
    requireCheck(key, 'Unexpected lockfile package entry')
    const resolution = rest.filter(line => /^ {4}resolution:/.test(line))
    requireCheck(resolution.length === 1 &&
      /^ {4}resolution: \{integrity: sha512-[A-Za-z0-9+/]+={0,2}\}$/.test(resolution[0]),
    'Unreviewed package source: ' + key[2] + '@' + key[3])
    requireCheck(rest.every(line => /^ {4,}\S/.test(line)), 'Unexpected lockfile layout')
    requireCheck(/^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/.test(key[2]) && exactVersion.test(key[3]), 'Invalid npm identity')
    pins.push({ ecosystem: 'npm', name: key[2], version: key[3] })
  }
  requireCheck(pins.length, 'No npm packages found')
  return pins
}

function cratePins(root) {
  const text = read(root, 'Cargo.lock')
  requireCheck(!/^\[\[?patch/m.test(text) && !/^\[metadata\]/m.test(text), 'Unexpected Cargo.lock section')
  const [header, ...blocks] = text.split(/^\[\[package\]\]\n/m)
  requireCheck(/^version = \d+$/m.test(header) && blocks.length, 'Invalid Cargo.lock')
  const pins = []
  for (const block of blocks) {
    const field = name => new RegExp('^' + name + ' = "([^"\\n]*)"$', 'm').exec(block)?.[1]
    const name = field('name')
    const version = field('version')
    const source = field('source')
    requireCheck(name && version, 'Invalid Cargo.lock package')
    if (source === undefined && localCrates.has(name) && version === '0.0.0') continue
    requireCheck(source === crateRegistry, 'Unreviewed crate source: ' + name)
    requireCheck(/^[0-9a-f]{64}$/.test(field('checksum') ?? ''), 'Missing crate checksum: ' + name)
    pins.push({ ecosystem: 'crates.io', name, version })
  }
  return pins
}

const pinId = pin => pin.ecosystem + ':' + pin.name + '@' + pin.version

export function publicPins(root = '.') {
  const pins = [...npmPins(root), ...cratePins(root)]
  const ids = pins.map(pinId)
  requireCheck(new Set(ids).size === ids.length, 'Duplicate locked package')
  return pins.sort((a, b) => pinId(a).localeCompare(pinId(b)))
}

function manifestOf(root) {
  const manifest = JSON.parse(read(root, manifestPath))
  const plain = value => value && typeof value === 'object' && !Array.isArray(value)
  requireCheck(plain(manifest) && plain(manifest.files) && plain(manifest.licenses), 'Invalid review manifest')
  return manifest
}

function verifyFiles(root, manifest) {
  const listed = Object.keys(manifest.files).sort()
  requireCheck(JSON.stringify(listed) === JSON.stringify([...requiredFiles].sort()), 'Review manifest file set mismatch')
  for (const path of requiredFiles) {
    const expected = manifest.files[path]
    requireCheck(typeof expected === 'string' && /^[0-9a-f]{64}$/.test(expected), 'Invalid reviewed hash: ' + path)
    requireCheck(createHash('sha256').update(read(root, path)).digest('hex') === expected, 'Unreviewed modification: ' + path)
  }
}

function verifyLicenses(manifest, pins) {
  const ids = new Set(pins.map(pinId))
  for (const id of ids) {
    const license = manifest.licenses[id]
    requireCheck(typeof license === 'string' && license.trim(), 'Missing license evidence: ' + id)
  }
  for (const id of Object.keys(manifest.licenses)) requireCheck(ids.has(id), 'Stale license evidence: ' + id)
}

function verifyPackageManager(root) {
  const rootPackage = JSON.parse(read(root, 'package.json'))
  requireCheck(corepackPin.test(rootPackage.packageManager ?? ''), 'Corepack pin must be an exact pnpm version with sha512')
  requireCheck(!rootPackage.dependencies && !rootPackage.devDependencies, 'Root package must not declare dependencies')
  requireCheck(read(root, 'pnpm-workspace.yaml').trim() === 'packages:\n  - apps/desktop', 'Unexpected pnpm workspace')
}

function verifyNpmDirect(root, pins) {
  const lock = read(root, 'pnpm-lock.yaml')
  requireCheck(/^importers:\n\n {2}\.: \{\}\n/m.test(lock), 'Unexpected root importer')
  const importer = section(lock, 'importers').split(/^ {2}apps\/desktop:\n/m)[1]
  requireCheck(importer, 'Missing desktop importer')
  const locked = new Map()
  for (const [, name, specifier, version] of importer.matchAll(/^ {6}'?([^':\n]+)'?:\n {8}specifier: (\S+)\n {8}version: (\S+)$/gm)) {
    locked.set(name, { specifier, version: version.split('(')[0] })
  }
  const manifest = JSON.parse(read(root, 'apps/desktop/package.json'))
  const direct = { ...manifest.dependencies, ...manifest.devDependencies }
  const known = new Set(pins.map(pinId))
  requireCheck(Object.keys(direct).length === locked.size, 'Direct dependency set differs from lockfile')
  for (const [name, version] of Object.entries(direct)) {
    requireCheck(exactVersion.test(version), 'Direct dependency is not pinned: ' + name)
    const entry = locked.get(name)
    requireCheck(entry?.specifier === version && entry.version === version, 'Lockfile pin drift: ' + name)
    requireCheck(known.has('npm:' + name + '@' + version), 'Direct dependency missing from packages: ' + name)
  }
}

function verifyCrateDirect(root, pins, file) {
  const text = read(root, file)
  const known = new Set(pins.map(pinId))
  let table = ''
  let count = 0
  for (const line of text.split('\n')) {
    const heading = /^\[(.+)\]\s*$/.exec(line)
    if (heading) table = heading[1]
    if (!/^(?:dev-|build-)?dependencies$/.test(table)) continue
    const dep = /^([A-Za-z0-9_-]+)\s*=\s*(?:"([^"]*)"|\{.*\})\s*$/.exec(line)
    if (!dep) continue
    const version = dep[2] ?? /\bversion\s*=\s*"([^"]*)"/.exec(line)?.[1]
    requireCheck(version && !/\b(?:git|path|registry)\s*=/.test(line), 'Unreviewed crate source: ' + dep[1])
    requireCheck(/^=\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version), 'Direct crate is not pinned: ' + dep[1])
    requireCheck(known.has('crates.io:' + dep[1] + '@' + version.slice(1)), 'Crate pin drift: ' + dep[1])
    count++
  }
  requireCheck(count > 0, 'No direct crates found')
}

export function check(root = '.') {
  const manifest = manifestOf(root)
  verifyFiles(root, manifest)
  verifyPackageManager(root)
  const pins = publicPins(root)
  verifyLicenses(manifest, pins)
  verifyNpmDirect(root, pins)
  verifyCrateDirect(root, pins, 'apps/desktop/src-tauri/Cargo.toml')
  verifyCrateDirect(root, pins, 'crates/vault/Cargo.toml')
  return pins.length
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  console.log('dependency checks passed (' + check() + ' packages)')
}
