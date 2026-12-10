import { inspectPage, reportUrl } from '../careerRecon/evidence'
import { createPageReader, MAX_REDIRECTS, redirects, safeUrl, transportFailure, type Page, type Transport } from '../careerRecon/transport'
import { boardFromUrl, object, pageUrl, type Board, type Listing } from './adapters'

import { firstParty } from '../directoryExtraction/ownership'
import { successFactorsScope, verifySuccessFactors, type SuccessFactorsProgress } from './successFactors'

const MAX_PAGES = 5
const WORKERS = 6
const MAX_DETAILS = 5
export type State = 'PROVIDER_DETECTED' | 'ENDPOINT_ACCESSIBLE' | 'LISTINGS_VERIFIED' |
  'PAGINATION_VERIFIED' | 'INCOMPLETE' | 'BLOCKED' | 'UNAVAILABLE' | 'MANUAL_REVIEW'

export interface VerificationTarget {
  id: string
  name: string
  url: string
  registrySources: string[]
  aliases?: string[]
  officialWebsite?: string
  careersVerified?: boolean
}

export interface VerificationFailure {
  phase: 'career' | 'listing' | 'detail'
  reason: string
  code?: string
  status?: number
  duplicate?: { requisitionId: string; firstOffset: number; repeatedOffset: number; firstRow: number; repeatedRow: number }
}

interface VerificationResult extends Omit<VerificationTarget, 'url' | 'aliases' | 'officialWebsite' | 'careersVerified'> {
  officialPage?: string
  finalCareerPage?: string
  endpoint?: string
  providers: string[]
  adapter?: string
  productionAdapterImplemented?: boolean
  productionSourceEnabled: boolean
  state: State
  reason: string
  endpointAccessible: boolean
  listingsVerified: boolean
  paginationVerified: boolean
  completeness: 'complete' | 'partial' | 'inconclusive'
  requests: Array<{ phase: 'career' | 'listing' | 'detail'; route: string; status?: number; offset?: number; retryAfter?: boolean; failure?: ReturnType<typeof transportFailure> }>
  uniqueListings: number
  pagesParsed: number
  listingScope?: 'india_category'
  listingIndexComplete?: boolean
  totalRequisitions?: number
  pendingDetails?: number
  successFactorsProgress?: SuccessFactorsProgress
  detailsAttempted?: number
  detailsVerified?: number
  failure?: VerificationFailure
}

function requestFailure(error: unknown): string {
  if (error instanceof TypeError && (error as NodeJS.ErrnoException).code === 'ERR_INVALID_URL') return 'invalid_url'
  const reason = error instanceof Error ? error.message : ''
  return ['unsafe_url', 'unsafe_dns', 'host_rate_limited', 'timeout', 'cancelled', 'unsafe_career_query',
    'redirect_limit_or_missing_location', 'redirect_loop'].includes(reason) ? reason : transportFailure(error).reason
}

function stateFor(reason: string, status?: number): State {
  if ([401, 403, 407, 429, 451].includes(status ?? 0) || (status === 503 && reason === 'retry_after') ||
      reason === 'host_rate_limited') return 'BLOCKED'
  if (/^(?:unsafe|invalid|cancelled|redirect)/.test(reason)) return 'MANUAL_REVIEW'
  return 'UNAVAILABLE'
}

function recordId(listing: Listing): string | undefined {
  const raw = listing.id
  const id = typeof raw === 'string' ? raw : typeof raw === 'number' && Number.isSafeInteger(raw) ? String(raw) : ''
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id) || typeof listing.title !== 'string' ||
      !/[\p{L}\p{N}]/u.test(listing.title) || listing.title.length > 300) return
  return id
}

export interface VerifiedListing {
  id: string
  title: string
  applicationUrl: string
  postingUrl: string
  description: string
  location: string
  employment?: string
  workplace?: string
}

