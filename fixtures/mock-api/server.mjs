import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import examples from '../../schemas/v1/examples.json' with { type: 'json' }

const host = '127.0.0.1'
const path = '/fixture/check'
const headers = new Set(['host', 'connection', 'content-type', 'content-length'])
const success = examples.status.find(item => item.state === 'succeeded')
const denial = examples.status.find(item => item.state === 'denied')

export async function startMockApi(log) {
  const marker = Buffer.from('SYNTHETIC-FIXTURE-' + randomUUID())
  const server = createServer({ maxHeaderSize: 2048, requestTimeout: 3000, headersTimeout: 3000 }, (req, res) => {
    function reply(receipt) {
      log(receipt.state)
      res.writeHead(receipt === success ? 200 : 403, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        Connection: 'close'
      })
      res.end(JSON.stringify(receipt))
    }

    if (req.method !== 'POST' || req.url !== path ||
        req.headers.host !== host + ':' + port ||
        req.headers['content-type'] !== 'text/plain' ||
        req.headers['content-length'] !== String(marker.length) ||
        Object.entries(req.headersDistinct).some(([key, values]) => !headers.has(key) || values.length !== 1)) {
      reply(denial)
      return
    }

    let offset = 0
    let matches = true
    req.on('data', chunk => {
      matches &&= chunk.equals(marker.subarray(offset, offset + chunk.length))
      offset += chunk.length
    })
    req.on('end', () => reply(matches && offset === marker.length ? success : denial))
  })
  server.on('clientError', (_, socket) => socket.destroy())
  server.setTimeout(3000, socket => socket.destroy())
  server.listen(0, host)
  await once(server, 'listening')
  const { address, port } = server.address()
  return {
    address,
    port,
    marker: marker.toString(),
    async close() {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
  }
}

if (import.meta.main) {
  const api = await startMockApi(console.log)
  try {
    const req = request({
      host, port: api.port, agent: false, method: 'POST', path,
      headers: { 'Content-Type': 'text/plain', 'Content-Length': api.marker.length }
    })
    const response = once(req, 'response')
    req.end(api.marker)
    const [res] = await response
    res.resume()
    await once(res, 'end')
    if (res.statusCode !== 200) process.exitCode = 1
  } finally {
    await api.close()
  }
}
