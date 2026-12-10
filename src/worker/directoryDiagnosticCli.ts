import { execFileSync } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { runDirectoryDiagnostic } from './directoryDiagnostic'

try {
  const output = process.argv[2]
  if (!output) throw new Error('missing_output')
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const input = process.env.DIRECTORY_DIAGNOSTIC_PRIOR
  let prior: unknown
  if (input) {
    if ((await stat(input)).size > 16 * 1024 * 1024) throw new Error('invalid_prior_size')
    prior = JSON.parse(await readFile(input, 'utf8'))
  }
  const ids = process.env.DIRECTORY_DIAGNOSTIC_IDS?.split(',').map(id => id.trim()).filter(Boolean)
  const result = await runDirectoryDiagnostic({ sha, output, ids, prior })
  if (result.status !== 'completed') process.exitCode = 1
} catch {
  process.stderr.write('Directory diagnostic could not start or write its artifacts.\n')
  process.exitCode = 1
}
