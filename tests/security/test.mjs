import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { request } from 'node:http'
import test from 'node:test'

const host = '127.0.0.1'
const generic = /SYNTHETIC-FIXTURE-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
const squash = text => text.toLowerCase().replace(/[^a-z0-9]/g, '')

function base64Parts(value) {
  const parts = []
  for (let pad = 0; pad < 3; pad++) {
    const encoded = Buffer.from(' '.repeat(pad) + value).toString('base64')
    const part = encoded.slice(pad ? Math.floor(pad * 4 / 3) + 1 : 0, -4)
    parts.push(part, part.replaceAll('+', '-').replaceAll('/', '_'))
  }
  return parts
}

function transforms(value) {
  const bytes = Buffer.from(value)
  return {
    raw: value,
    utf16: Buffer.from(value, 'utf16le').toString('latin1'),
    escaped: [...value].map(c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')).join(''),
    lower: value.toLowerCase(),
    base64: base64Parts(value),
    hex: bytes.toString('hex'),
    percent: [...bytes].map(byte => '%' + byte.toString(16).padStart(2, '0')).join(''),
    reversed: [...value.toLowerCase()].reverse().join('')
  }
}

function scan(sources, canaries) {
  const found = []
  for (const [label, raw] of Object.entries(sources)) {
    const text = String(raw)
    const compact = squash(text)
    if (generic.test(text)) found.push(label + ':pattern')
    for (const canary of canaries) {
      for (const [name, needles] of Object.entries(transforms(canary))) {
        const hay = name === 'lower' || name === 'reversed' || name === 'hex' || name === 'percent' ? text.toLowerCase() : text
        if ([needles].flat().some(needle => hay.includes(needle))) found.push(label + ':' + name)
      }
      if (compact.includes(squash(canary))) found.push(label + ':squashed')
    }
  }
  return [...new Set(found)]
}

function assertClean(sources, canaries) {
  const found = scan(sources, canaries)
  if (found.length) throw new Error('Leak detected in ' + found.join(','))
}

async function send(port, { method = 'GET', path = '/', headers = {}, body } = {}) {
  const req = request({ host, port, agent: false, method, path, headers })
  const response = once(req, 'response')
  req.end(body)
  const [res] = await response
  let text = ''
  for await (const chunk of res) text += chunk
  return { status: res.statusCode, text, headers: JSON.stringify(res.rawHeaders) }
}

function record(sources, name, res) {
  sources[name + '.body'] = res.text
  sources[name + '.headers'] = res.headers
}

function controls() {
  const canary = 'SYNTHETIC-FIXTURE-' + randomUUID()
  const clean = {
    body: '{"state":"denied"}', headers: '["Content-Type","application/json"]', log: 'denied',
    stdout: 'succeeded', stderr: '', error: 'failed', stack: 'at send',
    notification: 'Vault locked', announcement: 'Setup required', crash: 'Process stopped',
    audit: '{"decision":"deny","status":"denied"}', temp: 'empty', journal: 'empty'
  }
  assert.deepEqual(scan(clean, [canary]), [])
  assert.doesNotThrow(() => assertClean(clean, [canary]))
  const seeds = {
    raw: canary,
    utf16: [...canary].join('\0') + '\0',
    escaped: [...Buffer.from(canary)].map(byte => '\\u00' + byte.toString(16)).join(''),
    lower: canary.toLowerCase(),
    upper: canary.toUpperCase(),
    base64: Buffer.from(canary).toString('base64'),
    base64url: Buffer.from(' ' + canary).toString('base64url'),
    hex: Buffer.from(canary).toString('hex'),
    percent: [...Buffer.from(canary)].map(byte => '%' + byte.toString(16).padStart(2, '0')).join(''),
    reversed: [...canary].reverse().join(''),
    reversedLower: [...canary.toLowerCase()].reverse().join(''),
    separated: canary.split('').join('.')
  }
  for (const channel of Object.keys(clean)) {
    for (const [name, seed] of Object.entries(seeds)) {
      const sources = { ...clean, [channel]: 'prefix ' + seed + ' suffix' }
      assert.ok(scan(sources, [canary]).some(item => item.startsWith(channel + ':')), name + ' missed in ' + channel)
      let redacted = false
      try {
        assertClean(sources, [canary])
      } catch (error) {
        redacted = error.message.startsWith('Leak detected in ' + channel + ':') &&
          scan({ message: error.message, stack: error.stack }, [canary]).length === 0
      }
      assert.ok(redacted, 'Expected a redacted failure')
    }
  }
}

async function mockApi() {
  const { startMockApi } = await import('../../fixtures/mock-api/server.mjs')
  const logs = []
  const api = await startMockApi(state => logs.push(state))
  const probe = 'SYNTHETIC-FIXTURE-' + randomUUID()
  const sources = {}
  const text = { 'Content-Type': 'text/plain' }
  const ok = await send(api.port, { method: 'POST', path: '/fixture/check', headers: { ...text, 'Content-Length': api.marker.length }, body: api.marker })
  assert.equal(ok.status, 200)
  record(sources, 'success', ok)
  const denials = [
    { method: 'POST', path: '/fixture/check', headers: { ...text, 'Content-Length': api.marker.length + 2 }, body: api.marker + '&x' },
    { method: 'POST', path: '/fixture/check?q=' + api.marker, headers: { ...text, 'Content-Length': api.marker.length }, body: api.marker },
    { method: 'POST', path: '/fixture/check', headers: { ...text, 'X-Fixture': api.marker, 'Content-Length': api.marker.length }, body: api.marker },
    { method: 'PUT', path: '/fixture/check', headers: { ...text, 'Content-Length': probe.length }, body: probe }
  ]
  for (const [index, input] of denials.entries()) {
    const res = await send(api.port, input)
    assert.equal(res.status, 403)
    record(sources, 'denial' + index, res)
  }
  await api.close()
  sources.log = logs.join('\n')
  assertClean(sources, [api.marker, probe])
  assert.ok(sources.log === 'succeeded\ndenied\ndenied\ndenied\ndenied')
}

async function demoSite() {
  const { startDemoSite } = await import('../../fixtures/demo-site/server.mjs')
  const logs = []
  const site = await startDemoSite(state => logs.push(state))
  const origin = 'http://' + host + ':' + site.port
  const sources = {}
  const form = await send(site.port, { path: '/' })
  assert.equal(form.status, 200)
  assert.equal(form.text.split(site.marker).length, 2)
  assert.ok(form.text.includes('value="' + site.marker + '" readonly'))
  assert.ok(scan({ form: form.text }, [site.marker]).includes('form:raw'))
  sources['form.body'] = form.text.replace('name="tax_id" value="' + site.marker + '" readonly', '')
  sources['form.headers'] = form.headers
  const form2 = { 'Content-Type': 'application/x-www-form-urlencoded', Origin: origin }
  const ok = await send(site.port, { method: 'POST', path: '/submit', headers: { ...form2, 'Content-Length': site.body.length }, body: site.body })
  assert.equal(ok.status, 200)
  record(sources, 'success', ok)
  const denials = [
    { method: 'POST', path: '/submit', headers: { ...form2, Origin: 'http://fixture.invalid', 'Content-Length': site.body.length }, body: site.body },
    { method: 'POST', path: '/submit', headers: { ...form2, 'Content-Length': site.body.length + 2 }, body: site.body + '&x' },
    { method: 'GET', path: '/?q=' + site.marker },
    { method: 'POST', path: '/other', headers: { ...form2, 'Content-Length': site.body.length }, body: site.body }
  ]
  for (const [index, input] of denials.entries()) {
    const res = await send(site.port, input)
    assert.equal(res.status, 403)
    record(sources, 'denial' + index, res)
  }
  await site.close()
  sources.log = logs.join('\n')
  assertClean(sources, [site.marker])
  assert.ok(sources.log === 'succeeded\ndenied\ndenied\ndenied\ndenied')
}

async function stoppedFixture() {
  const { startMockApi } = await import('../../fixtures/mock-api/server.mjs')
  const api = await startMockApi(() => {})
  const marker = api.marker
  const port = api.port
  await api.close()
  const failure = await send(port, { method: 'POST', path: '/fixture/check', headers: { 'Content-Type': 'text/plain', 'Content-Length': marker.length }, body: marker }).then(() => null, error => error)
  assert.ok(failure?.code === 'ECONNREFUSED')
  assertClean({ message: failure.message, stack: failure.stack, code: failure.code }, [marker])
}

const probes = { controls, mockApi, demoSite, stoppedFixture }
if (process.argv.length === 3) {
  const name = process.argv[2]
  if (!Object.hasOwn(probes, name)) process.exit(1)
  try {
    await probes[name]()
    process.stdout.write('passed\n')
  } catch {
    process.exit(1)
  }
} else {
  for (const name of Object.keys(probes)) {
    test(name + ' rejects leaks without exposing captured output', () => {
      const result = spawnSync(process.execPath, [import.meta.filename, name], { encoding: 'utf8', timeout: 10000 })
      assert.ok(result.status === 0 && result.stdout === 'passed\n' && result.stderr === '', 'Leakage probe failed')
    })
  }
  for (const fixture of ['demo-site', 'mock-api']) {
    test(fixture + ' prints only the success state', () => {
      const result = spawnSync(process.execPath, ['fixtures/' + fixture + '/server.mjs'], { encoding: 'utf8', timeout: 5000 })
      assert.ok(result.status === 0 && result.stdout === 'succeeded\n' && result.stderr === '', 'Unexpected fixture output')
    })
  }
}
