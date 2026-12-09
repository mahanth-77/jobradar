import type { JobListing } from '../../types/job'
import type { CompanyScanResult } from '../../services/connectors/discoveryEngineCore'
import { evaluateCandidateEligibility } from '../../services/verification/eligibilityClassifier'
import { isSoftwareEngineeringRole } from '../../services/verification/roleClassifier'
import { followCareerPage, verifyTargets, type VerificationTarget } from '../atsVerification/verify'
import { reportUrl, inspectPage } from '../careerRecon/evidence'
import { createPageReader, safeUrl, type Transport } from '../careerRecon/transport'
import { retrieveStructuredJobs } from './structured'
import { parseHtmlIndex, type IndexDefinition, type IndexJob } from './htmlIndex'

const indexes: Readonly<Record<string, IndexDefinition>> = {
  'comp-tiger-analytics': {
    rootId: 'job-listing', rowClass: 'all-jobs-list-wrap', titleClass: 'jobs-title', locationClass: 'jobs-location',
    experienceClass: 'jobs-exp', applicationClass: 'jobs-apply', applicationHost: 'apply.workable.com',
    applicationPath: /^\/j\/([A-Z0-9]{10})\/?$/, finalCareerHost: 'www.tigeranalytics.com',
  },
}

type Status = 'complete_with_listings' | 'complete_empty' | 'partial' | 'incomplete' |
  'temporarily_unavailable' | 'blocked' | 'failed' | 'manual_review' | 'unsupported'

interface CompanyExtraction {
  id: string
  name: string
  careerPage?: string
  mechanism?: string
  strategy: 'registered_connector' | 'public_ats' | 'configured_html' | 'structured_detail'
  platform?: string
  status: Status
  listings: number
  publishable: number
  paginationVerified: boolean
  lastSuccessfulVerification?: string
  reason?: string
}

function normalize(job: IndexJob, target: VerificationTarget, timestamp: string): JobListing | undefined {
  const role = isSoftwareEngineeringRole(job.title)
  if (!role.isSoftwareEngineering || role.category === 'non_technical') return
  const eligibility = evaluateCandidateEligibility(job.title, job.experience.replace(/^Exp\.\s*/i, '').replace(/^NA$/i, ''))
  const sourceId = 'directory-html-' + target.id
  const countries: Record<string, string> = { India: 'India', US: 'United States', USA: 'United States', UK: 'United Kingdom',
    Canada: 'Canada', Australia: 'Australia', Singapore: 'Singapore' }
  const country = countries[job.location]
  return {
    id: 'job-' + sourceId + ':' + job.id, sourceId, sourceJobId: job.id, sourceName: target.name + ' (careers)',
    employer: target.name, title: job.title, category: role.category, description: '',
    experienceLevel: eligibility.level, experienceLabel: eligibility.label,
    isExperienceUnspecified: eligibility.isUnspecified, fresherCategory: eligibility.fresherCategory,
    employmentType: eligibility.fresherCategory === 'eligible_internship' ? 'internship'
      : eligibility.accepts2026 && eligibility.maxExperienceYears === 0 ? 'graduate_program' : 'full_time',
    eligibility: { summary: eligibility.summary, sourceQuote: eligibility.sourceQuote,
      accepts2026Grads: eligibility.accepts2026, acceptsFreshers: eligibility.acceptsFreshers,
      maxExperienceYearsRequired: eligibility.maxExperienceYears },
    // The source does not certify remote eligibility.
    workArrangement: 'on_site', remoteEligibility: 'not_remote',
    location: country ?? (job.location || 'Not specified'), allowedCountries: country ? [country] : [],
    originalSourceUrl: job.url, employerApplyUrl: job.url, destinationType: 'exact_job_page',
    applyDestinationType: 'exact_job_page', isSampleData: false, firstDiscoveredAt: timestamp,
    lastCheckedAt: timestamp, lastChangedAt: timestamp, verificationStatus: 'Verified', tags: [],
    lastVerificationResult: 'Exact posting linked from the official employer job index. Board coverage is partial.',
  }
}

