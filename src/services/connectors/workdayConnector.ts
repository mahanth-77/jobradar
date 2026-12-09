import { WORKDAY_MAX_CONCURRENT_REQUESTS, WORKDAY_MIN_REQUEST_INTERVAL_MS, MAX_TIMER_DELAY_MS, type WorkdayCanaryScheduler } from './workdayCanaryScheduler'
import { workdayDiagnostics, type WorkdayAttemptTiming, type WorkdayRequestTiming } from './workdayDiagnostics'
import { isCachedListingResponse } from './listingResponse'
import { workdayJobIdentity } from '../storage/jobIdentity'
import type {
  JobListing,
  JobCategory,
  WorkArrangement,
  RemoteEligibility,
  EmploymentType,
} from '../../types/job'
import type { JobSource } from '../../types/source'
import type { IJobSourceConnector, ConnectorScanResult } from './types'
import { sanitizeHtmlContent } from './greenhouseConnector'
import { isSoftwareEngineeringRole } from '../verification/roleClassifier'
import { evaluateCandidateEligibility } from '../verification/eligibilityClassifier'

export interface WorkdayJobPostingSummary {
  title: string
  externalPath: string
  locationsText?: string
  postedOn?: string
  bulletFields?: string[]
  subStartDate?: string
}

export interface WorkdayApiResponse {
  total: number
  jobPostings: WorkdayJobPostingSummary[]
}

export interface WorkdayJobDetailResponse {
  jobPostingInfo?: {
    id?: string
    title?: string
    jobDescription?: string
    location?: string
    additionalLocations?: string[]
    postedOn?: string
    startDate?: string
    timeType?: string
    jobReqId?: string
    country?: string
    canApply?: boolean
    externalUrl?: string
  }
}

type WorkdayRequestKind = WorkdayRequestTiming['kind']

interface WorkdayRequestContext {
  page?: number
  detail?: number
  last?: WorkdayRequestTiming
}

export interface WorkdayMeasurement {
  requests: Record<WorkdayRequestKind, { started: number; rateLimited: number; exhausted: number }>
  cooldownTimerArms: number
  cooldownTimerDelayMs: number
  queuedDeadlineExpirations: number
  queuedDeadlineExpirationsDuringCooldown: number
  attemptTimeouts: number
}

export interface WorkdayConnectorOptions {
  tenant: string
  host: string
  site: string
  employerName: string
  sourceInfo: JobSource
  customFetch?: typeof fetch
  maxResults?: number
  measurement?: WorkdayMeasurement
  canaryScheduler?: WorkdayCanaryScheduler
  /** Minimum delay between scheduled requests; defaults to zero for injected fetches and 250 ms for native fetch. */
  requestMinIntervalMs?: number
}

/**
 * Parses Workday location strings into work arrangement, remote status, and allowed countries.
 */
export function parseWorkdayLocations(locationsText?: string, detailLocation?: string, additionalLocations?: string[]): {
  workArrangement: WorkArrangement
  remoteEligibility: RemoteEligibility
  locationString: string
  allowedCountries: string[]
} {
  const locSet = new Set<string>()
  if (locationsText && locationsText !== '2 Locations' && locationsText !== 'Multiple Locations') {
    locSet.add(locationsText)
  }
  if (detailLocation) locSet.add(detailLocation)
  if (Array.isArray(additionalLocations)) {
    for (const l of additionalLocations) {
      if (l) locSet.add(l)
    }
  }

  const allLocs = Array.from(locSet)
  const combined = allLocs.join('; ') || 'Unspecified'
  const lower = combined.toLowerCase()

  const allowedCountries: string[] = []
  const indiaKeywords = [
    'india', 'bengaluru', 'bangalore', 'hyderabad', 'pune', 'mumbai',
    'gurgaon', 'gurugram', 'noida', 'chennai', 'karnataka', 'delhi'
  ]
  const usKeywords = ['united states', 'usa', 'us', 'california', 'texas', 'washington', 'new york']

  if (indiaKeywords.some(k => lower.includes(k))) allowedCountries.push('India')
  if (usKeywords.some(k => lower.includes(k))) allowedCountries.push('United States')

  let workArrangement: WorkArrangement = 'on_site'
  let remoteEligibility: RemoteEligibility = 'not_remote'

  if (lower.includes('remote') || lower.includes('virtual') || lower.includes('work from home')) {
    if (lower.includes('hybrid')) {
      workArrangement = 'hybrid'
      remoteEligibility = 'not_remote'
    } else {
      workArrangement = 'remote'
      remoteEligibility = allowedCountries.length === 1 && allowedCountries[0] === 'India'
        ? 'india_only'
        : allowedCountries.length > 0 ? 'restricted_regions' : 'open_worldwide'
    }
  } else if (lower.includes('hybrid')) {
    workArrangement = 'hybrid'
    remoteEligibility = 'not_remote'
  }

  return {
    workArrangement,
    remoteEligibility,
    locationString: combined,
    allowedCountries: allowedCountries.length > 0 ? allowedCountries : ['Unspecified'],
  }
}

