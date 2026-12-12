import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { canonicalTargets } from './careerRecon/targets'
import { reportUrl } from './careerRecon/evidence'
import { safeUrl } from './careerRecon/transport'
import { extractDirectory, selectDirectoryJobs } from './directoryExtraction/run'

const budget = 8 * 60_000
const notice = 'Diagnostic evidence from directory extraction. No jobs were published.'
const safeReasons = new Set(('dns_failure connection_reset connection_failure tls_failure network_error timeout cancelled unsafe_dns unsafe_url host_rate_limited invalid_url unsafe_career_query redirect_limit_or_missing_location redirect_loop career_http_status career_restriction_marker retry_after deferred_after_recent_failure upstream_restricted upstream_http_status response_truncated unexpected_content_type restriction_marker no_documented_board no_supported_public_board_contract_from_observed_url ambiguous_board_evidence board_ownership_review_required conflicting_employer_board_claims successfactors_listing_unavailable successfactors_detail_unavailable successfactors_invalid_listing_contract successfactors_invalid_job_identity_or_application successfactors_detail_budget successfactors_verification_budget successfactors_index_limit successfactors_india_scope_verified duplicate_listing_id duplicate_listing_id_within_page overlapping_listing_pages page_limit explicit_empty_scope explicit_empty_board empty_board listing_http_status invalid_listing_contract pagination_contract_satisfied single_response_contract_satisfied').split(' '))
const reasonCode = (reason?: string) => reason && (safeReasons.has(reason) || /^http_\d{3}$/.test(reason)
  ? reason : 'other_verification_outcome')

export async function runDirectoryDiagnostic(options: {
  output: string; sha: string; ids?: string[]; prior?: unknown; timeoutMs?: number
}, extract = extractDirectory) {
  const timestamp = new Date().toISOString()
  if (!/^[0-9a-f]{40}$/.test(options.sha)) throw new Error('invalid_commit')
  const targets = canonicalTargets()
  const ids = options.ids && new Set(options.ids)
  if (ids && (!ids.size || ids.size > 25 || [...ids].some(id => !targets.some(target => target.id === id)))) {
    throw new Error('invalid_target_subset')
  }
  const selected = targets.filter(target => !ids || ids.has(target.id))
  const candidates = selected.filter(target => !target.registrySources.length)
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  let result: Awaited<ReturnType<typeof extractDirectory>> | undefined
  let status = 'completed'
  try {
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort()
        reject(new Error('diagnostic_timeout'))
      }, Math.min(budget, options.timeoutMs ?? budget))
    })
    result = await Promise.race([expired, extract(candidates, [], {
      timestamp, signal: controller.signal, diagnostic: true, priorReports: [options.prior],
    })])
  } catch {
    status = controller.signal.aborted ? 'timed_out' : 'failed'
  } finally {
    clearTimeout(timer)
    controller.abort()
  }

  const jobs = selectDirectoryJobs(result?.jobs ?? [], [])
  const directoryExtraction = (result?.companies ?? []).map(row => {
    const { id, strategy, status, platform, listingScope, listingIndexComplete, totalRequisitions, listingPagesVerified,
      detailsAttempted, detailsVerified, pendingDetails, lastAttemptedAt, lastAttemptRestricted, paginationVerified, listings } = row
    // The extractor generates the cursor from validated numeric requisitions.
    const progress = row.successFactorsProgress
    const successFactorsProgress = progress && /^[a-f0-9]{64}$/.test(progress.fingerprint) &&
      Number.isInteger(progress.cursor) && progress.cursor >= 0 && progress.cursor < 500 &&
      progress.verifiedIds.length <= 500 && progress.verifiedIds.every(id => /^[1-9]\d{0,15}$/.test(id))
      ? { fingerprint: progress.fingerprint, cursor: progress.cursor, verifiedIds: progress.verifiedIds } : undefined
    const target = candidates.find(candidate => candidate.id === id)
    let careerPage: string | undefined
    try { if (target) careerPage = reportUrl(safeUrl(target.url)) } catch { /* Omit unsafe URLs. */ }
    const repeated = row.failure?.duplicate
    const duplicate = repeated && /^[1-9]\d{0,15}$/.test(repeated.requisitionId) &&
      [repeated.firstOffset, repeated.repeatedOffset, repeated.firstRow, repeated.repeatedRow]
        .every(value => Number.isSafeInteger(value) && value >= 0 && value <= 500)
      ? { requisitionId: repeated.requisitionId, firstOffset: repeated.firstOffset, repeatedOffset: repeated.repeatedOffset,
        firstRow: repeated.firstRow, repeatedRow: repeated.repeatedRow } : undefined
    const failure = row.failure && { phase: row.failure.phase, reason: reasonCode(row.failure.reason),
      status: row.failure.status, duplicate }
    return { id, strategy, status, platform, careerPage, listingScope, listingIndexComplete, totalRequisitions,
      listingPagesVerified, detailsAttempted, detailsVerified, pendingDetails, successFactorsProgress, lastAttemptedAt,
      lastAttemptRestricted, paginationVerified, listings, failure, reason: reasonCode(row.reason),
      diagnosticAts: row.diagnosticAts, publishable: jobs.filter(job => job.sourceId === row.sourceId).length }
  })
  const attempted = directoryExtraction.filter(row => row.lastAttemptedAt === timestamp).map(row => row.id)
  const skipped = targets.filter(target => !candidates.includes(target)).map(target => ({
    id: target.id, reason: !selected.includes(target) ? 'outside_subset' : 'registered_connector',
  })).concat(directoryExtraction.filter(row => row.reason === 'deferred_after_recent_failure')
    .map(row => ({ id: row.id, reason: 'deferred_after_recent_failure' })))
  const failures: Record<string, number> = {}
  for (const row of directoryExtraction) {
    const reason = row.failure?.reason ?? (['blocked', 'temporarily_unavailable', 'failed', 'incomplete', 'unsupported', 'manual_review'].includes(row.status)
      ? row.reason ?? row.status : undefined)
    if (reason) failures[reason] = (failures[reason] ?? 0) + 1
  }
  const artifact = { notice, commit: options.sha, timestamp, status, attempted, skipped,
    unknownAttempts: result ? [] : candidates.map(target => target.id),
    verifiedJobs: jobs.length, uniqueEmployers: directoryExtraction.filter(row => row.publishable > 0).length,
    failures, directoryExtraction }
  await mkdir(options.output, { recursive: true })
  await writeFile(join(options.output, 'diagnostic.json'), JSON.stringify(artifact, null, 2) + '\n', { mode: 0o600 })
  await writeFile(join(options.output, 'summary.md'), [
    '# Directory diagnostic', '', notice, '', `Commit ${artifact.commit} · ${timestamp}`, '',
    `Run status **${status}**`, `Attempted ${attempted.length} · Skipped ${skipped.length} · Unknown ${artifact.unknownAttempts.length}`,
    `Verified jobs ${artifact.verifiedJobs} · Employers with verified jobs ${artifact.uniqueEmployers}`, '',
    ...Object.entries(failures).map(([reason, count]) => `- ${reason} — ${count}`), '',
  ].join('\n'), { mode: 0o600 })
  return artifact
}