function publicRoute(value: string) {
  try { return reportUrl(safeUrl(value)) } catch { return undefined }
}

export function selectDirectoryJobs(incoming: JobListing[], catalog: JobListing[]) {
  function key(value: string) {
    try {
      const url = safeUrl(value)
      const workableId = url.hostname === 'apply.workable.com'
        ? /^\/(?:[a-z0-9-]+\/)?j\/([a-z0-9]{10})(?:\/apply)?\/?$/i.exec(url.pathname)?.[1] : undefined
      return workableId ? 'workable:' + workableId.toUpperCase() : url.origin + url.pathname.replace(/\/$/, '')
    } catch { return undefined }
  }
  const owners = new Map<string, string>()
  for (const job of catalog) {
    for (const value of [job.originalSourceUrl, job.employerApplyUrl]) {
      const route = key(value)
      if (route && !owners.has(route)) owners.set(route, job.sourceId)
    }
  }
  const accepted = new Set<string>()
  return incoming.filter(job => {
    const route = key(job.originalSourceUrl)
    if (!route || accepted.has(route)) return false
    const owner = owners.get(route)
    if (owner && owner !== job.sourceId) return false
    owners.set(route, job.sourceId)
    accepted.add(route)
    return true
  })
}

export async function extractDirectory(targets: VerificationTarget[], companyScans: CompanyScanResult[], options: {
  timestamp: string; signal?: AbortSignal; transport?: Transport; hostGap?: number; maxPages?: number; maxDetails?: number; structuredDetails?: number
}) {
  const read = createPageReader(options.transport, options.hostGap, options.signal)
  const jobs: JobListing[] = []
  const bySource = new Map(companyScans.map(scan => [scan.sourceId, scan]))
  const candidates = targets.filter(target => !target.registrySources.length)
  const configured = candidates.filter(target => Object.hasOwn(indexes, target.id))
  const results = new Map<string, CompanyExtraction>()

  // Reviewed sources go first. They share their network budget with the
  // board-verification workers and never compete for production source IDs.
  for (const target of configured) {
    const definition = indexes[target.id]
    const result: CompanyExtraction = { id: target.id, name: target.name, careerPage: publicRoute(target.url),
      strategy: 'configured_html', platform: 'workable', status: 'incomplete', listings: 0, publishable: 0,
      paginationVerified: false }
    results.set(target.id, result)
    try {
      const { url, page } = await followCareerPage(safeUrl(target.url), read)
      result.mechanism = reportUrl(url)
      if ([401, 403, 407, 429, 451].includes(page.status) || (page.status === 503 && page.retryAfter)) {
        result.status = 'blocked'
        result.reason = 'restricted_response'
      } else if (page.status !== 200) {
        result.status = 'temporarily_unavailable'
        result.reason = 'http_' + page.status
      } else if (page.contentType !== 'text/html' || page.truncated) {
        result.reason = 'unsupported_or_truncated_page'
      } else if (inspectPage(page, url).classification === 'BLOCKED_OR_RESTRICTED') {
        result.status = 'blocked'
        result.reason = 'career_restriction_marker'
      } else {
        const extracted = parseHtmlIndex(page.body, url, definition)
        const normalized = extracted.jobs.flatMap(job => normalize(job, target, options.timestamp) ?? [])
        jobs.push(...normalized)
        result.listings = extracted.jobs.length
        result.publishable = normalized.length
        result.status = extracted.jobs.length ? 'partial' : 'manual_review'
        result.reason = extracted.jobs.length ? 'index_scope_not_proven_complete' : 'no_exact_postings_in_configured_index'
        if (extracted.jobs.length) result.lastSuccessfulVerification = options.timestamp
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      result.status = reason === 'host_rate_limited' ? 'blocked' : reason === 'cancelled' ? 'incomplete'
        : reason === 'timeout' ? 'temporarily_unavailable' : 'failed'
      result.reason = ['host_rate_limited', 'cancelled', 'timeout', 'unsafe_dns', 'unsafe_url', 'redirect_loop'].includes(reason)
        ? reason : 'request_failed'
    }
  }

  const structured = new Map<string, number>()
  const verified = await verifyTargets(candidates.filter(target => !results.has(target.id)), {
    read, signal: options.signal, maxPages: options.maxPages ?? 16, maxDetails: options.maxDetails ?? 12,
    onUnresolvedCareer: async (target, url, page) => {
      const limit = Number.isSafeInteger(options.structuredDetails)
        ? Math.max(0, Math.min(10, options.structuredDetails!)) : 3
      if (!limit) return
      const listings = await retrieveStructuredJobs(url, page, target.name, read, Date.parse(options.timestamp), limit)
      if (listings.size) structured.set(target.id, listings.size)
    },
  })
  for (const row of verified.results) {
    const observed = structured.get(row.id)
    if (observed) {
      results.set(row.id, { id: row.id, name: row.name, careerPage: row.officialPage, mechanism: row.finalCareerPage,
        strategy: 'structured_detail', platform: row.providers.length === 1 ? row.providers[0] : undefined,
        status: 'partial', listings: observed, publishable: 0, paginationVerified: false,
        lastSuccessfulVerification: options.timestamp, reason: 'detail_pages_do_not_establish_board_coverage' })
      continue
    }
    const complete = row.completeness === 'complete'
    const status: Status = complete ? row.listingsVerified ? 'complete_with_listings' : 'complete_empty'
      : row.state === 'BLOCKED' ? 'blocked'
      : row.state === 'UNAVAILABLE' ? 'temporarily_unavailable'
      : row.reason === 'cancelled' ? 'incomplete'
      : row.state === 'INCOMPLETE' ? row.uniqueListings ? 'partial' : 'incomplete'
      : row.state === 'PROVIDER_DETECTED' ? 'unsupported' : 'manual_review'
    results.set(row.id, {
      id: row.id, name: row.name, careerPage: row.officialPage, mechanism: row.endpoint, strategy: 'public_ats',
      platform: row.adapter ?? (row.providers.length === 1 ? row.providers[0] : undefined), status,
      listings: row.uniqueListings, publishable: 0, paginationVerified: row.paginationVerified,
      lastSuccessfulVerification: complete || row.listingsVerified ? options.timestamp : undefined,
      reason: complete && row.listingsVerified ? 'board_ownership_review_required' : row.reason,
    })
  }

  for (const target of targets.filter(target => target.registrySources.length)) {
    const scans = target.registrySources.flatMap(id => bySource.get(id) ?? [])
    const complete = scans.length === target.registrySources.length && scans.every(scan => scan.fullSourceSync === true)
    const listings = scans.reduce((count, scan) => count + scan.itemsProcessed, 0)
    const successful = scans.some(scan => scan.outcome === 'success')
    const blocked = scans.some(scan => /HTTP (?:401|403|429|451)\b/.test(scan.error ?? ''))
    results.set(target.id, { id: target.id, name: target.name, careerPage: publicRoute(target.url), strategy: 'registered_connector',
      platform: scans.find(scan => scan.atsPlatform)?.atsPlatform, listings, publishable: 0,
      // Existing connectors do not report a separate pagination milestone.
      status: complete && listings ? 'complete_with_listings' : listings ? 'partial'
        : blocked ? 'blocked' : successful ? 'incomplete' : 'failed', paginationVerified: false,
      reason: complete && listings ? undefined : successful ? 'registered_coverage_not_certified' : 'registered_scan_unsuccessful',
      lastSuccessfulVerification: complete && listings ? options.timestamp : undefined })
  }

  const companies = targets.map(target => results.get(target.id)!)
  return { jobs, companies }
}
