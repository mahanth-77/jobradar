import { isCachedListingResponse } from './listingResponse'
import type {
  JobListing,
  JobCategory,
  WorkArrangement,
  RemoteEligibility,
} from '../../types/job'
import type { JobSource } from '../../types/source'
import type { IJobSourceConnector, ConnectorScanResult } from './types'
import { sanitizeHtmlContent } from './greenhouseConnector'
import { isSoftwareEngineeringRole } from '../verification/roleClassifier'
import { evaluateCandidateEligibility } from '../verification/eligibilityClassifier'

export interface SmartRecruitersLocation {
  city?: string
  region?: string
  country?: string
  remote?: boolean
}

export interface SmartRecruitersItem {
  id: string
  name: string
  uuid?: string
  releasedDate?: string
  location?: SmartRecruitersLocation
  industry?: { id: string; label: string }
  department?: { id: string; label: string }
  function?: { id: string; label: string }
  experienceLevel?: { id: string; label: string }
  typeOfEmployment?: { id: string; label: string }
  refNumber?: string
  creator?: { name: string }
}

export interface SmartRecruitersDetail {
  id: string
  name: string
  active?: boolean
  releasedDate?: string
  location?: SmartRecruitersLocation
  experienceLevel?: { id: string; label: string }
  typeOfEmployment?: { id: string; label: string }
  department?: { id: string; label: string }
  function?: { id: string; label: string }
  jobAd?: {
    sections?: {
      companyDescription?: { title?: string; text?: string }
      jobDescription?: { title?: string; text?: string }
      qualifications?: { title?: string; text?: string }
      additionalInformation?: { title?: string; text?: string }
    }
  }
  postingUrl?: string
  applyUrl?: string
}

// In-memory description detail cache to prevent redundant HTTP requests across scans
const srDetailCache = new Map<string, SmartRecruitersDetail>()

export interface SmartRecruitersListResponse {
  totalFound: number
  offset: number
  limit: number
  content: SmartRecruitersItem[]
}

const INDIA_LOCATIONS = [
  'india',
  'bengaluru',
  'bangalore',
  'hyderabad',
  'chennai',
  'pune',
  'mumbai',
  'gurgaon',
  'gurugram',
  'noida',
  'delhi',
  'new delhi',
  'kolkata',
  'ahmedabad',
  'kochi',
  'cochin',
  'kerala',
  'karnataka',
  'tamil nadu',
  'telangana',
  'maharashtra',
  'haryana',
]

export function parseSmartRecruitersLocation(
  loc?: SmartRecruitersLocation
): {
  workArrangement: WorkArrangement
  remoteEligibility: RemoteEligibility
  locationString: string
  allowedCountries: string[]
} {
  const city = loc?.city?.trim() || ''
  const region = loc?.region?.trim() || ''
  const country = loc?.country?.trim().toLowerCase() || ''
  const isRemote = Boolean(loc?.remote)

  const parts: string[] = []
  if (city) parts.push(city)
  if (region && region !== city) parts.push(region)
  if (country) {
    if (country === 'in') parts.push('India')
    else if (country === 'us') parts.push('United States')
    else if (country === 'gb') parts.push('United Kingdom')
    else parts.push(country.toUpperCase())
  }

  const locationString = parts.length > 0 ? parts.join(', ') : 'Unspecified'
  const locLower = `${locationString} ${country}`.toLowerCase()

  const allowedCountries: string[] = []
  const isIndia =
    country === 'in' || INDIA_LOCATIONS.some(c => locLower.includes(c))
  if (isIndia) allowedCountries.push('India')
  if (country === 'us' || locLower.includes('united states') || locLower.includes('usa')) allowedCountries.push('United States')
  if (country === 'gb' || locLower.includes('united kingdom')) allowedCountries.push('United Kingdom')

  if (isRemote) {
    if (locLower.includes('worldwide') || locLower.includes('anywhere') || locLower.includes('global')) {
      return {
        workArrangement: 'remote',
        remoteEligibility: 'open_worldwide',
        locationString: `Remote (${locationString})`,
        allowedCountries: allowedCountries.length > 0 ? allowedCountries : ['Worldwide', 'India'],
      }
    }
    if (isIndia) {
      return {
        workArrangement: 'remote',
        remoteEligibility: 'india_only',
        locationString: `Remote (${locationString})`,
        allowedCountries: ['India'],
      }
    }
    return {
      workArrangement: 'remote',
      remoteEligibility: 'restricted_regions',
      locationString: `Remote (${locationString})`,
      allowedCountries: allowedCountries.length > 0 ? allowedCountries : ['Unspecified'],
    }
  }

  return {
    workArrangement: 'on_site',
    remoteEligibility: 'not_remote',
    locationString,
    allowedCountries: allowedCountries.length > 0 ? allowedCountries : ['Unspecified'],
  }
}