function validateListing(listing: Listing, board: Board): VerifiedListing | undefined {
  const id = recordId(listing)
  if (!id || typeof listing.application !== 'string' ||
      listing.employerBoard !== undefined && (typeof listing.employerBoard !== 'string' ||
        listing.employerBoard.toLowerCase() !== board.token.toLowerCase())) return
  try {
    const url = safeUrl(listing.application)
    if (!board.provider.application(url, board, id)) return
    // Validated provider routes identify the posting without query parameters.
    url.search = ''
    let postingUrl = url.href
    if (typeof listing.posting === 'string') {
      try {
        const posting = safeUrl(listing.posting)
        if (board.provider.application(posting, board, id)) {
          posting.search = ''
          postingUrl = posting.href
        }
      } catch { /* Keep the validated application URL as posting evidence. */ }
    }
    return { id: id.toLowerCase(), postingUrl, title: (listing.title as string).trim(), applicationUrl: url.href,
      description: typeof listing.description === 'string' ? listing.description.slice(0, 20_000) : '',
      location: typeof listing.location === 'string' ? listing.location.slice(0, 120) : '',
      employment: typeof listing.employment === 'string' ? listing.employment : undefined,
      workplace: typeof listing.workplace === 'string' ? listing.workplace : undefined }
  } catch { /* Unsafe application URL, even when supplied by a provider. */ }
}

export async function followCareerPage(start: URL, fetchPage: (url: URL) => Promise<Page>) {
  const visited = new Set<string>()
  let url = start
  for (let hop = 0; ; hop++) {
    if ([...url.searchParams.keys()].some(key =>
      /(?:token|session|credential|password|secret|auth|signature|api[_-]?key|email|assertion)/i.test(key))) {
      throw new Error('unsafe_career_query')
    }
    visited.add(url.href)
    const page = await fetchPage(url)
    if (!redirects.has(page.status)) return { url, page, redirectSources: [...visited].slice(0, -1).map(value => new URL(value)) }
    if (hop >= MAX_REDIRECTS || !page.location?.trim()) throw new Error('redirect_limit_or_missing_location')
    const next = safeUrl(page.location, url)
    if (visited.has(next.href)) throw new Error('redirect_loop')
    url = next
  }
}

export interface BoardEvidence {
  finalPage: Page
  redirectSources: URL[]
  links: URL[]
}

