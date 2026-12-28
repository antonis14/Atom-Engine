import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
const suites = [
  'regression',
  'components',
  'evolution',
  'features',
  'protocol',
  'integration',
  'animation',
  'camera',
  'navigation',
  'pixels',
  'playthrough',
  'release',
  'screen',
]
if (existsSync('clang-wasm-0.3.0.zip')) suites.push('native')
else console.log('SKIP native • npm run toolchain para incluir a compilação de scripts C++')
const failures = []
for (const suite of suites) {
  console.log('TEST', suite)
  const run = spawnSync(process.execPath, ['tests/' + suite + '.mjs'], { stdio: 'inherit' })
  if (run.status !== 0) failures.push(suite)
}
console.log('Suítes aprovadas', suites.length - failures.length, '/', suites.length)
if (failures.length) throw Error('Falhas em ' + failures.join(', '))
