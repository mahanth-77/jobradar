import type {
  JobListing,
  WorkArrangement,
  RemoteEligibility,
} from '../../types/job'
import type { JobSource } from '../../types/source'
import type { IJobSourceConnector, ConnectorScanResult } from './types'
import {
  sanitizeHtmlContent,
  classifyRoleCategory,
  extractExperienceCriteria,
} from './greenhouseConnector'

export interface LeverCategories {
  commitment?: string
  department?: string
  location?: string
  team?: string
  allLocations?: string[]
}

export interface LeverJobApiItem {
  id: string
  text: string
  categories?: LeverCategories
  country?: string
  workplaceType?: string // 'remote' | 'hybrid' | 'onsite'
  description?: string
  descriptionPlain?: string
  descriptionBody?: string
  hostedUrl: string
  applyUrl?: string
  createdAt?: number
}

/**
 * Parses work arrangement and remote eligibility from Lever metadata and locations.
 */
export function parseLeverWorkplaceAndLocations(
  workplaceType?: string,
  categories?: LeverCategories,
  country?: string
): {
  workArrangement: WorkArrangement
  remoteEligibility: RemoteEligibility
  locationString: string
  allowedCountries: string[]
} {
  const locList: string[] = []
  if (categories?.location) locList.push(categories.location)
  if (categories?.allLocations) {
    for (const l of categories.allLocations) {
      if (!locList.includes(l)) locList.push(l)
    }
  }

  const locationString = locList.length > 0 ? locList.join(', ') : categories?.location || country || 'Unspecified'
  const locLower = (locationString + ' ' + (country || '')).toLowerCase()

  const allowedCountries: string[] = []
  const indiaCities = [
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
  if (indiaCities.some(city => locLower.includes(city))) allowedCountries.push('India')
  if (locLower.includes('united states') || locLower.includes('usa') || locLower.includes('ny') || locLower.includes('san francisco')) allowedCountries.push('United States')
  if (locLower.includes('united kingdom') || locLower.includes('london')) allowedCountries.push('United Kingdom')
  if (locLower.includes('sweden') || locLower.includes('stockholm')) allowedCountries.push('Sweden')

  const wp = (workplaceType || '').toLowerCase()

  // Remote handling
  if (wp === 'remote' || locLower.includes('remote')) {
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
 * Production-quality connector for official public Lever Job Board APIs.
 * Endpoint: https://api.lever.co/v0/postings/{company}?mode=json
 */
export class LeverJobBoardConnector implements IJobSourceConnector {
  readonly sourceInfo: JobSource
  private readonly companySlug: string
  private readonly employerName: string
  private readonly fetchFn: typeof fetch

  constructor(
    sourceInfo: JobSource,
    companySlug: string,
    employerName?: string,
    customFetch?: typeof fetch
  ) {
    this.sourceInfo = sourceInfo
    this.companySlug = companySlug
    this.employerName = employerName || sourceInfo.name.replace(/ Lever.*$/i, '').trim()
    this.fetchFn = customFetch || (typeof fetch !== 'undefined' ? fetch : (globalThis.fetch as typeof fetch))
  }

  async checkHealth(): Promise<{ healthy: boolean; message: string }> {
    try {
      const url = `https://api.lever.co/v0/postings/${this.companySlug}?limit=1`
      const res = await this.fetchFn(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      })

      if (res.status === 200) {
        return { healthy: true, message: `Lever public API healthy for company: ${this.companySlug}` }
      }
      return { healthy: false, message: `Lever API returned HTTP ${res.status}` }
    } catch (err: unknown) {
      return { healthy: false, message: `Health check failed: ${err instanceof Error ? err.message : String(err)}` }
    }
  }

  async fetchListings(): Promise<ConnectorScanResult> {
    const startTime = Date.now()
    const validListings: JobListing[] = []
    const errors: string[] = []

    const apiUrl = `https://api.lever.co/v0/postings/${this.companySlug}?mode=json`

    let rawListings: LeverJobApiItem[]
    try {
      const res = await this.fetchFn(apiUrl, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'JobRadar/1.0 (Personal Job Discovery; Contact: developer@local)',
        },
        signal: AbortSignal.timeout(25000),
      })

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} from Lever API for ${this.companySlug}`)
      }

      rawListings = (await res.json()) as LeverJobApiItem[]
    } catch (err: unknown) {
      const msg = `Failed to fetch Lever company "${this.companySlug}": ${err instanceof Error ? err.message : String(err)}`
      errors.push(msg)
      return {
        sourceId: this.sourceInfo.id,
        itemsProcessed: 0,
        validListings: [],
        errors,
        durationMs: Date.now() - startTime,
      }
    }

    if (!Array.isArray(rawListings)) {
      errors.push(`Invalid API response schema: expected array for Lever company ${this.companySlug}`)
      return {
        sourceId: this.sourceInfo.id,
        itemsProcessed: 0,
        validListings: [],
        errors,
        durationMs: Date.now() - startTime,
      }
    }

    const nowIso = new Date().toISOString()
    const seenIds = new Set<string>()

    for (const raw of rawListings) {
      try {
        if (!raw.id || typeof raw.id !== 'string' || !raw.text || typeof raw.text !== 'string') {
          errors.push(`Skipping malformed Lever posting: missing valid ID or title`)
          continue
        }

        if (!raw.hostedUrl || !raw.hostedUrl.startsWith('http')) {
          errors.push(`Skipping Lever posting ${raw.id}: invalid hostedUrl`)
          continue
        }

        if (seenIds.has(raw.id)) {
          errors.push(`Skipping duplicate Lever requisition ID: ${raw.id}`)
          continue
        }
        seenIds.add(raw.id)

        const titleLower = raw.text.toLowerCase()
        const teamLower = (raw.categories?.team || '').toLowerCase()
        const deptLower = (raw.categories?.department || '').toLowerCase()

        // Filter to technical / engineering / product development roles
        const isTechnical =
          titleLower.includes('engineer') ||
          titleLower.includes('developer') ||
          titleLower.includes('programmer') ||
          titleLower.includes('architect') ||
          titleLower.includes('sre') ||
          titleLower.includes('devops') ||
          titleLower.includes('data') ||
          titleLower.includes('qa') ||
          titleLower.includes('sdet') ||
          titleLower.includes('cloud') ||
          titleLower.includes('platform') ||
          titleLower.includes('intern') ||
          titleLower.includes('graduate') ||
          teamLower.includes('engineering') ||
          deptLower.includes('engineering')

        if (!isTechnical) {
          continue
        }

        const plainDesc = raw.descriptionPlain || sanitizeHtmlContent(raw.description || raw.descriptionBody)
        const category = classifyRoleCategory(raw.text, raw.categories?.department || raw.categories?.team)
        const workplaceInfo = parseLeverWorkplaceAndLocations(raw.workplaceType, raw.categories, raw.country)
        const expInfo = extractExperienceCriteria(raw.text, plainDesc)

        const jobListing: JobListing = {
          id: `${this.sourceInfo.id}-${raw.id}`,
          sourceJobId: raw.id,
          title: raw.text.trim(),
          employer: this.employerName,
          description: plainDesc.slice(0, 360).trim() + (plainDesc.length > 360 ? '...' : ''),
          category,
          experienceLevel: expInfo.level,
          experienceLabel: expInfo.label,
          isExperienceUnspecified: expInfo.isUnspecified,
          eligibility: {
            summary: expInfo.summary,
            sourceQuote: expInfo.sourceQuote,
            accepts2026Grads: expInfo.accepts2026,
            acceptsFreshers: expInfo.acceptsFreshers,
            maxExperienceYearsRequired: expInfo.maxExperienceYears,
          },
          employmentType:
            raw.categories?.commitment?.toLowerCase().includes('intern')
              ? 'internship'
              : category === 'internship_graduate_program'
              ? 'graduate_program'
              : 'full_time',
          workArrangement: workplaceInfo.workArrangement,
          location: workplaceInfo.locationString,
          remoteEligibility: workplaceInfo.remoteEligibility,
          allowedCountries: workplaceInfo.allowedCountries,
          originalSourceUrl: raw.hostedUrl,
          employerApplyUrl: raw.applyUrl || raw.hostedUrl,
          destinationType: 'exact_job_page',
          applyDestinationType: 'exact_job_page',
          sourceName: this.sourceInfo.name,
          sourceId: this.sourceInfo.id,
          isSampleData: false,
          firstDiscoveredAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : nowIso,
          lastCheckedAt: nowIso,
          lastChangedAt: nowIso,
          verificationStatus: 'Verified',
          lastVerificationResult: `Confirmed active exact job posting on official Lever API (Requisition: ${raw.id}).`,
          tags: [
            this.employerName,
            raw.categories?.team || 'Tech',
            workplaceInfo.workArrangement,
            workplaceInfo.remoteEligibility === 'open_worldwide'
              ? 'Remote Worldwide'
              : workplaceInfo.allowedCountries.includes('India')
                ? 'India'
                : workplaceInfo.locationString,
            expInfo.label,
            /(?:java|spring\s*boot|spring\s*framework)/i.test(`${raw.text} ${plainDesc}`)
              ? 'Java / Spring'
              : '',
          ].filter(Boolean),
          rawMetadata: {
            internal_job_id: raw.id,
            workplaceType: raw.workplaceType,
            commitment: raw.categories?.commitment,
            department: raw.categories?.department,
            team: raw.categories?.team,
            createdAt: raw.createdAt,
          },
        }

        validListings.push(jobListing)
      } catch (err: unknown) {
        errors.push(`Error parsing Lever job ${raw.id}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    return {
      sourceId: this.sourceInfo.id,
      itemsProcessed: rawListings.length,
      validListings,
      errors,
      durationMs: Date.now() - startTime,
    }
  }

  async verifyListing(sourceJobId: string): Promise<{ isOpen: boolean; evidence?: string }> {
    try {
      const url = `https://api.lever.co/v0/postings/${this.companySlug}/${sourceJobId}`
      const res = await this.fetchFn(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      })

      if (res.status === 200) {
        const data = (await res.json()) as LeverJobApiItem
        return {
          isOpen: true,
          evidence: `Job confirmed active on Lever API (Title: "${data.text}").`,
        }
      }

      if (res.status === 404) {
        return {
          isOpen: false,
          evidence: `Lever API returned HTTP 404: Requisition ${sourceJobId} is no longer active.`,
        }
      }

      // Treat 403, 429, 500, etc. as inconclusive (never close prematurely)
      return {
        isOpen: true,
        evidence: `Inconclusive check (HTTP ${res.status}). Preserving last known state.`,
      }
    } catch (err: unknown) {
      return {
        isOpen: true,
        evidence: `Verification network failure: ${err instanceof Error ? err.message : String(err)}. State preserved.`,
      }
    }
  }
}
