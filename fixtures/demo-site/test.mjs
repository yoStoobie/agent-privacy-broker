import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { request } from 'node:http'
import { connect } from 'node:net'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import examples from '../../schemas/v1/examples.json' with { type: 'json' }
import { startDemoSite } from './server.mjs'

const success = examples.status.find(item => item.state === 'succeeded')
const denial = examples.status.find(item => item.state === 'denied')

test('standalone rehearsal exits after printing only the status', () => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('server.mjs', import.meta.url))], {
    encoding: 'utf8', timeout: 5000
  })
  assert.ok(result.status === 0 && result.stdout.trim() === 'succeeded' && !result.stderr)
})

test('serves a fictional read-only form and accepts only the fixed submission', async t => {
  const logs = []
  const site = await startDemoSite(state => logs.push(state))
  t.after(() => site.close())
  const peer = { host: '127.0.0.1', port: site.port }
  const origin = 'http://127.0.0.1:' + site.port
  const canary = 'SYNTHETIC-FIXTURE-' + randomUUID()
  assert.equal(site.address, '127.0.0.1')
  assert.ok(site.port > 0 && site.marker !== canary && site.marker.length === canary.length)

  async function send({ method = 'GET', path = '/', headers = {}, body }) {
    const req = request({ ...peer, method, path, agent: false, headers })
    const response = once(req, 'response')
    req.end(body)
    const [res] = await response
    let text = ''
    for await (const chunk of res) text += chunk
    assert.ok(![canary, site.marker].some(value => JSON.stringify(res.headers).includes(value)), 'header reflection')
    return { res, text }
  }

  const post = ({ body = site.body, headers, ...rest } = {}) => send({
    method: 'POST', path: '/submit', body, ...rest,
    headers: {
      Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded',
      'Content-Length': Buffer.byteLength(body), ...headers
    }
  })

  const page = await send({})
  assert.equal(page.res.statusCode, 200)
  assert.equal(page.res.headers['referrer-policy'], 'same-origin')
  assert.match(page.res.headers['content-type'], /^text\/html/)
  assert.equal(page.res.headers['content-security-policy'],
    "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
  assert.ok(page.text.includes('FICTIONAL') && page.text.includes(site.marker) && !page.text.includes(canary))
  assert.ok(!/<script|\son\w+=|javascript:|https?:\/\/(?!127\.0\.0\.1)/i.test(page.text), 'active or remote content')
  const fields = [...page.text.matchAll(/<input (?:type="hidden" )?name="(\w+)" value="([^"]+)"( readonly)?>/g)]
  assert.equal(fields.length, 3)
  assert.ok(fields.slice(1).every(field => field[3]))
  const submission = new URLSearchParams(fields.map(([, name, value]) => [name, value])).toString()
  assert.equal(logs.length, 0)

  const ok = await post({ body: submission })
  assert.equal(ok.res.statusCode, 200)
  assert.ok(ok.text === JSON.stringify(success), 'unexpected receipt')

  const rejected = [
    { body: '' },
    { body: canary },
    { body: 'form=SYNTHETIC-TAX-FORM&taxpayer=FICTIONAL-PERSON&tax_id=' + canary },
    { body: 'form=SYNTHETIC-TAX-FORM&tax_id=' + site.marker + '&taxpayer=FICTIONAL-PERSON' },
    { body: site.body + '&extra=' + canary },
    { body: 'alternate=' + canary + '&' + site.body },
    { body: canary.repeat(256) },
    { method: 'PUT' },
    { method: 'DELETE' },
    { path: '/submit?extra=' + canary },
    { path: '/submit/' },
    { path: '/other' },
    { headers: { Host: 'fixture.invalid' } },
    ...['Forwarded', 'X-Forwarded-Host', 'Authorization', 'Proxy-Authorization', 'Cookie'].map(name => ({ headers: { [name]: canary } })),
    { headers: { Host: 'localhost:' + site.port } },
    { headers: { Origin: 'https://fixture.invalid' } },
    { headers: { Origin: 'http://localhost:' + site.port } },
    { headers: { Origin: 'null' } },
    { headers: { 'Content-Type': 'application/json' } },
    { headers: { 'Content-Type': 'text/plain' } }
  ]
  for (const input of rejected) {
    const result = await post(input)
    assert.equal(result.res.statusCode, 403)
    assert.ok(result.text === JSON.stringify(denial), 'unexpected receipt')
    assert.ok(!result.text.includes(canary) && !result.text.includes(site.marker), 'reflection')
  }

  const wrongRequests = [
    { method: 'POST', path: '/submit', body: site.body, headers: {
      'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': site.body.length
    } },
    { method: 'POST', path: '/' }, { method: 'HEAD', path: '/' }, { path: '/submit' },
    { path: '/?x=' + canary }, { headers: { Host: 'fixture.invalid' } },
    { headers: { Origin: 'https://fixture.invalid' } },
    { headers: { 'Content-Length': 1 }, body: 'x' }
  ]
  for (const wrong of wrongRequests) {
    const result = await send(wrong)
    assert.equal(result.res.statusCode, 403)
    assert.ok(result.text === JSON.stringify(denial) || wrong.method === 'HEAD', 'unexpected receipt')
  }

  assert.ok(logs.length === rejected.length + wrongRequests.length + 1 && logs[0] === 'succeeded' && logs.slice(1).every(state => state === 'denied'),
    'unexpected log content')
  assert.ok(!logs.join('').includes(canary) && !logs.join('').includes(site.marker), 'log leak')

  const before = logs.length
  const malformed = connect(peer)
  let reflected = false
  malformed.on('data', () => { reflected = true })
  const closed = once(malformed, 'close')
  malformed.end('INVALID ' + canary + '\r\n\r\n')
  await closed
  assert.ok(!reflected && logs.length === before)
})

test('shutdown also closes idle connections and blocks new ones', async () => {
  const site = await startDemoSite(() => {})
  const peer = { host: '127.0.0.1', port: site.port }
  const socket = connect(peer)
  await once(socket, 'connect')
  const errors = []
  socket.on('error', error => errors.push(error.code))
  const closed = new Promise(resolve => socket.once('close', resolve))
  await site.close()
  const hadError = await closed
  assert.deepEqual(errors, hadError ? ['ECONNRESET'] : [])
  await assert.rejects(once(connect(peer), 'connect'), { code: 'ECONNREFUSED' })
})