/**
 * Normalizes Workday timeType string to JobRadar EmploymentType.
 */
export function normalizeWorkdayEmploymentType(title: string, _timeType?: string): EmploymentType {
  const t = title.toLowerCase()
  if (t.includes('intern') || t.includes('co-op') || t.includes('trainee')) return 'internship'
  if (t.includes('graduate') || t.includes('university grad') || t.includes('apprentice') || t.includes('new grad')) return 'graduate_program'
  return 'full_time'
}

const workdayRequestQueue: Array<{ run: () => void; minIntervalMs: number; measurement?: WorkdayMeasurement }> = []
let activeWorkdayRequests = 0
let lastWorkdayRequestStartedAt = 0
let workdayCooldownUntil = 0
let cooldownStartedAt = 0
let previousCooldownMs = 0

// Integrate the union of cooldown windows so overlapping 429s count only once.
export function workdayCooldownElapsed(now: number): number {
  return previousCooldownMs + Math.max(0, Math.min(now, workdayCooldownUntil) - cooldownStartedAt)
}
let workdayQueueTimer: ReturnType<typeof setTimeout> | undefined

function parseRetryAfterMs(header: string | null, now: number): number | null {
  if (!header) return null
  // Also accept fractional decimal seconds. Overflow means the wait outlives this process.
  if (/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(header)) return Number(header) * 1000

  // Date.parse also accepts non-HTTP values such as "-1" and slash-form dates.
  const httpDate = /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/
  const rfc850Date = /^[A-Za-z]+, \d{2}-[A-Za-z]{3}-\d{2} \d{2}:\d{2}:\d{2} GMT$/
  const asctimeDate = /^[A-Za-z]{3} [A-Za-z]{3} (?: \d|\d{2}) \d{2}:\d{2}:\d{2} \d{4}$/
  const isAsctime = asctimeDate.test(header)
  if (!httpDate.test(header) && !rfc850Date.test(header) && !isAsctime) return null
  const retryAt = Date.parse(isAsctime ? `${header} GMT` : header)
  return Number.isFinite(retryAt) ? Math.max(0, retryAt - now) : null
}

function drainWorkdayRequestQueue(): void {
  if (workdayQueueTimer) return

  while (activeWorkdayRequests < WORKDAY_MAX_CONCURRENT_REQUESTS && workdayRequestQueue.length > 0) {
    const nextRequest = workdayRequestQueue[0]
    const minIntervalMs = nextRequest?.minIntervalMs ?? WORKDAY_MIN_REQUEST_INTERVAL_MS
    const waitMs = Math.max(
      0,
      lastWorkdayRequestStartedAt + minIntervalMs - Date.now(),
      workdayCooldownUntil - Date.now()
    )
    if (waitMs > 0) {
      const timerDelay = Math.min(waitMs, MAX_TIMER_DELAY_MS)
      if (nextRequest.measurement && workdayCooldownUntil > Date.now()) {
        nextRequest.measurement.cooldownTimerArms++
        nextRequest.measurement.cooldownTimerDelayMs += timerDelay
      }
      workdayQueueTimer = setTimeout(() => {
        workdayQueueTimer = undefined
        drainWorkdayRequestQueue()
      }, timerDelay)
      return
    }

    const queuedRequest = workdayRequestQueue.shift()
    if (!queuedRequest) return
    activeWorkdayRequests++
    lastWorkdayRequestStartedAt = Date.now()
    queuedRequest.run()
  }
}

