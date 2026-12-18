import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import examples from '../../schemas/v1/examples.json' with { type: 'json' }

const host = '127.0.0.1'
const formPath = '/'
const submitPath = '/submit'
const success = examples.status.find(item => item.state === 'succeeded')
const denial = examples.status.find(item => item.state === 'denied')
const csp = "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"

export async function startDemoSite(log) {
  const marker = 'SYNTHETIC-FIXTURE-' + randomUUID()
  const body = Buffer.from('form=SYNTHETIC-TAX-FORM&taxpayer=FICTIONAL-PERSON&tax_id=' + marker)
  const page = Buffer.from(
    '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Synthetic tax form</title></head><body>\n' +
    '<h1>FICTIONAL synthetic tax form</h1>\n<p>Demonstration only. Not a real form. Contains no real data.</p>\n' +
    '<form method="post" action="' + submitPath + '" enctype="application/x-www-form-urlencoded">\n' +
    '<input type="hidden" name="form" value="SYNTHETIC-TAX-FORM">\n' +
    '<p><label>Taxpayer <input name="taxpayer" value="FICTIONAL-PERSON" readonly></label></p>\n' +
    '<p><label>Tax ID <input name="tax_id" value="' + marker + '" readonly></label></p>\n' +
    '<p><button type="submit">Submit synthetic form</button></p>\n</form>\n</body></html>\n')
  const server = createServer({ maxHeaderSize: 2048, requestTimeout: 3000, headersTimeout: 3000 }, (req, res) => {
    const origin = 'http://' + host + ':' + port
    const secure = {
      'Cache-Control': 'no-store',
      'Content-Security-Policy': csp,
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      Connection: 'close'
    }

    function reply(receipt) {
      log(receipt.state)
      res.writeHead(receipt === success ? 200 : 403, { ...secure, 'Content-Type': 'application/json' })
      res.end(JSON.stringify(receipt))
    }

    const validHeaders = req.headers.host === host + ':' + port &&
      !req.headers['transfer-encoding'] && !req.headers.expect &&
      Object.entries(req.headersDistinct).every(([name, values]) => values.length === 1 &&
        name !== 'forwarded' && !name.startsWith('x-forwarded-') &&
        name !== 'authorization' && name !== 'proxy-authorization' && name !== 'cookie')
    if (req.method === 'GET' && req.url === formPath && validHeaders &&
        (req.headers.origin === undefined || req.headers.origin === origin) &&
        (req.headers['content-length'] ?? '0') === '0') {
      res.writeHead(200, { ...secure, 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': page.length })
      res.end(page)
      return
    }
    if (req.method !== 'POST' || req.url !== submitPath || !validHeaders ||
        req.headers.origin !== origin ||
        req.headers['content-type'] !== 'application/x-www-form-urlencoded' ||
        req.headers['content-length'] !== String(body.length)) {
      reply(denial)
      return
    }

    let offset = 0
    let matches = true
    req.on('data', chunk => {
      matches &&= chunk.equals(body.subarray(offset, offset + chunk.length))
      offset += chunk.length
    })
    req.on('end', () => reply(matches && offset === body.length ? success : denial))
  })
  server.on('clientError', (_, socket) => socket.destroy())
  server.setTimeout(3000, socket => socket.destroy())
  server.listen(0, host)
  await once(server, 'listening')
  const { address, port } = server.address()
  return {
    address,
    port,
    marker,
    body: body.toString(),
    async close() {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
  }
}

if (import.meta.main) {
  const site = await startDemoSite(console.log)
  try {
    async function send(options, payload) {
      const req = request({ host, port: site.port, agent: false, ...options })
      const response = once(req, 'response')
      req.end(payload)
      const [res] = await response
      res.resume()
      await once(res, 'end')
      return res.statusCode
    }
    const origin = 'http://' + host + ':' + site.port
    const shown = await send({ method: 'GET', path: '/' })
    const sent = await send({
      method: 'POST', path: '/submit',
      headers: { Origin: origin, 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': site.body.length }
    }, site.body)
    if (shown !== 200 || sent !== 200) process.exitCode = 1
  } finally {
    await site.close()
  }
}
