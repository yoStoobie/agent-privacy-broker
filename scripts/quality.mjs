import { execFileSync } from 'node:child_process'

execFileSync(process.execPath, [
  '--test', '--experimental-test-coverage', '--test-coverage-lines=80',
  '--test-coverage-include=scripts/source-check.mjs', '--test-coverage-include=scripts/dependency-check.mjs',
  'tests/quality/*.test.mjs',
], { stdio: 'inherit' })
