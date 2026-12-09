import { writeFileSync } from 'node:fs'
import { probeWorkdayFirstPages } from './workdayFirstPageProbe'

const [outputPath, sourcesArg, intervalArg] = process.argv.slice(2)
try {
  if (!outputPath || !sourcesArg || !intervalArg) throw new Error('Missing probe arguments')
  const intervalMs = Number(intervalArg)
  const report = await probeWorkdayFirstPages({
    sourceIds: sourcesArg.split(',').map(value => value.trim()),
    intervalMs,
  })
  writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
} catch {
  process.stderr.write('Workday first-page probe failed validation or execution.\n')
  process.exitCode = 1
}
