import type {
  JobListing,
  WorkArrangement,
  RemoteEligibility,
  EmploymentType,
} from '../../types/job'
import type { JobSource } from '../../types/source'
import type { IJobSourceConnector, ConnectorScanResult } from './types'
import {
  sanitizeHtmlContent,
  classifyRoleCategory,
  extractExperienceCriteria,
} from './greenhouseConnector'

export interface AshbyLocationItem {
  location?: string
}

export interface AshbyJobItem {
  id: string
  title: string
  department?: string
  team?: string
  employmentType?: string
  location?: string
  secondaryLocations?: (string | AshbyLocationItem)[]
  publishedAt?: string
  isListed?: boolean
  isRemote?: boolean
  workplaceType?: string // 'Remote' | 'Hybrid' | 'InOffice'
  jobUrl: string
  applyUrl?: string
  descriptionPlain?: string
  descriptionHtml?: string
  compensation?: {
    compensationTiers?: Array<{
      title?: string
      tierSummary?: string
      min?: number
      max?: number
      currency?: string
    }>
  }
}

export interface AshbyApiResponse {
  apiVersion?: string
  jobs?: AshbyJobItem[]
}

/**
 * Parses work arrangement and remote eligibility from Ashby job metadata.
 */
export function parseAshbyWorkplaceAndLocations(
  workplaceType?: string,
  isRemote?: boolean,
  primaryLocation?: string,
  secondaryLocations?: (string | AshbyLocationItem)[]
): {
  workArrangement: WorkArrangement
  remoteEligibility: RemoteEligibility
  locationString: string
  allowedCountries: string[]
} {
  const locList: string[] = []
  if (primaryLocation) locList.push(primaryLocation)

  if (Array.isArray(secondaryLocations)) {
    for (const sec of secondaryLocations) {
      const locStr = typeof sec === 'string' ? sec : sec?.location
      if (locStr && !locList.includes(locStr)) {
        locList.push(locStr)
      }
    }
  }

  const locationString = locList.length > 0 ? locList.join(', ') : 'Unspecified'
  const locLower = locationString.toLowerCase()

  const allowedCountries: string[] = []
  const indiaKeywords = [
    'india',
    'bengaluru',
    'bangalore',
    'delhi',
    'hyderabad',
    'pune',
    'mumbai',
    'gurgaon',
    'gurugram',
    'noida',
    'chennai',
    'karnataka',
    'kolkata',
  ]
  if (indiaKeywords.some(k => locLower.includes(k))) {
    allowedCountries.push('India')
  }
  if (locLower.includes('united states') || locLower.includes('usa') || locLower.includes('san francisco') || locLower.includes('new york')) {
    allowedCountries.push('United States')
  }
  if (locLower.includes('united kingdom') || locLower.includes('london')) {
    allowedCountries.push('United Kingdom')
  }
  if (locLower.includes('worldwide') || locLower.includes('anywhere') || locLower.includes('global')) {
    if (!allowedCountries.includes('India')) allowedCountries.push('India')
    allowedCountries.push('Worldwide')
  }

  const wp = (workplaceType || '').toLowerCase()
  const remoteFlag = Boolean(isRemote)

  if (remoteFlag || wp === 'remote' || locLower.includes('remote')) {
    if (locLower.includes('worldwide') || locLower.includes('anywhere') || locLower.includes('global')) {
      return {
        workArrangement: 'remote',
        remoteEligibility: 'open_worldwide',
        locationString: locationString.includes('Remote') ? locationString : `Remote (${locationString})`,
        allowedCountries: allowedCountries.length > 0 ? allowedCountries : ['Worldwide', 'India'],
      }
    }
    if (allowedCountries.includes('India')) {
      return {
        workArrangement: 'remote',
        remoteEligibility: 'india_only',
        locationString: locationString.includes('Remote') ? locationString : `Remote, India`,
        allowedCountries: ['India'],
      }
    }
    return {
      workArrangement: 'remote',
      remoteEligibility: 'restricted_regions',
      locationString: locationString.includes('Remote') ? locationString : `Remote (${locationString})`,
      allowedCountries: allowedCountries.length > 0 ? allowedCountries : ['Restricted Regions'],
    }
  }

  if (wp === 'hybrid' || locLower.includes('hybrid')) {
    return {
      workArrangement: 'hybrid',
      remoteEligibility: 'not_remote',
      locationString,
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

/**
 * Normalizes Ashby employment type strings to JobRadar EmploymentType.
 */
export function normalizeAshbyEmploymentType(raw?: string): EmploymentType {
  if (!raw) return 'full_time'
  const lower = raw.toLowerCase()
  if (lower.includes('intern')) return 'internship'
  if (lower.includes('grad') || lower.includes('university') || lower.includes('apprentice')) return 'graduate_program'
  return 'full_time'
}

/**
 * Production connector for Ashby public job board API.
 * Endpoint: https://api.ashbyhq.com/posting-api/job-board/{boardToken}
 */
export class AshbyJobBoardConnector implements IJobSourceConnector {
  public readonly sourceInfo: JobSource
  private readonly boardToken: string
  private readonly employerName: string
  private readonly customFetch?: typeof fetch

  constructor(
    sourceInfo: JobSource,
    boardToken: string,
    employerName: string,
    customFetch?: typeof fetch
  ) {
    this.sourceInfo = sourceInfo
    this.boardToken = boardToken
    this.employerName = employerName
    this.customFetch = customFetch
  }

  private get fetchFn(): typeof fetch {
    return this.customFetch || (typeof fetch !== 'undefined' ? fetch : (globalThis.fetch as typeof fetch))
  }

  async checkHealth(): Promise<{ healthy: boolean; message: string }> {
    const url = `https://api.ashbyhq.com/posting-api/job-board/${this.boardToken}`
    try {
      const res = await this.fetchFn(url, { method: 'HEAD' })
      if (res.ok) {
        return { healthy: true, message: `Ashby public board API reachable for ${this.employerName}` }
      }
      return { healthy: false, message: `Ashby returned HTTP ${res.status} for ${this.boardToken}` }
    } catch (err: unknown) {
      return {
        healthy: false,
        message: `Network failure contacting Ashby board: ${err instanceof Error ? err.message : String(err)}`,
      }
    }
  }

  async fetchListings(): Promise<ConnectorScanResult> {
    const startTime = Date.now()
    const url = `https://api.ashbyhq.com/posting-api/job-board/${this.boardToken}`
    const result: ConnectorScanResult = {
      sourceId: this.sourceInfo.id,
      itemsProcessed: 0,
      validListings: [],
      errors: [],
      durationMs: 0,
    }

    try {
      const response = await this.fetchFn(url)
      if (!response.ok) {
        result.errors.push(`Ashby API returned HTTP ${response.status} ${response.statusText}`)
        result.durationMs = Date.now() - startTime
        return result
      }

      const payload = (await response.json()) as AshbyApiResponse
      if (!payload || !Array.isArray(payload.jobs)) {
        result.errors.push(`Invalid Ashby payload schema: missing jobs array`)
        result.durationMs = Date.now() - startTime
        return result
      }

      const rawItems = payload.jobs
      result.itemsProcessed = rawItems.length

      const nowIso = new Date().toISOString()

      for (const item of rawItems) {
        if (!item || !item.id || !item.title) continue

        // Skip non-listed jobs if specified
        if (item.isListed === false) continue

        // Filter to technical / engineering / research / data opportunities
        const titleLower = item.title.toLowerCase()
        const deptLower = (item.department || '').toLowerCase()
        const teamLower = (item.team || '').toLowerCase()
        const isTechnical =
          titleLower.includes('engineer') ||
          titleLower.includes('developer') ||
          titleLower.includes('programmer') ||
          titleLower.includes('architect') ||
          titleLower.includes('sre') ||
          titleLower.includes('devops') ||
          titleLower.includes('qa') ||
          titleLower.includes('sdet') ||
          titleLower.includes('cloud') ||
          titleLower.includes('intern') ||
          titleLower.includes('graduate') ||
          titleLower.includes('kernel') ||
          titleLower.includes('systems') ||
          titleLower.includes('security') ||
          titleLower.includes('research') ||
          titleLower.includes('scientist') ||
          titleLower.includes('platform') ||
          titleLower.includes('infra') ||
          titleLower.includes('data') ||
          deptLower.includes('engineering') ||
          deptLower.includes('research') ||
          deptLower.includes('product') ||
          teamLower.includes('engineering') ||
          teamLower.includes('research')

        if (!isTechnical) {
          continue
        }

        const description = item.descriptionPlain || (item.descriptionHtml ? sanitizeHtmlContent(item.descriptionHtml) : '')
        const { workArrangement, remoteEligibility, locationString, allowedCountries } =
          parseAshbyWorkplaceAndLocations(
            item.workplaceType,
            item.isRemote,
            item.location,
            item.secondaryLocations
          )

        const experienceCriteria = extractExperienceCriteria(item.title, description)
        const category = classifyRoleCategory(item.title, item.department || item.team || '')
        const employmentType = normalizeAshbyEmploymentType(item.employmentType)

        const directApplyUrl = item.applyUrl || item.jobUrl || `https://jobs.ashbyhq.com/${this.boardToken}/${item.id}/application`
        const publicJobPageUrl = item.jobUrl || `https://jobs.ashbyhq.com/${this.boardToken}/${item.id}`

        const tags: string[] = []
        if (item.department) tags.push(item.department)
        if (item.team && item.team !== item.department) tags.push(item.team)
        if (remoteEligibility === 'open_worldwide') tags.push('Worldwide Remote')
        if (allowedCountries.includes('India')) tags.push('India Eligible')
        if (experienceCriteria.accepts2026) tags.push('2026 Batch Eligible')
        if (experienceCriteria.acceptsFreshers) tags.push('Fresher Eligible')
        if (/(?:java|spring\s*boot|spring\s*framework)/i.test(`${item.title} ${description}`)) tags.push('Java / Spring')

        const uniqueJobId = `job-ashby-${this.boardToken}-${item.id}`

        const listing: JobListing = {
          id: uniqueJobId,
          sourceId: this.sourceInfo.id,
          sourceName: this.sourceInfo.name,
          sourceJobId: String(item.id),
          title: item.title.trim(),
          employer: this.employerName,
          description: description ? description.slice(0, 800) : 'Job details available on official career page.',
          category,
          experienceLevel: experienceCriteria.level,
          experienceLabel: experienceCriteria.label,
          isExperienceUnspecified: experienceCriteria.isUnspecified,
          eligibility: {
            summary: experienceCriteria.summary,
            sourceQuote: experienceCriteria.sourceQuote,
            accepts2026Grads: experienceCriteria.accepts2026,
            acceptsFreshers: experienceCriteria.acceptsFreshers,
          },
          employmentType,
          workArrangement,
          remoteEligibility,
          allowedCountries,
          location: locationString,
          employerApplyUrl: directApplyUrl,
          originalSourceUrl: publicJobPageUrl,
          destinationType: 'exact_job_page',
          isSampleData: false,
          firstDiscoveredAt: item.publishedAt ? new Date(item.publishedAt).toISOString() : nowIso,
          lastCheckedAt: nowIso,
          lastChangedAt: nowIso,
          verificationStatus: 'Verified',
          lastVerificationResult: 'Direct listing confirmed on official Ashby portal.',
          tags,
        }

        result.validListings.push(listing)
      }
    } catch (err: unknown) {
      result.errors.push(`Exception syncing Ashby source: ${err instanceof Error ? err.message : String(err)}`)
    }

    result.durationMs = Date.now() - startTime
    return result
  }

  async verifyListing(
    _sourceJobId: string,
    originalUrl: string
  ): Promise<{ isOpen: boolean; evidence?: string }> {
    try {
      const res = await this.fetchFn(originalUrl, { method: 'HEAD' })
      if (res.status === 404 || res.status === 410) {
        return {
          isOpen: false,
          evidence: `Ashby job posting returned HTTP ${res.status} (posting closed or removed).`,
        }
      }
      return { isOpen: true, evidence: 'Requisition URL active on Ashby' }
    } catch {
      return { isOpen: true, evidence: 'Could not reach requisition directly; assuming active' }
    }
  }
}
