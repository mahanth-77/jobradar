import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { expect, it } from 'vitest'
import { EMPLOYER_SOURCE_REGISTRY } from '../services/registry/sourceRegistry'

it.each([['SIGINT', 130], ['SIGTERM', 143]] as const)(
  'logs the last completed-source count and writes no summary on %s',
  async (signal, exitCode) => {
    const directory = mkdtempSync(join(tmpdir(), 'jobradar-observation-test-'))
    const summary = join(directory, 'summary.json')
    const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `
      process.argv[2] = process.argv[1]
      setInterval(() => {}, 60_000)
      let first = true
      globalThis.fetch = () => {
        if (first) {
          first = false
          return Promise.resolve(Response.json({ total: 0, jobPostings: [] }))
        }
        return new Promise(() => {})
      }
      await import('./src/worker/measureWorkdayCli.ts')
    `, summary], {
      env: { ...process.env, GITHUB_SHA: 'a'.repeat(40) },
      timeout: 10_000,
      killSignal: 'SIGKILL',
    })
    const closed = once(child, 'close')
    const lines = createInterface({ input: child.stdout })
    const messages: string[] = []
    const total = EMPLOYER_SOURCE_REGISTRY.filter(source => source.verifiedWorking && source.platform === 'workday').length
    lines.on('line', line => {
      messages.push(line)
      if (line.startsWith('[Workday observation] in progress') && line.includes(`1/${total} sources completed`)) child.kill(signal)
    })

    try {
      expect(await closed).toEqual([exitCode, null])
      expect(messages).toEqual([
        '[Workday observation] started | stage=preflight | source count pending',
        `[Workday observation] in progress | stage=collecting | 0/${total} sources completed`,
        `[Workday observation] in progress | stage=collecting | 1/${total} sources completed`,
        `[Workday observation] interrupted (${signal}) | stage=collecting | 1/${total} sources completed`,
      ])
      expect(existsSync(summary)).toBe(false)
    } finally {
      lines.close()
      rmSync(directory, { force: true, recursive: true })
    }
  }
)