export function classifySmartRecruitersCategory(
  title: string,
  _department?: string,
  typeOfEmployment?: string
): JobCategory {
  const t = title.toLowerCase()
  const empType = (typeOfEmployment || '').toLowerCase()

  if (
    t.includes('intern') ||
    t.includes('graduate') ||
    t.includes('trainee') ||
    t.includes('apprentice') ||
    empType.includes('internship')
  ) {
    return 'internship_graduate_program'
  }
  if (t.includes('qa') || t.includes('test') || t.includes('sdet') || t.includes('quality')) {
    return 'sdet_qa_automation'
  }
  if (
    t.includes('devops') ||
    t.includes('site reliability') ||
    t.includes('sre') ||
    t.includes('platform') ||
    t.includes('infrastructure') ||
    t.includes('cloud')
  ) {
    return 'devops_platform'
  }
  if (t.includes('frontend') || t.includes('front end') || t.includes('ui') || t.includes('web developer')) {
    return 'frontend_developer'
  }
  if (t.includes('fullstack') || t.includes('full stack') || t.includes('full-stack')) {
    return 'fullstack_developer'
  }
  if (t.includes('java')) {
    return 'java_backend'
  }
  if (t.includes('backend') || t.includes('back end') || t.includes('server') || t.includes('api')) {
    return 'backend_developer'
  }
  if (t.includes('mobile') || t.includes('android') || t.includes('ios')) {
    return 'mobile_engineer'
  }
  return 'software_engineer'
}

export class SmartRecruitersJobBoardConnector implements IJobSourceConnector {
  readonly sourceInfo: JobSource
  private readonly companyIdentifier: string
  private readonly companyName: string
  private readonly fetchFn: typeof fetch
  private readonly maxPages: number

  constructor(
    sourceInfo: JobSource,
    companyIdentifier: string,
    companyName?: string,
    customFetch?: typeof fetch,
    maxPages: number = 60
  ) {
    this.sourceInfo = sourceInfo
    this.companyIdentifier = companyIdentifier.trim()
    this.companyName = companyName || sourceInfo.name.replace(/\s*\([A-Z]+\)$/, '')
    this.fetchFn = customFetch || (typeof fetch !== 'undefined' ? fetch : globalThis.fetch)
    this.maxPages = maxPages
  }

