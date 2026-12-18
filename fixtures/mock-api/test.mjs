import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { request } from 'node:http'
import { connect } from 'node:net'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import examples from '../../schemas/v1/examples.json' with { type: 'json' }
import { startMockApi } from './server.mjs'

test('standalone rehearsal exits after printing only the status', () => {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL('server.mjs', import.meta.url))], {
    encoding: 'utf8', timeout: 5000
  })
  assert.ok(result.status === 0 && result.stdout.trim() === 'succeeded' && !result.stderr)
})

test('only the fixed local request succeeds without echoing data', async t => {
  const logs = []
  const api = await startMockApi(state => logs.push(state))
  t.after(() => api.close())
  const peer = { host: '127.0.0.1', port: api.port }
  const canary = 'SYNTHETIC-FIXTURE-' + randomUUID()
  const success = examples.status.find(item => item.state === 'succeeded')
  const denial = examples.status.find(item => item.state === 'denied')
  assert.equal(api.address, '127.0.0.1')
  assert.ok(api.port > 0 && api.marker !== canary && api.marker.length === canary.length)

  async function check({ method = 'POST', path = '/fixture/check', headers, body = api.marker }, allowed = false) {
    const req = request({
      ...peer, method, path, agent: false,
      headers: { 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(body), ...headers }
    })
    const response = once(req, 'response')
    req.end(body)
    const [res] = await response
    let text = ''
    for await (const chunk of res) text += chunk
    assert.equal(res.statusCode, allowed ? 200 : 403)
    assert.equal(res.headers['x-content-type-options'], 'nosniff')
    assert.ok(text === JSON.stringify(allowed ? success : denial), 'unexpected receipt')
    assert.ok(![canary, api.marker].some(value => JSON.stringify(res.headers).includes(value)), 'header reflection')
  }

  await check({}, true)
  const rejected = [
    { body: '' },
    { body: canary },
    { body: api.marker + '&extra=1' },
    { body: canary.repeat(256) },
    { method: 'PUT' },
    { path: '/fixture/check?extra=' + canary },
    { path: '/other' },
    { headers: { Host: 'fixture.invalid' } },
    { headers: { Origin: 'https://fixture.invalid' } },
    { headers: { 'Content-Type': 'application/json' } },
    { headers: { 'X-Forwarded-Host': canary } },
    { headers: { 'X-Fixture': canary } }
  ]
  for (const input of rejected) await check(input)
  assert.ok(logs.length === rejected.length + 1 && logs[0] === 'succeeded' &&
    logs.slice(1).every(state => state === 'denied'), 'unexpected log content')

  const malformed = connect(peer)
  let reflected = false
  malformed.on('data', () => { reflected = true })
  const closed = once(malformed, 'close')
  malformed.end('INVALID ' + canary + '\r\n\r\n')
  await closed
  assert.ok(!reflected && logs.length === rejected.length + 1)
})

test('shutdown also closes idle connections and blocks new ones', async () => {
  const api = await startMockApi(() => {})
  const peer = { host: '127.0.0.1', port: api.port }
  const socket = connect(peer)
  await once(socket, 'connect')
  const errors = []
  socket.on('error', error => errors.push(error.code))
  const closed = new Promise(resolve => socket.once('close', resolve))
  await api.close()
  const hadError = await closed
  assert.deepEqual(errors, hadError ? ['ECONNRESET'] : [])
  await assert.rejects(once(connect(peer), 'connect'), { code: 'ECONNREFUSED' })
})
