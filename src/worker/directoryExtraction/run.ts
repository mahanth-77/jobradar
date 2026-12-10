import type { SuccessFactorsProgress } from '../atsVerification/successFactors'
import { createHash } from 'node:crypto'
import { sameJobRequisition } from '../../services/storage/jobIdentity'
import type { JobListing } from '../../types/job'
import type { CompanyScanResult } from '../../services/connectors/discoveryEngineCore'
import { isSoftwareEngineeringRole } from '../../services/verification/roleClassifier'
import { followCareerPage, verifyTargets, type VerificationFailure, type VerificationTarget } from '../atsVerification/verify'
import { reportUrl, inspectPage } from '../careerRecon/evidence'
import { createPageReader, safeUrl, type Transport } from '../careerRecon/transport'
import { cleanDescription, employmentAttributes, experienceAttributes } from './attributes'
import { retrieveStructuredJobs, type StructuredJob } from './structured'
import { boardKey, ownsBoard, reviewedBoard, structuredEntry, structuredOwnership } from './ownership'
import { directoryHints } from './priorEvidence'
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
  diagnosticAts?: { providers: string[]; listingsVerified: boolean; ownership: 'verified' | 'rejected' | 'not_evaluated' }
  listingScope?: 'india_category'
  listingPagesVerified?: number
  listingIndexComplete?: boolean
  totalRequisitions?: number
  pendingDetails?: number
  successFactorsProgress?: SuccessFactorsProgress
  detailsAttempted?: number
  detailsVerified?: number
  failure?: VerificationFailure
  status: Status
  listings: number
  publishable: number
  sourceId?: string
  published?: number
  paginationVerified: boolean
  lastSuccessfulVerification?: string
  lastAttemptedAt?: string
  lastAttemptRestricted?: boolean
  reason?: string
}

function normalize(job: IndexJob & { description?: string; applicationUrl?: string; employment?: unknown; workplace?: unknown },
  target: Pick<VerificationTarget, 'id' | 'name'>, timestamp: string, sourceId: string, evidence: string): JobListing | undefined {
  if (!job.title.trim() || job.title.length > 300) return
  const description = cleanDescription(job.description)
  const role = isSoftwareEngineeringRole(job.title, undefined, description)
  if (!role.isSoftwareEngineering || role.category === 'non_technical') return
  return {
    id: 'job-' + sourceId + ':' + job.id, sourceId, sourceJobId: job.id, sourceName: target.name + ' (careers)',
    employer: target.name, title: job.title, category: role.category, description: description.slice(0, 360),
    ...experienceAttributes(job.experience, description),
    ...employmentAttributes(job.employment, job.workplace),
    // Physical location is neither work arrangement nor right-to-work evidence.
    location: job.location.trim() || 'unspecified', allowedCountries: [],
    originalSourceUrl: job.url, employerApplyUrl: job.applicationUrl ?? job.url, destinationType: 'exact_job_page',
    applyDestinationType: 'exact_job_page', isSampleData: false, firstDiscoveredAt: timestamp,
    lastCheckedAt: timestamp, lastChangedAt: timestamp, verificationStatus: 'Verified', tags: [],
    lastVerificationResult: evidence,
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
      if (workableId) return 'workable:' + workableId.toUpperCase()
      const parts = url.pathname.replace(/\/$/, '').split('/').slice(1)
      const [board, posting, suffix] = parts
      if (['boards.greenhouse.io', 'job-boards.greenhouse.io'].includes(url.hostname) &&
          parts.length === 3 && posting === 'jobs' && /^\d+$/.test(suffix)) return `greenhouse:${board}:${suffix}`
      if (['jobs.lever.co', 'jobs.eu.lever.co', 'jobs.ashbyhq.com'].includes(url.hostname) &&
          /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(posting ?? '') &&
          (parts.length === 2 || parts.length === 3 && suffix === (url.hostname === 'jobs.ashbyhq.com' ? 'application' : 'apply'))) {
        return `${url.hostname}:${board}:${posting.toLowerCase()}`
      }
      if (['jobs.smartrecruiters.com', 'www.smartrecruiters.com'].includes(url.hostname) && parts.length === 2) {
        const id = /^(\d+)(?:-|$)/.exec(posting)?.[1]
        if (id) return `smartrecruiters:${board.toLowerCase()}:${id}`
      }
      if (url.hostname === 'careers.tieto.com') {
        const id = /-jid-(\d+)\/?$/.exec(url.pathname)?.[1] ??
          (url.pathname === '/Workflow' ? url.searchParams.get('vacancyId') : undefined)
        if (id && /^\d+$/.test(id)) return 'tieto:' + id
      }
      return url.origin + url.pathname.replace(/\/$/, '')
    } catch { return undefined }
  }
  const owners = new Map<string, JobListing>()
  const byId = new Map(catalog.map(job => [job.id, job]))
  for (const job of catalog) {
    for (const value of [job.originalSourceUrl, job.employerApplyUrl]) {
      const route = key(value)
      if (route && !owners.has(route)) owners.set(route, job)
    }
  }
  const accepted = new Set<string>()
  const acceptedIds = new Set<string>()
  return incoming.filter(job => {
    const routes = [key(job.originalSourceUrl), key(job.employerApplyUrl)].filter((route): route is string => !!route)
    if (!routes.length || acceptedIds.has(job.id) || routes.some(route => accepted.has(route))) return false
    const sameId = byId.get(job.id)
    if (sameId && !sameJobRequisition(sameId, job)) return false
    if (routes.some(route => {
      const owner = owners.get(route)
      return owner && (owner.id !== job.id || !sameJobRequisition(owner, job))
    })) return false
    for (const route of routes) accepted.add(route)
    acceptedIds.add(job.id)
    return true
  })
}