  async checkHealth(): Promise<{ healthy: boolean; message: string }> {
    try {
      const url = `https://api.smartrecruiters.com/v1/companies/${this.companyIdentifier}/postings?limit=1`
      const res = await this.fetchFn(url, {
        signal: AbortSignal.timeout(10000),
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) {
        return {
          healthy: false,
          message: `SmartRecruiters API returned HTTP ${res.status}: ${res.statusText}`,
        }
      }
      const data: SmartRecruitersListResponse = await res.json()
      return {
        healthy: true,
        message: `Connected to SmartRecruiters board '${this.companyIdentifier}'. Total active postings: ${data.totalFound ?? data.content?.length ?? 0}`,
      }
    } catch (err: unknown) {
      return {
        healthy: false,
        message: err instanceof Error ? err.message : String(err),
      }
    }
  }

  async fetchListings(_since?: Date, signal?: AbortSignal): Promise<ConnectorScanResult> {
    const startTime = Date.now()
    const validListings: Partial<JobListing>[] = []
    const errors: string[] = []
    let itemsProcessed = 0
    let retrievalIncomplete = false
    let cleanObservation = true
    const requestSignal = (timeoutMs: number) => {
      const timeout = AbortSignal.timeout(timeoutMs)
      return signal ? AbortSignal.any([signal, timeout]) : timeout
    }

    try {
      const allItemsMap = new Map<string, SmartRecruitersItem>()
      const limit = 100
      const queryEndpoints: string[] = [
        `https://api.smartrecruiters.com/v1/companies/${this.companyIdentifier}/postings?limit=${limit}`,
      ]
      if (this.sourceInfo.hiringInIndia) {
        queryEndpoints.push(
          `https://api.smartrecruiters.com/v1/companies/${this.companyIdentifier}/postings?country=in&limit=${limit}`
        )
      }

      for (const baseQuery of queryEndpoints) {
        if (signal?.aborted) break
        let offset = 0
        let maxTotal: number | null = null
        let contradictoryTotal = false
        let sawZeroWithPostings = false
        const pageCap = this.maxPages * limit
        const queryIds = new Set<string>()

        while (!signal?.aborted && (maxTotal === null || offset < maxTotal) && offset < pageCap) {
          const url = `${baseQuery}&offset=${offset}`
          let pageData: SmartRecruitersListResponse
          try {
            const res = await this.fetchFn(url, {
              cache: 'no-store',
              signal: requestSignal(15000),
              headers: { Accept: 'application/json' },
            })
            if (isCachedListingResponse(res)) errors.push('Board response contains cached data')
            if (!res.ok || res.status === 206) {
              errors.push(`SmartRecruiters fetch failed for ${baseQuery} at offset ${offset}: HTTP ${res.status}`)
              break
            }
            pageData = await res.json()
            signal?.throwIfAborted()
          } catch (err: unknown) {
            // Keep pages already read when the attempt is cancelled.
            if (signal?.aborted) break
            throw err
          }
          if (!Array.isArray(pageData?.content)) {
            retrievalIncomplete = true
            errors.push(
              `SmartRecruiters retrieval is incomplete (malformed response: content must be an array for ${baseQuery} at offset ${offset}). Jobs absent from this response will not be closed.`
            )
            break
          }
          if (pageData.offset !== undefined && pageData.offset !== offset) {
            errors.push('SmartRecruiters response offset differs from requested page')
          }
          const items = pageData.content
          const reportedTotal = pageData.totalFound
          const validTotal = typeof reportedTotal === 'number' && Number.isSafeInteger(reportedTotal) && reportedTotal >= 0
          // A zero total is only credible before any postings have been seen.
          const zeroWithPostings = reportedTotal === 0 && (items.length > 0 || offset > 0)
          sawZeroWithPostings ||= zeroWithPostings
          if (!validTotal || zeroWithPostings || (maxTotal !== null && maxTotal !== reportedTotal)) cleanObservation = false
          if (!validTotal || zeroWithPostings) {
            if (maxTotal !== null) contradictoryTotal = true
          } else if (maxTotal !== null && reportedTotal < maxTotal) {
            contradictoryTotal = true
          } else {
            maxTotal = maxTotal === null ? reportedTotal : Math.max(maxTotal, reportedTotal)
          }
          if (items.length === 0) break

          for (const item of items) {
            if (typeof item?.id !== 'string' || !item.id.trim() || typeof item.name !== 'string' || !item.name.trim()) {
              errors.push('Malformed SmartRecruiters listing identity or title')
              continue
            }
            if (queryIds.has(item.id)) cleanObservation = false
            allItemsMap.set(item.id, item)
            queryIds.add(item.id)
          }
          offset += items.length
          if (items.length < limit) break
        }

        const uniqueCount = queryIds.size
        const confirmedEmpty = maxTotal === 0 && uniqueCount === 0
        const providerSaysMore = maxTotal !== null && uniqueCount < maxTotal
        if (maxTotal !== null && uniqueCount > maxTotal) cleanObservation = false
        if (sawZeroWithPostings && maxTotal !== null && uniqueCount > maxTotal) {
          contradictoryTotal = true
        }
        const missingMetadata = maxTotal === null && !confirmedEmpty
        if (!confirmedEmpty && (providerSaysMore || contradictoryTotal || missingMetadata)) {
          retrievalIncomplete = true
          const reason = contradictoryTotal
            ? 'provider totals are contradictory or became invalid'
            : providerSaysMore
              ? `provider total ${maxTotal} exceeds unique retrieved ${uniqueCount}`
              : 'provider total is missing or invalid'
          errors.push(
            `SmartRecruiters retrieval is incomplete (${reason} for ${baseQuery}). Jobs absent from this response will not be closed.`
          )
        }
      }

      const allItems = Array.from(allItemsMap.values())
      itemsProcessed = allItems.length

      // Filter for software engineering roles
      const technicalItems = allItems.filter(item => {
        const dept = item.department?.label || item.function?.label || ''
        const evalResult = isSoftwareEngineeringRole(item.name, dept)
        return evalResult.isSoftwareEngineering
      })

      // Prioritize fetching full descriptions for roles that are potential fresher/early-career/unspecified roles
      const candidateDetailItems = technicalItems
        .filter(item => !/\b(?:senior|sr\.?|principal|lead|director|head of|vp|architect|manager)\b/i.test(item.name))
        .slice(0, 40)
      const detailTargetIds = new Set(candidateDetailItems.map(i => i.id))

      // Fetch details with in-memory caching and bounded concurrency
      const detailResults = await (async () => {
        const poolLimit = 8
        const results: Array<{ item: SmartRecruitersItem; detail: SmartRecruitersDetail | null }> = new Array(technicalItems.length)
        let curr = 0

        const workers = Array.from({ length: Math.min(poolLimit, technicalItems.length) }, async () => {
          while (!signal?.aborted && curr < technicalItems.length) {
            const idx = curr++
            if (idx >= technicalItems.length) break
            const item = technicalItems[idx]
            
            // If item is already cached, reuse it
            const cacheKey = `${this.companyIdentifier}:${item.id}`
            if (srDetailCache.has(cacheKey)) {
              results[idx] = { item, detail: srDetailCache.get(cacheKey)! }
              continue
            }

            // If item is senior or exceeds target detail limit, skip deep fetch to preserve speed
            if (!detailTargetIds.has(item.id)) {
              results[idx] = { item, detail: null }
              continue
            }

            let detail: SmartRecruitersDetail | null = null
            try {
              const detailUrl = `https://api.smartrecruiters.com/v1/companies/${this.companyIdentifier}/postings/${item.id}`
              const detailRes = await this.fetchFn(detailUrl, {
                signal: requestSignal(2500),
                headers: { Accept: 'application/json' },
              })
              if (!detailRes.ok) cleanObservation = false
              if (detailRes.ok) {
                const fetchedDetail: SmartRecruitersDetail = await detailRes.json()
                signal?.throwIfAborted()
                if (!fetchedDetail || fetchedDetail.id !== item.id || fetchedDetail.active === false) {
                  cleanObservation = false
                } else {
                  detail = fetchedDetail
                  srDetailCache.set(cacheKey, detail)
                }
              }
            } catch {
              cleanObservation = false
              if (signal?.aborted) break
              // Fall back to item metadata if detail call fails or times out
            }
            results[idx] = { item, detail }
          }
        })

        await Promise.all(workers)
        return technicalItems.map((item, index) => results[index] ?? { item, detail: null })
      })()

      const nowIso = new Date().toISOString()
      for (const { item, detail } of detailResults) {
          try {
            // Construct full text for accurate eligibility classification
            const jobDesc = sanitizeHtmlContent(detail?.jobAd?.sections?.jobDescription?.text)
            const qualDesc = sanitizeHtmlContent(detail?.jobAd?.sections?.qualifications?.text)
            const addlDesc = sanitizeHtmlContent(detail?.jobAd?.sections?.additionalInformation?.text)
            const fullDescription = [jobDesc, qualDesc, addlDesc].filter(Boolean).join('\n\n')

            const dept = item.department?.label || item.function?.label || ''
            const roleEval = isSoftwareEngineeringRole(item.name, dept, fullDescription)
            if (!roleEval.isSoftwareEngineering) {
              continue
            }

            const locInfo = parseSmartRecruitersLocation(item.location)
            const category =
              roleEval.category === 'non_technical'
                ? classifySmartRecruitersCategory(item.name, dept, item.typeOfEmployment?.label)
                : roleEval.category

            const eligibilityEval = evaluateCandidateEligibility(
              item.name,
              fullDescription || item.name
            )

            const originalUrl =
              detail?.postingUrl ||
              `https://jobs.smartrecruiters.com/${this.companyIdentifier}/${item.id}`
            const applyUrl =
              detail?.applyUrl ||
              `https://jobs.smartrecruiters.com/${this.companyIdentifier}/${item.id}`

            const tags: string[] = [
              this.companyName,
              item.department?.label || item.function?.label || 'Engineering',
              locInfo.workArrangement,
              locInfo.allowedCountries.includes('India') ? 'India' : locInfo.locationString,
              eligibilityEval.label,
            ]
            if (item.name.toLowerCase().includes('java') || fullDescription.toLowerCase().includes('java')) {
              tags.push('Java / Spring')
            }

            const listing: Partial<JobListing> = {
              id: `src-sr-${this.companyIdentifier}-${item.id}`,
              sourceJobId: String(item.id),
              title: item.name,
              employer: this.companyName,
              description:
                fullDescription.slice(0, 360) +
                (fullDescription.length > 360 ? '...' : '') ||
                `${item.name} at ${this.companyName}. Location: ${locInfo.locationString}.`,
              category,
              experienceLevel: eligibilityEval.level,
              experienceLabel: eligibilityEval.label,
              isExperienceUnspecified: eligibilityEval.isUnspecified,
              fresherCategory: eligibilityEval.fresherCategory,
              eligibility: {
                summary: eligibilityEval.summary,
                sourceQuote: eligibilityEval.sourceQuote,
                accepts2026Grads: eligibilityEval.accepts2026,
                acceptsFreshers: eligibilityEval.acceptsFreshers,
                maxExperienceYearsRequired: eligibilityEval.maxExperienceYears,
              },
              employmentType:
                item.typeOfEmployment?.label?.toLowerCase().includes('intern')
                  ? 'internship'
                  : 'full_time',
              workArrangement: locInfo.workArrangement,
              location: locInfo.locationString,
              remoteEligibility: locInfo.remoteEligibility,
              allowedCountries: locInfo.allowedCountries,
              originalSourceUrl: originalUrl,
              employerApplyUrl: applyUrl,
              destinationType: 'exact_job_page',
              applyDestinationType: 'exact_job_page',
              sourceName: `${this.companyName} (SMARTRECRUITERS)`,
              sourceId: `src-sr-${this.companyIdentifier}`,
              isSampleData: false,
              firstDiscoveredAt: nowIso,
              originalPostingDate: item.releasedDate,
              lastCheckedAt: nowIso,
              lastChangedAt: nowIso,
              verificationStatus: 'Verified',
              lastVerificationResult: `Confirmed active exact job posting on official SmartRecruiters API (Requisition: ${item.id}).`,
              tags,
              rawMetadata: {
                internal_job_id: item.id,
                experienceLevel: item.experienceLevel?.label,
                typeOfEmployment: item.typeOfEmployment?.label,
                department: item.department?.label,
                function: item.function?.label,
                releasedDate: item.releasedDate,
              },
            }

            validListings.push(listing)
          } catch (itemErr: unknown) {
            errors.push(
              `Error parsing SmartRecruiters item ${item.id}: ${itemErr instanceof Error ? itemErr.message : String(itemErr)}`
            )
          }
        }
    } catch (err: unknown) {
      errors.push(
        `Failed to fetch listings from SmartRecruiters board '${this.companyIdentifier}': ${err instanceof Error ? err.message : String(err)}`
      )
    }

    if (signal?.aborted) {
      retrievalIncomplete = true
      const reason = signal.reason instanceof Error ? signal.reason.message : String(signal.reason)
      errors.push(`SmartRecruiters retrieval cancelled: ${reason}`)
    }

    return {
      sourceId: this.sourceInfo.id,
      itemsProcessed,
      validListings,
      errors,
      durationMs: Date.now() - startTime,
      retrievalIncomplete,
      freshListingSourceId: cleanObservation && !retrievalIncomplete && !errors.length ? `src-sr-${this.companyIdentifier}` : undefined,
    }
  }

  async verifyListing(
    sourceJobId: string,
    _originalUrl: string
  ): Promise<{ isOpen: boolean; evidence?: string }> {
    try {
      const url = `https://api.smartrecruiters.com/v1/companies/${this.companyIdentifier}/postings/${sourceJobId}`
      const res = await this.fetchFn(url, {
        signal: AbortSignal.timeout(8000),
        headers: { Accept: 'application/json' },
      })
      if (res.status === 404 || res.status === 410) {
        return { isOpen: false, evidence: `Listing returned HTTP ${res.status} (posting closed or removed)` }
      }
      if (res.ok) {
        const data: SmartRecruitersDetail = await res.json()
        if (data.active === false) {
          return { isOpen: false, evidence: 'SmartRecruiters reported posting is no longer active' }
        }
        return {
          isOpen: true,
          evidence: `Listing confirmed active on official SmartRecruiters API for ${this.companyName} (${data.name})`,
        }
      }
      return { isOpen: false, evidence: `SmartRecruiters verification returned HTTP ${res.status}` }
    } catch (err: unknown) {
      return {
        isOpen: false,
        evidence: `Verification network error: ${err instanceof Error ? err.message : String(err)}`,
      }
    }
  }
}
