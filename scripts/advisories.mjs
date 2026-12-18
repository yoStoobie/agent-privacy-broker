import { readFileSync } from 'node:fs'
import { check, publicPins } from './dependency-check.mjs'

check()
const pins = publicPins()
const { packageManager } = JSON.parse(readFileSync('package.json', 'utf8'))
pins.push({ ecosystem: 'npm', name: 'pnpm', version: packageManager.split('@')[1].split('+')[0] })
const queries = pins.map(({ name, ecosystem, version }) => ({ package: { name, ecosystem }, version }))
const response = await fetch('https://api.osv.dev/v1/querybatch', {
  method: 'POST',
  redirect: 'error',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ queries }),
  signal: AbortSignal.timeout(45000),
})
if (!response.ok) throw new Error('OSV unavailable')
const { results } = await response.json()
if (!Array.isArray(results) || results.length !== pins.length) throw new Error('Incomplete OSV coverage')
for (const [index, result] of results.entries()) {
  if (!result || result.next_page_token || result.vulns?.length) {
    throw new Error('Advisory review required for ' + pins[index].name + '@' + pins[index].version)
  }
}
console.log('OSV returned no matches for ' + pins.length + ' public package versions')