function scheduleWorkdayRequest<T>(
  request: () => Promise<T>,
  onResponse?: (value: T) => void,
  minIntervalMs = WORKDAY_MIN_REQUEST_INTERVAL_MS,
  signal?: AbortSignal,
  measurement?: WorkdayMeasurement
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    signal?.throwIfAborted()
    const entry = { minIntervalMs, measurement, run: () => {
      signal?.removeEventListener('abort', cancelQueued)
      void Promise.resolve()
        .then(() => {
          signal?.throwIfAborted()
          return request()
        })
        .then(value => {
          onResponse?.(value)
          resolve(value)
        }, reject)
        .finally(() => {
          activeWorkdayRequests--
          drainWorkdayRequestQueue()
        })
    } }
    function cancelQueued() {
      const index = workdayRequestQueue.indexOf(entry)
      if (index >= 0) {
        workdayRequestQueue.splice(index, 1)
        // Measured requests only receive the engine's attempt deadline signal.
        if (measurement) {
          measurement.queuedDeadlineExpirations++
          if (workdayCooldownUntil > Date.now()) measurement.queuedDeadlineExpirationsDuringCooldown++
        }
      }
      if (!workdayRequestQueue.length && workdayQueueTimer) {
        clearTimeout(workdayQueueTimer)
        workdayQueueTimer = undefined
      }
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', cancelQueued, { once: true })
    workdayRequestQueue.push(entry)
    drainWorkdayRequestQueue()
  })
}


/**
 * Production connector for Workday unauthenticated public CXS APIs.
 * Endpoint pattern: POST https://<tenant>.<host>.myworkdayjobs.com/wday/cxs/<tenant>/<site>/jobs
 */
export class WorkdayConnector implements IJobSourceConnector {
  public readonly sourceInfo: JobSource
  public readonly tenant: string
  public readonly host: string
  public readonly site: string
  public readonly employerName: string
  private readonly customFetch?: typeof fetch
  private readonly maxResults: number
  private readonly measurement?: WorkdayMeasurement
  private readonly canaryScheduler?: WorkdayCanaryScheduler
  private readonly requestMinIntervalMs: number

  constructor(options: WorkdayConnectorOptions) {
    this.sourceInfo = options.sourceInfo
    this.tenant = options.tenant
    this.host = options.host
    this.site = options.site
    this.employerName = options.employerName
    this.customFetch = options.customFetch
    this.measurement = options.measurement
    this.canaryScheduler = options.canaryScheduler
    this.maxResults = options.maxResults || 500
    this.requestMinIntervalMs = options.requestMinIntervalMs ?? (options.customFetch ? 0 : WORKDAY_MIN_REQUEST_INTERVAL_MS)
  }

  private get fetchFn(): typeof fetch {
    return this.customFetch || (typeof fetch !== 'undefined' ? fetch : (globalThis.fetch as typeof fetch))
  }

  cooldownElapsed(now: number): number {
    return this.canaryScheduler?.cooldownElapsed(this.tenant, now) ?? workdayCooldownElapsed(now)
  }

