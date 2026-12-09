import { writeFileSync, writeSync } from 'node:fs'
import { measureWorkday, parseWorkdayCanaryOptions } from './measureWorkday'

let stage = 'preflight'
let progress = 'source count pending'

function log(status: string) {
  writeSync(1, `[Workday observation] ${status} | stage=${stage} | ${progress}\n`)
}

for (const [signal, exitCode] of [['SIGINT', 130], ['SIGTERM', 143]] as const) {
  process.once(signal, () => {
    log(`interrupted (${signal})`)
    process.exit(exitCode)
  })
}

log('started')
try {
  const experiment = process.argv.length === 3 ? undefined : parseWorkdayCanaryOptions(
    process.argv[3] ?? '', process.argv[4] ?? '', process.argv[5] ?? ''
  )
  const report = await measureWorkday(process.env.GITHUB_SHA ?? '', (nextStage, completed, total) => {
    stage = nextStage
    progress = `${completed}/${total} sources completed`
    log('in progress')
  }, experiment)
  stage = 'writing summary'
  log('in progress')
  writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  log('summary ready for artifact upload')
} catch {
  log('failed')
  process.exitCode = 1
}
