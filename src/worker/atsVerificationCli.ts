import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { canonicalTargets } from './careerRecon/targets'
import { verifyTargets } from './atsVerification/verify'

try {
  const directory = process.argv[2]
  if (!directory || process.argv.length !== 3) throw new Error('Expected a new output directory')
  await mkdir(directory, { mode: 0o700 })
  const controller = new AbortController()
  const cancel = () => controller.abort()
  process.once('SIGINT', cancel)
  process.once('SIGTERM', cancel)
  const report = await verifyTargets(canonicalTargets(), { signal: controller.signal })
  process.removeListener('SIGINT', cancel)
  process.removeListener('SIGTERM', cancel)
  const summary = [
    '# Public ATS listing verification', '', `Companies evaluated: ${report.total}`, '',
    ...Object.entries(report.counts).map(([state, count]) => `- ${state}: ${count}`), '',
    '## Provider milestones', '',
    ...report.providerSummary.map(row =>
      `- ${row.provider}: ${row.detected} detected, ${row.accessible} accessible, ${row.listingsVerified} listings verified, ${row.paginationVerified} pagination verified, ${row.completeReviewCandidates} complete uncovered candidates`),
    '', '## Complete results without an enabled canonical source', '',
    ...report.reviewCandidates.map(row => `- ${row.id} · ${row.adapter} · ${row.state} · ${row.uniqueListings} unique listings`),
    ...(report.reviewCandidates.length ? [] : ['No complete candidates in this run.']),
    '', 'Confirm company ownership and production coverage before enabling a source.', '',
  ].join('\n')
  await Promise.all([
    writeFile(join(directory, 'verification.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 }),
    writeFile(join(directory, 'summary.md'), summary, { flag: 'wx', mode: 0o600 }),
  ])
  if (controller.signal.aborted) process.exitCode = 130
} catch {
  process.stderr.write('Public ATS verification failed. Check the output directory and runtime.\n')
  process.exitCode = 1
}
