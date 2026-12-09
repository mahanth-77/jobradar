import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { canonicalTargets } from './careerRecon/targets'
import { auditTargets } from './careerRecon/batch'

try {
  const directory = process.argv[2]
  if (!directory || process.argv.length !== 3) throw new Error('Expected a new output directory')
  // Exclusive creation prevents accidental writes to an existing publication directory.
  await mkdir(directory, { mode: 0o700 })
  const report = await auditTargets(canonicalTargets())
  const summary = [
    '# Career page reconnaissance', '', `Companies audited: ${report.total}`,
    `HTTP 2xx responses: ${report.successfulResponses}`, '',
    ...Object.entries(report.counts).map(([key, count]) => `- ${key}: ${count}`), '',
    '## Most frequent provider signals', '',
    ...Object.entries(report.providerCounts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([key, count]) => `- ${key}: ${count}`), '',
    '## Adapter opportunities without attributed registry coverage', '',
    ...report.backlog.slice(0, 10).map(row => `- ${row.adapter}: ${row.companies} companies, ${row.strongSignals} stronger signals. ${row.nextStep}.`),
    '', '## Individual opportunities', '',
    ...report.individualOpportunities.slice(0, 10).map(row => `- ${row.companyId}: ${row.classification}. ${row.nextStep}.`),
    '', 'Signals require verification before enabling production ingestion.', '',
  ].join('\n')
  await Promise.all([
    writeFile(join(directory, 'recon.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 }),
    writeFile(join(directory, 'summary.md'), summary, { flag: 'wx', mode: 0o600 }),
  ])
} catch {
  process.stderr.write('Career reconnaissance failed. Check the output directory and runtime.\n')
  process.exitCode = 1
}
