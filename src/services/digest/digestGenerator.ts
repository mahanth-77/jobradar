import type { JobListing } from '../../types/job'
import type { DiscoverySyncReport } from '../connectors/discoveryEngine'
import type { DailyDigest, JobDigestItem, DigestSourceSummary, DirectoryHealthSummary } from '../../types/digest'
import { getStrictEligibilityLabel, isIndiaEligible } from '../verification/eligibilityClassifier'

const MAX_MARKDOWN_ITEMS_PER_SECTION = 100
const MAX_MARKDOWN_TEXT_LENGTH = 500

function boundedText(value: string, maxLength = MAX_MARKDOWN_TEXT_LENGTH): string {
  const normalized = String(value ?? '').replace(/\s+/g, ' ').trim()
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength - 1)}…` : normalized
}

export function toJobDigestItem(job: JobListing, extra?: { changeSummary?: string; closureEvidence?: string }): JobDigestItem {
  return {
    id: job.id,
    sourceJobId: job.sourceJobId,
    sourceName: job.sourceName || job.sourceId,
    title: job.title,
    employer: job.employer,
    location: job.location,
    workArrangement: job.workArrangement,
    remoteEligibility: job.remoteEligibility,
    allowedCountries: job.allowedCountries,
    experienceLevel: job.experienceLevel,
    experienceLabel: getStrictEligibilityLabel(job),
    isExperienceUnspecified: Boolean(job.isExperienceUnspecified),
    accepts2026Grads: Boolean(job.eligibility?.accepts2026Grads),
    applyUrl: job.employerApplyUrl || job.originalSourceUrl,
    discoveredAt: job.discoveryRecorded ? job.firstDiscoveredAt : undefined,
    changeSummary: extra?.changeSummary,
    closureEvidence: extra?.closureEvidence || job.closureEvidence,
  }
}

export function generateDailyDigest(
  currentCatalog: JobListing[],
  previousCatalog: JobListing[],
  syncReport: DiscoverySyncReport,
  scanId: string = `digest-${new Date().toISOString().replace(/[:.]/g, '-')}`,
  directoryHealth?: DirectoryHealthSummary
): DailyDigest {
  const previousMap = new Map<string, JobListing>()
  for (const prev of previousCatalog) {
    const key = `${prev.sourceId}:${prev.sourceJobId}`
    previousMap.set(key, prev)
    previousMap.set(prev.id, prev)
  }

  const newlyDiscoveredJobs: JobDigestItem[] = []
  const materiallyChangedJobs: JobDigestItem[] = []
  const confirmedClosedJobs: JobDigestItem[] = []

  const activeJobs = currentCatalog.filter(j => j.verificationStatus === 'Verified')

  for (const current of currentCatalog) {
    const key = `${current.sourceId}:${current.sourceJobId}`
    const previous = previousMap.get(key) || previousMap.get(current.id)

    if (!previous) {
      // Genuinely newly discovered job
      if (current.verificationStatus === 'Verified') {
        newlyDiscoveredJobs.push(toJobDigestItem(current))
      }
    } else {
      // Check for material changes
      const changes: string[] = []
      if (previous.title !== current.title) {
        changes.push(`Title changed from "${previous.title}" to "${current.title}"`)
      }
      if (previous.location !== current.location) {
        changes.push(`Location changed from "${previous.location}" to "${current.location}"`)
      }
      if (previous.experienceLevel !== current.experienceLevel) {
        changes.push(`Experience reclassified from ${previous.experienceLabel} to ${current.experienceLabel}`)
      }
      if (previous.eligibility?.accepts2026Grads !== current.eligibility?.accepts2026Grads) {
        changes.push(`2026 Grad eligibility changed to ${current.eligibility?.accepts2026Grads ? 'Eligible' : 'Not eligible'}`)
      }
      if (previous.workArrangement !== current.workArrangement || previous.remoteEligibility !== current.remoteEligibility) {
        changes.push(`Work arrangement changed to ${current.workArrangement} (${current.remoteEligibility})`)
      }

      if (changes.length > 0 && current.verificationStatus === 'Verified') {
        materiallyChangedJobs.push(toJobDigestItem(current, { changeSummary: changes.join('; ') }))
      }
    }

    // Check confirmed closed
    if (current.verificationStatus === 'Closed') {
      // Only include in digest if it closed in this cycle or recently
      confirmedClosedJobs.push(toJobDigestItem(current))
    }
  }

  // Filter Confirmed Freshers / New Grads (active only, excluding roles requiring prior experience or unspecified experience)
  const eligible2026Freshers = activeJobs
    .filter(j => {
      if (j.verificationStatus === 'Closed') return false
      if (j.isExperienceUnspecified || j.fresherCategory === 'experience_not_specified') return false
      if (j.fresherCategory === 'not_fresher_eligible' || j.fresherCategory === 'confirmed_0_to_2_yoe') return false
      if (j.experienceLevel === 'experienced_3_plus_yoe') return false
      if (j.eligibility?.maxExperienceYearsRequired !== undefined && j.eligibility.maxExperienceYearsRequired > 0 && !j.eligibility.acceptsFreshers) return false

      return (
        j.fresherCategory === 'confirmed_fresher_new_grad' ||
        j.experienceLevel === '2026_graduate' ||
        j.experienceLevel === 'fresher_0_yoe'
      )
    })
    .map(j => toJobDigestItem(j))

  // Filter Unspecified Experience Roles (clearly separated)
  const unspecifiedExperienceRoles = activeJobs
    .filter(j => j.isExperienceUnspecified === true || j.experienceLevel === 'experience_not_specified' || j.fresherCategory === 'experience_not_specified')
    .map(j => toJobDigestItem(j))

  // Filter India-eligible roles (strictly verified open to India)
  const indiaEligibleRoles = activeJobs
    .filter(j => isIndiaEligible(j))
    .map(j => toJobDigestItem(j))

  // Source audits summary
  const sourcesAudited: DigestSourceSummary[] = syncReport.scans.map(scan => ({
    sourceId: scan.sourceId,
    sourceName: scan.sourceName,
    outcome: scan.outcome,
    itemsFetched: scan.totalFetched,
    validJobsIngested: scan.totalFetched - (scan.unverifiedCount || 0),
    newJobsAdded: scan.newJobsDiscovered,
    existingJobsUpdated: scan.existingJobsUpdated,
    jobsMarkedClosed: scan.jobsMarkedClosed,
    errors: scan.errorDetails ? [scan.errorDetails] : [],
  }))

  const sourceFailures = syncReport.scans
    .filter(s => s.outcome === 'failed' || s.outcome === 'partial_failure')
    .map(s => ({
      sourceId: s.sourceId,
      sourceName: s.sourceName,
      error: s.errorDetails || 'Source synchronization encountered errors.',
    }))

  const summaryCounts = {
    totalActiveJobs: activeJobs.length,
    newlyDiscoveredCount: newlyDiscoveredJobs.length,
    materiallyChangedCount: materiallyChangedJobs.length,
    confirmedClosedCount: confirmedClosedJobs.length,
    eligible2026FreshersCount: eligible2026Freshers.length,
    unspecifiedExperienceCount: unspecifiedExperienceRoles.length,
    indiaEligibleCount: indiaEligibleRoles.length,
    sourceFailuresCount: sourceFailures.length,
  }

  return {
    scanId,
    generatedAt: syncReport.timestamp,
    scanPeriodStart: syncReport.timestamp,
    scanPeriodEnd: syncReport.timestamp,
    overallOutcome: syncReport.outcome,
    sourcesAudited,
    summaryCounts,
    newlyDiscoveredJobs,
    materiallyChangedJobs,
    confirmedClosedJobs,
    eligible2026Freshers,
    unspecifiedExperienceRoles,
    indiaEligibleRoles,
    sourceFailures,
    directoryHealth,
  }
}

export function formatDigestAsMarkdown(digest: DailyDigest): string {
  const lines: string[] = []

  lines.push(`# JobRadar Daily Opportunity Digest`)
  lines.push(`**Scan ID:** \`${digest.scanId}\` | **Generated At:** ${digest.generatedAt} | **Status:** ${digest.overallOutcome.toUpperCase()}`)
  if ([digest.newlyDiscoveredJobs, digest.eligible2026Freshers, digest.indiaEligibleRoles, digest.unspecifiedExperienceRoles, digest.materiallyChangedJobs, digest.confirmedClosedJobs, digest.sourceFailures].some(items => items.length > MAX_MARKDOWN_ITEMS_PER_SECTION)) {
    lines.push(`*Long sections show at most ${MAX_MARKDOWN_ITEMS_PER_SECTION} entries. Complete records remain available in latest-digest.json and latest-jobs.json.*`)
  }
  lines.push(``)

  if (digest.directoryHealth) {
    const health = digest.directoryHealth
    lines.push(`## Company Directory Coverage`)
    lines.push(`| Metric | Count |`)
    lines.push(`| :--- | :--- |`)
    lines.push(`| Canonical companies | **${health.totalCanonicalCompanies}** |`)
    lines.push(`| Automated directory companies | **${health.automatedCompanies}** |`)
    lines.push(`| Successful automated scans | **${health.automatedSuccesses}** |`)
    lines.push(`| Partial / failed automated scans | **${health.automatedPartialFailures + health.automatedFailures}** |`)
    lines.push(`| Official link-only / restricted companies | **${health.careersLinkOnly + health.blockedOrRestricted}** |`)
    lines.push(`| Endpoint unavailable / verification needed | **${health.endpointUnavailable + health.needsVerification}** |`)
    lines.push(`| Supplemental automated sources | **${health.supplementalAutomatedSources}** |`)
    lines.push(``)
    if (health.nonSuccessfulAutomatedSources.length > 0) {
      lines.push(`### Automated Source Warnings`)
      for (const source of health.nonSuccessfulAutomatedSources.slice(0, MAX_MARKDOWN_ITEMS_PER_SECTION)) {
        lines.push(`- **${boundedText(source.companyName, 120)}**${source.sourceId ? ` (\`${boundedText(source.sourceId, 120)}\`)` : ''}: ${boundedText(source.status, 100)} — ${boundedText(source.reason)}`)
      }
      lines.push(``)
    }
  }

  lines.push(`## Executive Summary`)
  lines.push(`| Metric | Count |`)
  lines.push(`| :--- | :--- |`)
  lines.push(`| Total Active Verified Jobs | **${digest.summaryCounts.totalActiveJobs}** |`)
  lines.push(`| Newly Discovered Listings | **+${digest.summaryCounts.newlyDiscoveredCount}** |`)
  lines.push(`| Materially Changed Listings | **${digest.summaryCounts.materiallyChangedCount}** |`)
  lines.push(`| Confirmed Closed Requisitions | **${digest.summaryCounts.confirmedClosedCount}** |`)
  lines.push(`| Explicitly Eligible 2026 / Freshers | **${digest.summaryCounts.eligible2026FreshersCount}** |`)
  lines.push(`| India-Eligible Remote / Onsite Roles | **${digest.summaryCounts.indiaEligibleCount}** |`)
  lines.push(`| Unspecified Experience Roles | **${digest.summaryCounts.unspecifiedExperienceCount}** |`)
  lines.push(`| Source Sync Failures | **${digest.summaryCounts.sourceFailuresCount}** |`)
  lines.push(``)

  // Source Audits
  lines.push(`## Source Audit & Pipeline Health`)
  lines.push(`| Source | Status | Fetched | Ingested | New | Closed | Notes |`)
  lines.push(`| :--- | :--- | :--- | :--- | :--- | :--- | :--- |`)
  for (const s of digest.sourcesAudited) {
    const errorNote = s.errors.length > 0 ? boundedText(s.errors.join('; '), 240) : 'All listings verified'
    lines.push(`| ${s.sourceName} | \`${s.outcome}\` | ${s.itemsFetched} | ${s.validJobsIngested} | +${s.newJobsAdded} | ${s.jobsMarkedClosed} | ${errorNote} |`)
  }
  lines.push(``)

  // Newly Discovered
  lines.push(`## Newly Discovered Opportunities (${digest.newlyDiscoveredJobs.length})`)
  if (digest.newlyDiscoveredJobs.length === 0) {
    lines.push(`*No new jobs discovered since the previous successful scan.*`)
  } else {
    for (const j of digest.newlyDiscoveredJobs.slice(0, MAX_MARKDOWN_ITEMS_PER_SECTION)) {
      lines.push(`- **[${boundedText(j.title, 180)}](${j.applyUrl})** — ${boundedText(j.employer, 120)}`)
      lines.push(`  - **Location:** ${j.location} (${j.workArrangement}, ${j.remoteEligibility})`)
      lines.push(`  - **Experience:** ${j.experienceLabel} | **2026 Eligible:** ${j.accepts2026Grads ? 'Yes' : 'No'}`)
    }
  }
  lines.push(``)

  // 2026 Grad / Fresher Roles
  lines.push(`## 2026 Graduate & Fresher Opportunities (${digest.eligible2026Freshers.length})`)
  if (digest.eligible2026Freshers.length === 0) {
    lines.push(`*No active listings currently flagged with explicit 2026 graduate/fresher eligibility.*`)
  } else {
    for (const j of digest.eligible2026Freshers.slice(0, MAX_MARKDOWN_ITEMS_PER_SECTION)) {
      lines.push(`- **[${j.title}](${j.applyUrl})** — ${j.employer}`)
      lines.push(`  - **Location:** ${j.location} | **Source:** ${j.sourceName}`)
      lines.push(`  - **Experience:** ${j.experienceLabel}`)
    }
  }
  lines.push(``)

  // India-Eligible Roles
  lines.push(`## India-Eligible Roles (Remote & On-Site) (${digest.indiaEligibleRoles.length})`)
  if (digest.indiaEligibleRoles.length === 0) {
    lines.push(`*No India-eligible roles detected in this catalog.*`)
  } else {
    for (const j of digest.indiaEligibleRoles.slice(0, MAX_MARKDOWN_ITEMS_PER_SECTION)) {
      lines.push(`- **[${boundedText(j.title, 180)}](${j.applyUrl})** — ${boundedText(j.employer, 120)} (${boundedText(j.location, 160)})`)
      lines.push(`  - **Arrangement:** ${j.workArrangement} | **Remote Scope:** ${j.remoteEligibility}`)
      lines.push(`  - **Direct Apply:** [Official Posting](${j.applyUrl})`)
    }
  }
  lines.push(``)

  // Roles with Unspecified Experience (Clearly Separated)
  lines.push(`## Roles with Unspecified Experience Criteria (${digest.unspecifiedExperienceRoles.length})`)
  lines.push(`*Note: JobRadar strictly separates roles whose postings do not state minimum or maximum years of experience.*`)
  if (digest.unspecifiedExperienceRoles.length === 0) {
    lines.push(`*None.*`)
  } else {
    for (const j of digest.unspecifiedExperienceRoles.slice(0, MAX_MARKDOWN_ITEMS_PER_SECTION)) {
      lines.push(`- **[${j.title}](${j.applyUrl})** — ${j.employer} (${j.location}) [${j.experienceLabel}]`)
    }
    if (digest.unspecifiedExperienceRoles.length > MAX_MARKDOWN_ITEMS_PER_SECTION) {
      lines.push(`- *...and ${digest.unspecifiedExperienceRoles.length - MAX_MARKDOWN_ITEMS_PER_SECTION} more unspecified experience roles.*`)
    }
  }
  lines.push(``)

  // Material Changes
  if (digest.materiallyChangedJobs.length > 0) {
    lines.push(`## Materially Changed Job Listings (${digest.materiallyChangedJobs.length})`)
    for (const j of digest.materiallyChangedJobs.slice(0, MAX_MARKDOWN_ITEMS_PER_SECTION)) {
      lines.push(`- **[${boundedText(j.title, 180)}](${j.applyUrl})** — ${boundedText(j.employer, 120)}: ${boundedText(j.changeSummary || '', 240)}`)
    }
    lines.push(``)
  }

  // Confirmed Closed
  if (digest.confirmedClosedJobs.length > 0) {
    lines.push(`## Confirmed Closed Listings (${digest.confirmedClosedJobs.length})`)
    for (const j of digest.confirmedClosedJobs.slice(0, MAX_MARKDOWN_ITEMS_PER_SECTION)) {
      lines.push(`- **${boundedText(j.title, 180)}** (${boundedText(j.employer, 120)}) — *Evidence: ${boundedText(j.closureEvidence || 'Absent during full synchronization', 240)}*`)
    }
    lines.push(``)
  }

  // Source Failures
  if (digest.sourceFailures.length > 0) {
    lines.push(`## Source Failures and Warnings (${digest.sourceFailures.length})`)
    for (const f of digest.sourceFailures.slice(0, MAX_MARKDOWN_ITEMS_PER_SECTION)) {
      lines.push(`- **${boundedText(f.sourceName, 120)}** (\`${boundedText(f.sourceId, 120)}\`): ${boundedText(f.error)}`)
    }
    lines.push(``)
  }

  return lines.join('\n') + '\n'
}

/** A deliberately small CI summary; the full report remains in latest-digest.md. */
export function formatDigestForGitHubStepSummary(digest: DailyDigest): string {
  const lines = [
    '# JobRadar Daily Scan',
    '',
    `- **Outcome:** ${digest.overallOutcome}`,
    `- **Scan:** ${digest.scanId}`,
    `- **Active verified jobs:** ${digest.summaryCounts.totalActiveJobs}`,
    `- **New / changed / closed:** ${digest.summaryCounts.newlyDiscoveredCount} / ${digest.summaryCounts.materiallyChangedCount} / ${digest.summaryCounts.confirmedClosedCount}`,
    `- **India-eligible / 2026 fresher:** ${digest.summaryCounts.indiaEligibleCount} / ${digest.summaryCounts.eligible2026FreshersCount}`,
    `- **Source failures:** ${digest.summaryCounts.sourceFailuresCount}`,
  ]
  if (digest.directoryHealth) {
    lines.push(`- **Canonical companies:** ${digest.directoryHealth.totalCanonicalCompanies}; automated: ${digest.directoryHealth.automatedCompanies}; successful: ${digest.directoryHealth.automatedSuccesses}`)
  }
  if (digest.sourceFailures.length > 0) {
    lines.push('', '## Source failures (first 10)')
    for (const failure of digest.sourceFailures.slice(0, 10)) {
      lines.push(`- ${boundedText(failure.sourceName, 100)} (${boundedText(failure.sourceId, 100)}): ${boundedText(failure.error, 200)}`)
    }
    if (digest.sourceFailures.length > 10) lines.push(`- ${digest.sourceFailures.length - 10} additional failures are listed in latest-digest.md / latest-digest.json.`)
  }
  return lines.join('\n') + '\n'
}