export async function verifyTargets(targets: VerificationTarget[], options: {
  transport?: Transport; signal?: AbortSignal; hostGap?: number
  read?: ReturnType<typeof createPageReader>; maxPages?: number; maxDetails?: number
  onVerifiedListings?: (target: VerificationTarget, board: Board, career: URL, listings: VerifiedListing[], evidence: BoardEvidence) => Promise<void> | void
  scopedProgress?: ReadonlyMap<string, unknown>
  onVerifiedScopedListings?: (target: VerificationTarget, listings: VerifiedListing[], scope: URL) => void
  reviewedBoard?: (target: VerificationTarget, career: URL) => URL | undefined
  careerEntry?: (target: VerificationTarget) => URL | undefined
  preferStructured?: (target: VerificationTarget, career: URL) => boolean
  onUnresolvedCareer?: (target: VerificationTarget, url: URL, page: Page) => Promise<void>
} = {}) {
  const verifiedAt = new Date().toISOString()
  const read = options.read ?? createPageReader(options.transport, options.hostGap, options.signal)
  const maxPages = Number.isSafeInteger(options.maxPages) ? Math.min(40, Math.max(1, options.maxPages!)) : MAX_PAGES
  const maxDetails = Number.isSafeInteger(options.maxDetails) ? Math.min(30, Math.max(0, options.maxDetails!)) : MAX_DETAILS

  async function verify(target: VerificationTarget): Promise<VerificationResult> {
    const { id, name, registrySources } = target
    const result: VerificationResult = {
      id, name, registrySources, productionSourceEnabled: registrySources.length > 0, providers: [],
      state: 'MANUAL_REVIEW', reason: 'no_documented_board', endpointAccessible: false,
      listingsVerified: false, paginationVerified: false, completeness: 'inconclusive',
      requests: [], uniqueListings: 0, pagesParsed: 0,
    }
    const finish = (state: State, reason: string): VerificationResult => ({ ...result, state, reason,
      completeness: result.completeness === 'complete' ? 'complete' : result.listingsVerified ? 'partial' : 'inconclusive',
    })
    const request = async (url: URL, phase: 'career' | 'listing' | 'detail', offset?: number) => {
      const entry: VerificationResult['requests'][number] = { phase, route: reportUrl(url), offset }
      result.requests.push(entry)
      try {
        const response = await read(url)
        entry.status = response.status
        if (response.retryAfter) entry.retryAfter = true
        return response
      } catch (error) {
        entry.failure = transportFailure(error)
        throw error
      }
    }

    let career: URL
    let page: Page
    let redirectSources: URL[]
    try {
      const start = safeUrl(target.url)
      result.officialPage = reportUrl(start)
      const response = await followCareerPage(options.careerEntry?.(target) ?? start, url => {
        result.finalCareerPage = reportUrl(url)
        return request(url, 'career')
      })
      career = response.url
      page = response.page
      redirectSources = response.redirectSources
    } catch (error) {
      const reason = requestFailure(error)
      result.failure = { phase: 'career', reason, code: result.requests.at(-1)?.failure?.code }
      return finish(stateFor(reason), reason)
    }
    if (page.status !== 200) {
      const reason = page.status === 503 && page.retryAfter ? 'retry_after' : 'career_http_status'
      result.failure = { phase: 'career', reason, status: page.status }
      return finish(stateFor(reason, page.status), reason)
    }

    const boards = new Map<string, Board>()
    function observe(url: URL) {
      const board = boardFromUrl(url)
      if (board) boards.set(board.endpoint.href, board)
    }
    observe(career)
    const links = new Map<string, URL>()
    const evidence = inspectPage(page, career, (url, kind) => {
      observe(url)
      if (kind === 'link' && boardFromUrl(url)) links.set(url.href, url)
    })
    result.providers = [...new Set([...evidence.providers.map(provider => provider.name),
      ...[...boards.values()].map(board => board.provider.name)])].sort()
    if (evidence.classification === 'BLOCKED_OR_RESTRICTED') return finish('BLOCKED', 'career_restriction_marker')
    if (options.preferStructured?.(target, career)) {
      await options.onUnresolvedCareer?.(target, career, page)
      return finish('MANUAL_REVIEW', 'structured_index_configured')
    }
    if (page.truncated && !boardFromUrl(career)) return finish('MANUAL_REVIEW', 'career_response_truncated')
    if (!boards.size) {
      const reviewed = options.reviewedBoard?.(target, career)
      if (reviewed) observe(reviewed)
    }
    if (!boards.size && firstParty(target, career) && redirectSources.every(url => firstParty(target, url))) {
      const scope = successFactorsScope(career, page)
      if (scope) {
        result.adapter = 'sap_successfactors'
        result.providers = [...new Set([...result.providers, result.adapter])].sort()
        result.endpoint = reportUrl(scope)
        result.listingScope = 'india_category'
        const verified = await verifySuccessFactors(scope, [target.name, ...(target.aliases ?? [])], {
          maxPages, maxDetails, now: Date.now(), previous: options.scopedProgress?.get(target.id),
        }, request)
        result.endpointAccessible = verified.accessible
        result.pagesParsed = verified.pages
        result.listingIndexComplete = verified.listingIndexComplete
        result.totalRequisitions = verified.total
        result.pendingDetails = verified.pendingDetails
        result.successFactorsProgress = verified.progress
        result.detailsAttempted = verified.detailsAttempted
        result.detailsVerified = verified.records.length
        result.failure = verified.failure
        result.uniqueListings = verified.records.length
        result.listingsVerified = verified.records.length > 0
        result.paginationVerified = verified.state === 'PAGINATION_VERIFIED'
        if (verified.complete) {
          result.completeness = 'complete'
        }
        if (verified.listingIndexComplete && verified.records.length) options.onVerifiedScopedListings?.(target, verified.records, scope)
        return finish(verified.state, verified.reason)
      }
    }
    if (!boards.size) await options.onUnresolvedCareer?.(target, career, page)
    if (boards.size !== 1) return finish(boards.size ? 'MANUAL_REVIEW' : result.providers.length ? 'PROVIDER_DETECTED' : 'MANUAL_REVIEW',
      boards.size ? 'ambiguous_board_evidence' : result.providers.length ? 'no_supported_public_board_contract_from_observed_url' : 'no_documented_board')

    const [board] = boards.values()
    result.adapter = board.provider.name
    // The stage-two adapters in this file correspond to existing production ATS
    // families. Board ownership and registry enablement are independent.
    result.productionAdapterImplemented = true
    result.endpoint = reportUrl(board.endpoint)
    const records = new Map<string, VerifiedListing>()
    const observedIds = new Set<string>()
    let detailRequests = 0
    let offset = 0
    let total: number | undefined
    for (let index = 0; index < maxPages; index++) {
      let response: Page
      try {
        // A listing redirect can switch contracts or destinations. The adapter
        // cannot certify the redirected board, so stop before making that request.
        response = await request(pageUrl(board, offset), 'listing', offset)
      } catch (error) {
        const reason = requestFailure(error)
        return finish(result.listingsVerified ? 'INCOMPLETE' : stateFor(reason), reason)
      }
      if (response.status !== 200) {
        const reason = redirects.has(response.status) ? 'redirect_listing_contract' : response.status === 503 && response.retryAfter
          ? 'retry_after' : 'listing_http_status'
        return finish(result.listingsVerified ? 'INCOMPLETE' : stateFor(reason, response.status), reason)
      }
      result.endpointAccessible = true
      if (response.truncated) return finish('INCOMPLETE', 'listing_response_truncated')
      if (response.contentType !== 'application/json') {
        const restricted = inspectPage(response, board.endpoint).classification === 'BLOCKED_OR_RESTRICTED'
        return finish(restricted ? 'BLOCKED' : result.listingsVerified ? 'INCOMPLETE' : 'ENDPOINT_ACCESSIBLE',
          restricted ? 'listing_restriction_marker' : 'unexpected_content_type')
      }

      let payload: unknown
      try { payload = JSON.parse(response.body) } catch {
        return finish(result.listingsVerified ? 'INCOMPLETE' : 'ENDPOINT_ACCESSIBLE', 'invalid_json')
      }
      const fields = object(payload)
      const parsed = !fields.error && !fields.errors ? board.provider.parse(payload, offset, board) : undefined
      if (!parsed) return finish(result.listingsVerified ? 'INCOMPLETE' : 'ENDPOINT_ACCESSIBLE', 'invalid_listing_contract')
      result.pagesParsed++
      if (index === 0) total = parsed.total
      if (parsed.total !== total) return finish('INCOMPLETE', 'listing_total_changed')
      if (!parsed.count && !offset) {
        if (parsed.total === 0 && parsed.done) {
          result.completeness = 'complete'
          return finish('ENDPOINT_ACCESSIBLE', 'explicit_empty_board')
        }
        return finish('ENDPOINT_ACCESSIBLE', 'empty_board')
      }

      let invalid = false
      let detailLimit = false
      let duplicate = false
      let added = 0
      for (const listing of parsed.records) {
        const rawId = recordId(listing)
        if (!rawId) {
          invalid = true
          continue
        }
        if (observedIds.has(rawId.toLowerCase())) {
          duplicate = true
          continue
        }
        observedIds.add(rawId.toLowerCase())
        let validated = validateListing(listing, board)
        const detail = !validated && listing.application == null ? board.provider.detail?.(board, rawId) : undefined
        if (detail) {
          if (detailRequests >= maxDetails) detailLimit = true
          else {
            detailRequests++
            try {
              const response = await request(detail, 'detail')
              if (response.status !== 200) return finish('INCOMPLETE', 'application_detail_http_status')
              if (response.truncated || response.contentType !== 'application/json') return finish('INCOMPLETE', 'application_detail_invalid_response')
              const data = object(JSON.parse(response.body))
              const detailBoard = object(data.company).identifier
              if (String(data.id) === rawId && data.active !== false && !data.error && !data.errors &&
                  (detailBoard === undefined || typeof detailBoard === 'string' &&
                    detailBoard.toLowerCase() === board.token.toLowerCase())) {
                validated = validateListing({ ...listing, application: data.applyUrl,
                  employerBoard: listing.employerBoard ?? object(data.company).identifier,
                  description: Object.values(object(object(data.jobAd).sections)).map(section => object(section).text)
                    .filter(value => typeof value === 'string').join(' ') || listing.description,
                }, board)
              }
            } catch (error) {
              return finish('INCOMPLETE', error instanceof SyntaxError ? 'application_detail_invalid_response' : requestFailure(error))
            }
          }
        }
        if (!validated) invalid = true
        else {
          records.set(validated.id, validated)
          result.uniqueListings = records.size
          result.listingsVerified = true
          added++
        }
      }
      if (duplicate) return finish('INCOMPLETE', added ? 'duplicate_listing_id' : 'pagination_no_progress')
      if (detailLimit) return finish('INCOMPLETE', 'application_detail_limit')
      if (invalid) return finish('INCOMPLETE', 'invalid_job_identity_title_or_application_url')
      if (parsed.done && (total === undefined || records.size === total)) {
        result.completeness = 'complete'
        if (records.size) await options.onVerifiedListings?.(target, board, career, [...records.values()], { finalPage: page, redirectSources, links: [...links.values()] })
        result.paginationVerified = board.provider.pagination === 'offset' && index > 0
        return finish(result.paginationVerified ? 'PAGINATION_VERIFIED' : 'LISTINGS_VERIFIED',
          result.paginationVerified ? 'pagination_contract_satisfied' : 'single_response_contract_satisfied')
      }
      if (!parsed.count || board.provider.pagination === 'single_response') return finish('INCOMPLETE', 'listing_completeness_not_established')
      offset += parsed.count
    }
    return finish('INCOMPLETE', 'page_limit')
  }

  const results = new Array<VerificationResult>(targets.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(targets.length, WORKERS) }, async () => {
    while (next < targets.length) {
      const index = next++
      results[index] = await verify(targets[index])
    }
  }))

  const counts: Record<State, number> = {
    PROVIDER_DETECTED: 0, ENDPOINT_ACCESSIBLE: 0, LISTINGS_VERIFIED: 0, PAGINATION_VERIFIED: 0,
    INCOMPLETE: 0, BLOCKED: 0, UNAVAILABLE: 0, MANUAL_REVIEW: 0,
  }
  for (const result of results) counts[result.state]++
  const reviewCandidates = results.filter(result => !result.productionSourceEnabled && result.listingsVerified && result.completeness === 'complete')
    .map(({ id, adapter, state, uniqueListings }) => ({ id, adapter, state, uniqueListings }))
    .sort((a, b) => Number(b.state === 'PAGINATION_VERIFIED') - Number(a.state === 'PAGINATION_VERIFIED') ||
      b.uniqueListings - a.uniqueListings || a.id.localeCompare(b.id))
  const providerSummary = [...new Set(results.flatMap(result => result.providers))].map(provider => {
    const detected = results.filter(result => result.providers.includes(provider))
    const probed = detected.filter(result => result.adapter === provider)
    return { provider, detected: detected.length, uncovered: detected.filter(result => !result.productionSourceEnabled).length,
      accessible: probed.filter(result => result.endpointAccessible).length,
      listingsVerified: probed.filter(result => result.listingsVerified).length,
      paginationVerified: probed.filter(result => result.paginationVerified).length,
      completeReviewCandidates: reviewCandidates.filter(result => result.adapter === provider).length }
  }).sort((a, b) => b.completeReviewCandidates - a.completeReviewCandidates || b.uncovered - a.uncovered ||
    a.provider.localeCompare(b.provider))
  return { schemaVersion: 1, verifiedAt, total: results.length, counts, providerSummary, reviewCandidates, results }
}
