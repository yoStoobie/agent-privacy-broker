import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const hooks = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], { encoding: 'utf8' }).trim()
const file = join(hooks, 'pre-commit')
const scanner = join(hooks, 'apb-source-check.mjs')
const source = readFileSync(new URL('./source-check.mjs', import.meta.url), 'utf8')
const script = '#!/bin/sh\nexec node "$(dirname "$0")/apb-source-check.mjs" --staged\n'
for (const [path, content] of [[file, script], [scanner, source]]) {
  if (existsSync(path) && (!lstatSync(path).isFile() || readFileSync(path, 'utf8') !== content)) {
    throw new Error('Existing hook or scanner preserved. Review and chain the staged check manually.')
  }
}
if (!existsSync(scanner)) writeFileSync(scanner, source, { flag: 'wx', mode: 0o644 })
if (!existsSync(file)) writeFileSync(file, script, { flag: 'wx', mode: 0o755 })
chmodSync(file, 0o755)