  private async fetchWithRateLimit(
    input: RequestInfo | URL,
    init?: RequestInit,
    kind?: WorkdayRequestKind,
    onThrottle?: () => void,
    context?: WorkdayRequestContext
  ): Promise<Response> {
    // A first-page 429 is a tenant-level admission failure in the read-only canary.
    // Retrying it three times consumed budget without recovering any of the four
    // repeatedly throttled tenants in the December 9 observation. Keep the
    // production retry policy and later-page/detail recovery behavior unchanged.
    const maxRetries = this.canaryScheduler && kind === 'firstPage' ? 0 : 3
    // Redirects would cause additional HTTP requests outside the canary gate.
    const requestInit = this.canaryScheduler ? { ...init, redirect: 'error' as const } : init
    const counters = kind && this.measurement?.requests[kind]

    const diagnostics = kind && init?.signal ? workdayDiagnostics.get(init.signal) : undefined
    for (let attempt = 0; ; attempt++) {
      let timing: WorkdayRequestTiming | undefined
      if (diagnostics && kind) {
        const queuedAtMs = Date.now()
        timing = {
          kind, page: context?.page, detail: context?.detail, retry: attempt,
          queuedAtMs, cooldownAtEnqueueMs: this.cooldownElapsed(queuedAtMs),
        }
        diagnostics.requests.push(timing)
        if (context) context.last = timing
      }
      let response: Response
      const request = () => {
        if (counters) counters.started++
        if (timing) {
          const now = Date.now()
          timing.startedAtMs = timing.queueEndedAtMs = now
          timing.cooldownWaitMs = this.cooldownElapsed(now) - timing.cooldownAtEnqueueMs
        }
        return this.fetchFn(input, requestInit)
      }
      const onResponse = (value: Response) => {
        if (timing) {
          timing.headersAtMs = Date.now()
          timing.status = value.status
        }
        if (!(value instanceof Response) || value.status !== 429) return

        if (counters) {
          counters.rateLimited++
          if (attempt >= maxRetries) counters.exhausted++
        }
        const now = Date.now()
        const retryDelayMs = parseRetryAfterMs(value.headers.get('Retry-After'), now)

        // Apply cooldown before releasing the queue slot.
        const backoffMs = Math.min(30_000, 1_000 * 2 ** attempt)
        const cooldownMs = (retryDelayMs ?? backoffMs) + Math.floor(Math.random() * 250)
        const proposedCooldownUntil = now + cooldownMs
        if (this.canaryScheduler) {
          this.canaryScheduler.record429(this.tenant, now, proposedCooldownUntil, retryDelayMs !== null, {
            headers: value.headers,
            attempt: attempt + 1,
            category: kind ?? (init?.method === 'HEAD' ? 'verification' : 'health'),
          })
        } else {
          if (now >= workdayCooldownUntil) {
            previousCooldownMs = workdayCooldownElapsed(now)
            cooldownStartedAt = now
          }
          workdayCooldownUntil = Math.max(workdayCooldownUntil, proposedCooldownUntil)
        }
        if (timing) {
          timing.retryAfterMs = retryDelayMs === Infinity ? 'overflow' : retryDelayMs
          timing.cooldownStartedAtMs = now
          timing.cooldownUntilMs = proposedCooldownUntil === Infinity ? 'overflow' : proposedCooldownUntil
        }
      }
      try {
        response = this.canaryScheduler
          ? await this.canaryScheduler.schedule(this.tenant, request, onResponse, init?.signal ?? undefined, diagnostics?.deadlineAtMs)
          : await scheduleWorkdayRequest(request, onResponse, this.requestMinIntervalMs, init?.signal ?? undefined, kind ? this.measurement : undefined)
      } finally {
        if (timing) {
          const now = Date.now()
          timing.queueEndedAtMs ??= now
          timing.cooldownWaitMs ??= this.cooldownElapsed(now) - timing.cooldownAtEnqueueMs
          if (timing.startedAtMs !== undefined) timing.headersAtMs ??= now
        }
      }
      if (response.status === 429) onThrottle?.()
      if (response.status !== 429 || attempt >= maxRetries) return response
      if (response.body) await response.body.cancel().catch(() => undefined)
    }
  }

  private async readJson<T>(response: Response, timing: WorkdayRequestTiming): Promise<T> {
    timing.bodyStartedAtMs = Date.now()
    try {
      return (await response.json()) as T
    } finally {
      timing.bodyEndedAtMs = Date.now()
    }
  }

  private get baseUrl(): string {
    return `https://${this.tenant}.${this.host}.myworkdayjobs.com/wday/cxs/${this.tenant}/${this.site}`
  }

  private jobPageUrl(externalPath: string): string {
    return `https://${this.tenant}.${this.host}.myworkdayjobs.com/en-US/${this.site}${externalPath}`
  }