export async function extractDirectory(targets: VerificationTarget[], companyScans: CompanyScanResult[], options: {
  timestamp: string; signal?: AbortSignal; transport?: Transport; hostGap?: number; maxPages?: number; maxDetails?: number; structuredDetails?: number; priorReports?: unknown[]; diagnostic?: boolean
}) {
  options.signal?.throwIfAborted()
  const read = createPageReader(options.transport, options.hostGap, options.signal)
  const jobs: JobListing[] = []
  const bySource = new Map(companyScans.map(scan => [scan.sourceId, scan]))
  const results = new Map<string, CompanyExtraction>()
  const now = Date.parse(options.timestamp)
  const hints = directoryHints(options.priorReports ?? [], now)
  const candidates = targets.filter(target => {
    if (target.registrySources.length) return false
    const hint = hints.get(target.id)
    if (!hint || hint.deferUntil <= now) return true
    results.set(target.id, { id: target.id, name: target.name, careerPage: publicRoute(target.url),
      strategy: 'public_ats', status: hint.status === 'blocked' ? 'blocked' : 'temporarily_unavailable',
      listings: 0, publishable: 0, paginationVerified: false, reason: 'deferred_after_recent_failure',
      lastAttemptedAt: hint.observedAt, lastAttemptRestricted: hint.status === 'blocked' })
    return false
  }).sort((a, b) => (hints.get(b.id)?.rank ?? 0) - (hints.get(a.id)?.rank ?? 0))
  const configured = candidates.filter(target => Object.hasOwn(indexes, target.id))

  // Reviewed sources go first. They share their network budget with the
  // board-verification workers and never compete for production source IDs.
  for (const target of configured) {
    const definition = indexes[target.id]
    const result: CompanyExtraction = { id: target.id, name: target.name, careerPage: publicRoute(target.url),
      strategy: 'configured_html', platform: 'workable', sourceId: 'directory-html-' + target.id, status: 'incomplete', listings: 0, publishable: 0,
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
        const normalized = extracted.jobs.flatMap(job => normalize(job, target, options.timestamp,
          result.sourceId!, 'Exact posting linked from the official employer job index. Board coverage is partial.') ?? [])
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

  options.signal?.throwIfAborted()
  const structured = new Map<string, { count: number; jobs: StructuredJob[] }>()
  const approvedAts = new Map<string, { sourceId: string; key: string; jobs: JobListing[] }>()
  const boardClaims = new Map<string, number>()
  const prior = options.priorReports?.[0] as { directoryExtraction?: Array<{ id: string; successFactorsProgress?: unknown }> } | undefined
  const scopedProgress = new Map(Array.isArray(prior?.directoryExtraction)
    ? prior.directoryExtraction.filter(row => typeof row?.id === 'string').map(row => [row.id, row.successFactorsProgress]) : [])
  const verified = await verifyTargets(candidates.filter(target => !results.has(target.id)), {
    read, signal: options.signal, maxPages: options.maxPages ?? 16, maxDetails: options.maxDetails ?? 12,
    scopedProgress, reviewedBoard, careerEntry: structuredEntry,
    onVerifiedListings: async (target, board, career, listings, evidence) => {
      if (!await ownsBoard(target, career, board, evidence, read)) return
      const key = boardKey(board)
      boardClaims.set(key, (boardClaims.get(key) ?? 0) + 1)
      const sourceId = `directory-ats-${board.provider.name}-${target.id}`
      const accepted = listings.flatMap(listing => normalize({ ...listing, url: listing.postingUrl, experience: '' },
        target, options.timestamp, sourceId, 'Verified public ATS listing from an employer-bound board.') ?? [])
      approvedAts.set(target.id, { sourceId, key, jobs: accepted })
    },
    onVerifiedScopedListings: (target, listings, scope) => {
      const key = 'sap_successfactors:' + scope.origin
      const sourceId = 'directory-ats-sap_successfactors-' + target.id
      boardClaims.set(key, (boardClaims.get(key) ?? 0) + 1)
      const accepted = listings.flatMap(listing => normalize({ ...listing, url: listing.postingUrl, experience: '' },
        target, options.timestamp, sourceId, 'Independently verified employer posting from a complete India listing index.') ?? [])
      approvedAts.set(target.id, { sourceId, key, jobs: accepted })
    },
    preferStructured: (target, url) => !!structuredOwnership(target, url).index,
    onUnresolvedCareer: async (target, url, page) => {
      const ownership = structuredOwnership(target, url)
      const limit = Number.isSafeInteger(options.structuredDetails)
        ? Math.max(0, Math.min(10, options.structuredDetails!)) : ownership.index ? 10 : 3
      if (!limit) return
      const index = ownership.index ?? url
      let indexPage = page
      if (index.href !== url.href) {
        try { indexPage = await read(index) } catch { return }
      }
      if (indexPage.status !== 200 || inspectPage(indexPage, index).classification === 'BLOCKED_OR_RESTRICTED') return
      const listings = await retrieveStructuredJobs(index, indexPage, target.name, read, Date.parse(options.timestamp), limit, ownership)
      if (listings.jobs.size) structured.set(target.id, { count: listings.jobs.size, jobs: listings.verified })
    },
  })
  for (const row of verified.results) {
    const observed = structured.get(row.id)
    if (observed) {
      const sourceId = 'directory-structured-' + row.id
      const accepted = observed.jobs.flatMap(job => normalize({ ...job,
        id: job.vacancyId ?? createHash('sha256').update(job.url).digest('hex') }, row, options.timestamp, sourceId,
        'Exact public application corroborated by the employer index and structured job detail.') ?? [])
      jobs.push(...accepted)
      results.set(row.id, { id: row.id, name: row.name, careerPage: row.officialPage, mechanism: row.finalCareerPage,
        strategy: 'structured_detail', platform: row.providers.length === 1 ? row.providers[0] : undefined,
        status: 'partial', listings: observed.count, publishable: accepted.length, sourceId, paginationVerified: false,
        lastSuccessfulVerification: options.timestamp, reason: 'detail_pages_do_not_establish_board_coverage' })
      continue
    }
    const claim = approvedAts.get(row.id)
    const approved = claim && boardClaims.get(claim.key) === 1 ? claim : undefined
    if (approved) jobs.push(...approved.jobs)
    const complete = row.completeness === 'complete'
    const restricted = row.requests.some(request => [401, 403, 407, 429, 451].includes(request.status ?? 0) ||
      (request.status === 503 && request.retryAfter))
    const status: Status = complete ? row.listingsVerified ? approved ? 'complete_with_listings' : 'manual_review' : 'complete_empty'
      : row.state === 'BLOCKED' ? 'blocked'
      : row.state === 'UNAVAILABLE' ? 'temporarily_unavailable'
      : row.reason === 'cancelled' ? 'incomplete'
      : row.state === 'INCOMPLETE' ? row.uniqueListings ? 'partial' : 'incomplete'
      : row.state === 'PROVIDER_DETECTED' ? 'unsupported' : 'manual_review'
    results.set(row.id, {
      id: row.id, name: row.name, careerPage: row.officialPage, mechanism: row.endpoint, strategy: 'public_ats',
      listingScope: row.listingScope, listingPagesVerified: row.listingScope ? row.pagesParsed : undefined,
      listingIndexComplete: row.listingIndexComplete, totalRequisitions: row.totalRequisitions,
      pendingDetails: row.pendingDetails, successFactorsProgress: claim && !approved ? undefined : row.successFactorsProgress,
      detailsAttempted: row.detailsAttempted, detailsVerified: row.detailsVerified, failure: row.failure,
      platform: row.adapter ?? (row.providers.length === 1 ? row.providers[0] : undefined), status,
      listings: row.uniqueListings, publishable: approved?.jobs.length ?? 0, sourceId: approved?.sourceId, paginationVerified: row.paginationVerified,
      ...(options.diagnostic ? { diagnosticAts: { providers: row.providers, listingsVerified: row.listingsVerified,
        ownership: approved ? 'verified' : complete && row.listingsVerified ? 'rejected' : 'not_evaluated' } } : {}),
      lastAttemptRestricted: restricted || undefined,
      lastSuccessfulVerification: row.listingScope ? (approved ? options.timestamp : undefined)
        : complete || row.listingsVerified ? options.timestamp : undefined,
      reason: complete && row.listingsVerified && !approved ? claim ? 'conflicting_employer_board_claims' : 'board_ownership_review_required' : row.reason,
    })
  }

  for (const target of candidates) {
    const result = results.get(target.id)
    if (result) result.lastAttemptedAt = options.timestamp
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
  // Cancellation invalidates the supplemental batch as a whole, including
  // records accumulated before the deadline.
  options.signal?.throwIfAborted()
  return { jobs, companies }
}