  async checkHealth(): Promise<{ healthy: boolean; message: string }> {
    const url = `${this.baseUrl}/jobs`
    try {
      const res = await this.fetchWithRateLimit(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept': 'application/json',
        },
        body: JSON.stringify({ appliedFacets: {}, limit: 1, offset: 0, searchText: '' }),
      })
      if (!res.ok) {
        return { healthy: false, message: `Workday returned HTTP ${res.status} for ${this.tenant}` }
      }
      const payload = (await res.json().catch(() => null)) as WorkdayApiResponse | null
      if (!payload || typeof payload.total !== 'number' || !Array.isArray(payload.jobPostings)) {
        return { healthy: false, message: `Workday returned invalid or non-JSON response for ${this.tenant}` }
      }
      return {
        healthy: true,
        message: `Workday CXS API reachable for ${this.employerName} (${payload.total} total requisitions)`,
      }
    } catch (err: unknown) {
      return {
        healthy: false,
        message: `Network error contacting Workday CXS: ${err instanceof Error ? err.message : String(err)}`,
      }
    }
  }

  async fetchListings(_since?: Date, signal?: AbortSignal): Promise<ConnectorScanResult> {
    const startTime = Date.now()
    const url = `${this.baseUrl}/jobs`
    const result: ConnectorScanResult = {
      sourceId: this.sourceInfo.id,
      itemsProcessed: 0,
      validListings: [],
      errors: [],
      durationMs: 0,
    }

    const diagnostics = signal && workdayDiagnostics.get(signal)
    let cleanObservation = true
    const onThrottle = () => { cleanObservation = false }
    try {
      // Step 1: Query Workday CXS for software opportunities with deep multi-page pagination
      const PAGE_SIZE = 20
      const MAX_PAGES = 25 // Up to 500 items per employer — balances coverage with latency/rate limits
      let offset = 0
      let page = 0
      let maxTotal: number | null = null
      let contradictoryTotal = false
      let sawIncreasingTotal = false
      let sawZeroWithPostingsBeforePositiveTotal = false
      const totalDiagnostics: string[] = []
      const postings: WorkdayJobPostingSummary[] = []
      const seenPaths = new Set<string>()
      const canaryPostings = this.canaryScheduler ? new Map<string, WorkdayJobPostingSummary>() : undefined

      if (diagnostics) diagnostics.paginationStartedAtMs = Date.now()
      while ((maxTotal === null || offset < maxTotal) && page < MAX_PAGES && postings.length < this.maxResults) {
        page++
        const fetchLimit = Math.min(PAGE_SIZE, this.maxResults - postings.length)
        const context: WorkdayRequestContext | undefined = diagnostics && { page }
        const response = await this.fetchWithRateLimit(url, {
          signal,
          method: 'POST',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'application/json',
          },
          body: JSON.stringify({
            appliedFacets: {},
            limit: fetchLimit,
            offset,
            searchText: '',
          }),
        }, page === 1 ? 'firstPage' : 'laterPage', onThrottle, context)

        if (isCachedListingResponse(response)) result.errors.push('Board response contains cached data')
        if (!response.ok || response.status === 206) {
          result.errors.push(`Workday API returned HTTP ${response.status} on page ${page} (offset: ${offset})`)
          break
        }

        const payload = context?.last
          ? await this.readJson<WorkdayApiResponse>(response, context.last)
          : (await response.json()) as WorkdayApiResponse
        if (!payload || !Array.isArray(payload.jobPostings)) {
          result.errors.push(`Invalid Workday payload schema on page ${page}: missing jobPostings array`)
          break
        }

        const reportedTotal = payload.total
        const validTotal = typeof reportedTotal === 'number' && Number.isSafeInteger(reportedTotal) && reportedTotal >= 0
        if (!validTotal || (maxTotal !== null && reportedTotal > maxTotal)) cleanObservation = false
        if (!validTotal) {
          if (maxTotal !== null) {
            contradictoryTotal = true
            totalDiagnostics.push(`page=${page}, offset=${offset}, reportedTotal=${String(reportedTotal)}, baselineTotal=${maxTotal}`)
          }
        } else if (reportedTotal === 0 && (payload.jobPostings.length > 0 || postings.length > 0)) {
          // A zero total paired with postings already observed is not a trustworthy empty-board signal.
          // Keep it as missing metadata; only a genuinely empty first response confirms an empty board.
          if (maxTotal === null && payload.jobPostings.length > 0) {
            sawZeroWithPostingsBeforePositiveTotal = true
            cleanObservation = false
          }
        } else if (maxTotal !== null && maxTotal > 0 && reportedTotal === 0) {
          // Workday commonly reports the real total on page one, then 0 on later pages.
          // Treat that later zero as omitted metadata, not evidence that the board shrank.
        } else if (maxTotal !== null && reportedTotal < maxTotal) {
          contradictoryTotal = true
          totalDiagnostics.push(`page=${page}, offset=${offset}, reportedTotal=${reportedTotal}, baselineTotal=${maxTotal}`)
        } else {
          if (maxTotal !== null && reportedTotal > maxTotal) sawIncreasingTotal = true
          maxTotal = maxTotal === null ? reportedTotal : Math.max(maxTotal, reportedTotal)
        }
        if (payload.jobPostings.length === 0) {
          break
        }

        for (const posting of payload.jobPostings) {
          if (canaryPostings) {
            const title = posting?.title
            const path = posting?.externalPath
            const location = posting?.locationsText
            const identity = typeof title === 'string' && title.trim() &&
              typeof path === 'string' && /^\/[^/?#\s\\][^\s\\]*$/.test(path) &&
              (location == null || typeof location === 'string')
              ? workdayJobIdentity(this.sourceInfo.id, this.jobPageUrl(path))
              : undefined

            if (!identity) {
              result.retrievalIncomplete = true
              result.errors.push('Malformed Workday listing or invalid posting identity')
            } else {
              const prior = canaryPostings.get(identity.sourceJobId)
              if (!prior) {
                canaryPostings.set(identity.sourceJobId, posting)
              } else if (prior.title.trim() !== title.trim() ||
                (prior.locationsText ?? '').trim() !== (location ?? '').trim()) {
                result.retrievalIncomplete = true
                result.errors.push('Conflicting Workday listings share a posting identity')
              }
            }
          }

          // Keep raw-path pagination bookkeeping separate from canary coverage.
          const key = posting?.externalPath
          if (key && seenPaths.has(key)) {
            cleanObservation = false
            continue
          }
          if (key) seenPaths.add(key)
          postings.push(posting)
        }
        offset += payload.jobPostings.length

        if (maxTotal !== null && offset >= maxTotal) {
          break
        }
      }

      if (diagnostics) diagnostics.paginationEndedAtMs = Date.now()
      const retrievedPostings = canaryPostings ? [...canaryPostings.values()] : postings
      result.itemsProcessed = retrievedPostings.length
      const uniqueCount = canaryPostings?.size ?? seenPaths.size
      if (maxTotal !== null && uniqueCount > maxTotal) cleanObservation = false
      if (sawZeroWithPostingsBeforePositiveTotal && maxTotal !== null && maxTotal > 0 && uniqueCount > maxTotal) {
        contradictoryTotal = true
        totalDiagnostics.push(`provider total ${maxTotal} is less than unique retrieved ${uniqueCount}`)
      }
      const confirmedEmpty = maxTotal === 0 && uniqueCount === 0
      const providerSaysMore = maxTotal !== null && uniqueCount < maxTotal
      const missingMetadata = maxTotal === null && !confirmedEmpty
      if (diagnostics) diagnostics.paginationComplete = maxTotal === uniqueCount && !contradictoryTotal &&
        !sawIncreasingTotal && result.errors.length === 0
      if (!confirmedEmpty && (providerSaysMore || contradictoryTotal || missingMetadata)) {
        result.retrievalIncomplete = true
        const reason = contradictoryTotal
          ? 'provider totals are contradictory or became invalid'
          : providerSaysMore
            ? `provider total ${maxTotal} exceeds unique retrieved ${uniqueCount}`
            : 'provider total is missing or invalid'
        const diagnosticSuffix = totalDiagnostics.length > 0
          ? `; total diagnostics: ${totalDiagnostics.join('; ')}`
          : ''
        result.errors.push(
          `Workday retrieval is incomplete (${reason}${diagnosticSuffix}). Jobs absent from this response will not be closed.`
        )
      }

      const nowIso = new Date().toISOString()

      // Step 2: Filter and prioritize postings for SWE roles
      interface SweItemCandidate {
        item: WorkdayJobPostingSummary
        category: JobCategory
        priorityScore: number
      }

      const candidateList: SweItemCandidate[] = []

      for (const item of retrievedPostings) {
        if (!item?.title || !item.externalPath) {
          result.errors.push('Malformed Workday listing title or external path')
          continue
        }

        // Quick title check for software engineering
        const roleEval = isSoftwareEngineeringRole(item.title)
        if (!roleEval.isSoftwareEngineering) {
          continue
        }

        const category = roleEval.category === 'non_technical' ? 'software_engineer' : roleEval.category

        // Priority calculation: India/remote locations and early career keywords get top priority for detail fetching
        const locLower = (item.locationsText || '').toLowerCase()
        const titleLower = item.title.toLowerCase()
        let priorityScore = 0

        const isIndia = ['india', 'bengaluru', 'bangalore', 'hyderabad', 'pune', 'mumbai', 'gurgaon', 'gurugram', 'noida', 'chennai'].some(k => locLower.includes(k))
        if (isIndia) priorityScore += 100
        if (locLower.includes('remote') || locLower.includes('virtual')) priorityScore += 50
        if (titleLower.includes('intern') || titleLower.includes('graduate') || titleLower.includes('trainee') || titleLower.includes('fresher') || titleLower.includes('junior') || titleLower.includes('associate') || titleLower.includes('entry')) {
          priorityScore += 30
        }

        candidateList.push({ item, category, priorityScore })
      }

      // Sort candidate list by priority score descending so India/early-career roles get details first
      candidateList.sort((a, b) => b.priorityScore - a.priorityScore)

      // Fetch full description for top 50 prioritized candidates using bounded concurrency (batch of 5)
      const detailMap = new Map<string, { description: string; detailLocation?: string; additionalLocations?: string[]; timeType?: string }>()
      const itemsToFetch = candidateList.slice(0, 50)
      if (diagnostics) diagnostics.detailsPlanned = itemsToFetch.length
      const BATCH_SIZE = 5

      for (let i = 0; i < itemsToFetch.length; i += BATCH_SIZE) {
        signal?.throwIfAborted()
        const batch = itemsToFetch.slice(i, i + BATCH_SIZE)
        await Promise.all(
          batch.map(async (cand, index) => {
            const detail: WorkdayAttemptTiming['details'][number] | undefined = diagnostics && { startedAtMs: Date.now() }
            const context: WorkdayRequestContext | undefined = diagnostics && { detail: i + index + 1 }
            if (detail) diagnostics?.details.push(detail)
            try {
              const detailUrl = `${this.baseUrl}${cand.item.externalPath}`
              const detailRes = await this.fetchWithRateLimit(detailUrl, {
                signal,
                headers: {
                  'Accept': 'application/json',
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                },
              }, 'detail', onThrottle, context)
              if (!detailRes.ok) cleanObservation = false
              if (detailRes.ok) {
                const detailJson = context?.last
                  ? await this.readJson<WorkdayJobDetailResponse>(detailRes, context.last)
                  : (await detailRes.json()) as WorkdayJobDetailResponse
                if (!detailJson.jobPostingInfo) cleanObservation = false
                if (detailJson.jobPostingInfo) {
                  const info = detailJson.jobPostingInfo
                  const description = info.jobDescription ? sanitizeHtmlContent(info.jobDescription) : ''
                  if (this.canaryScheduler && (
                    typeof info !== 'object' || Array.isArray(info) ||
                    [info.jobDescription, info.location, info.timeType].some(value => value != null && typeof value !== 'string') ||
                    (info.additionalLocations != null && (!Array.isArray(info.additionalLocations) ||
                      info.additionalLocations.some(location => typeof location !== 'string')))
                  )) throw new Error('Invalid Workday detail fields')
                  detailMap.set(cand.item.externalPath, {
                    description,
                    detailLocation: info.location,
                    additionalLocations: info.additionalLocations,
                    timeType: info.timeType,
                  })
                  if (diagnostics) diagnostics.detailsCompleted++
                }
              }
            } catch {
              cleanObservation = false
            } finally {
              if (detail) detail.endedAtMs = Date.now()
            }
          })
        )
      }

      signal?.throwIfAborted()

      // Step 3: Construct JobListing records
      for (const cand of candidateList) {
        const item = cand.item
        const category = cand.category
        const detail = detailMap.get(item.externalPath)

        const description = detail?.description || ''
        const detailLocation = detail?.detailLocation
        const additionalLocations = detail?.additionalLocations
        const timeType = detail?.timeType

        const { workArrangement, remoteEligibility, locationString, allowedCountries } =
          parseWorkdayLocations(item.locationsText, detailLocation, additionalLocations)

        const experienceCriteria = evaluateCandidateEligibility(item.title, description)
        const employmentType =
          normalizeWorkdayEmploymentType(item.title, timeType) === 'internship' || experienceCriteria.fresherCategory === 'eligible_internship'
            ? 'internship'
            : experienceCriteria.accepts2026 && experienceCriteria.maxExperienceYears === 0
            ? 'graduate_program'
            : 'full_time'

        const publicJobPageUrl = this.jobPageUrl(item.externalPath)
        const directApplyUrl = `${publicJobPageUrl}/apply`

        const tags: string[] = []
        if (remoteEligibility === 'open_worldwide') tags.push('Worldwide Remote')
        if (allowedCountries.includes('India')) tags.push('India Eligible')
        if (experienceCriteria.accepts2026) tags.push('2026 Batch Eligible')
        if (experienceCriteria.acceptsFreshers) tags.push('Fresher Eligible')
        if (/(?:java|spring\s*boot|spring\s*framework)/i.test(`${item.title} ${description}`)) tags.push('Java / Spring')

        const identity = workdayJobIdentity(this.sourceInfo.id, publicJobPageUrl)
        if (!identity) throw new Error('Invalid Workday posting URL')

        const listing: JobListing = {
          ...identity,
          sourceId: this.sourceInfo.id,
          sourceName: this.sourceInfo.name,
          title: item.title.trim(),
          employer: this.employerName,
          description: description
            ? (description.slice(0, 360).trim() + (description.length > 360 ? '...' : ''))
            : `Software engineering opportunity at ${this.employerName}. View full qualifications on official Workday portal.`,
          category,
          experienceLevel: experienceCriteria.level,
          experienceLabel: experienceCriteria.label,
          isExperienceUnspecified: experienceCriteria.isUnspecified,
          fresherCategory: experienceCriteria.fresherCategory,
          eligibility: {
            summary: experienceCriteria.summary,
            sourceQuote: experienceCriteria.sourceQuote,
            accepts2026Grads: experienceCriteria.accepts2026,
            acceptsFreshers: experienceCriteria.acceptsFreshers,
            maxExperienceYearsRequired: experienceCriteria.maxExperienceYears,
          },
          employmentType,
          workArrangement,
          remoteEligibility,
          allowedCountries,
          location: locationString,
          originalSourceUrl: publicJobPageUrl,
          employerApplyUrl: directApplyUrl,
          destinationType: 'exact_job_page',
          firstDiscoveredAt: nowIso,
          lastCheckedAt: nowIso,
          lastChangedAt: nowIso,
          verificationStatus: 'Verified',
          lastVerificationResult: `Discovered from verified public Workday CXS feed (${this.tenant}.${this.host}.myworkdayjobs.com). Evaluated experience: ${experienceCriteria.label}.`,
          tags,
          isSampleData: false,
        }

        result.validListings.push(listing)
      }

      result.durationMs = Date.now() - startTime
      if (cleanObservation && !result.errors.length && !result.retrievalIncomplete) result.freshListingSourceId = this.sourceInfo.id
      return result
    } catch (err: unknown) {
      if (diagnostics?.paginationStartedAtMs !== undefined) diagnostics.paginationEndedAtMs ??= Date.now()
      result.errors.push(`Error executing Workday scan: ${err instanceof Error ? err.message : String(err)}`)
      result.durationMs = Date.now() - startTime
      return result
    }
  }

  async verifyListing(_sourceJobId: string, originalUrl: string): Promise<{ isOpen: boolean; evidence?: string }> {
    try {
      const res = await this.fetchWithRateLimit(originalUrl, { method: 'HEAD' })
      if (res.status === 200) {
        return { isOpen: true, evidence: 'Requisition active on public Workday careers portal' }
      }
      return { isOpen: false, evidence: `Workday returned HTTP ${res.status}` }
    } catch (err: unknown) {
      return { isOpen: false, evidence: `Connection error verifying listing: ${err instanceof Error ? err.message : String(err)}` }
    }
  }
}
