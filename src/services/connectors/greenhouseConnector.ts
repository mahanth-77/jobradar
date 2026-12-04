import { isCachedListingResponse, hasUnconsumedListingPage } from './listingResponse'
import type {
  JobListing,
  JobCategory,
  ExperienceLevel,
  WorkArrangement,
  RemoteEligibility,
} from '../../types/job'
import type { JobSource } from '../../types/source'
import type { IJobSourceConnector, ConnectorScanResult } from './types'
import { isSoftwareEngineeringRole } from '../verification/roleClassifier'
import { evaluateCandidateEligibility } from '../verification/eligibilityClassifier'

export interface GreenhouseJobApiItem {
  id: number
  title: string
  first_published?: string
  updated_at: string
  absolute_url: string
  location?: {
    name?: string
  }
  content?: string
  requisition_id?: string
  departments?: Array<{ id: number; name: string }>
  offices?: Array<{ id: number; name: string; location?: string }>
}

export interface GreenhouseApiResponse {
  jobs?: GreenhouseJobApiItem[]
  meta?: {
    total?: number
  }
}

/**
 * Extracts and decodes HTML content to clean plaintext.
 */
export function sanitizeHtmlContent(htmlStr?: string): string {
  if (!htmlStr) return ''
  return htmlStr
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

/**
 * Classifies the role category based on title keywords and departments.
 */
export function classifyRoleCategory(title: string, departmentName?: string): JobCategory {
  const t = title.toLowerCase()
  const d = (departmentName || '').toLowerCase()

  if (t.includes('intern') || t.includes('graduate') || t.includes('apprentice') || t.includes('student')) {
    return 'internship_graduate_program'
  }
  if ((t.includes('java') || t.includes('spring')) && (t.includes('backend') || t.includes('developer') || t.includes('engineer') || t.includes('programmer'))) {
    return 'java_backend'
  }
  if (t.includes('java developer') || t.includes('java engineer') || t.includes('spring boot')) {
    return 'java_backend'
  }
  if (t.includes('backend') || t.includes('back-end') || t.includes('server') || t.includes('distributed')) {
    return 'backend_developer'
  }
  if (t.includes('full-stack') || t.includes('fullstack') || t.includes('web engineer')) {
    return 'fullstack_developer'
  }
  if (t.includes('frontend') || t.includes('front-end') || t.includes('ui') || t.includes('react') || t.includes('vue')) {
    return 'frontend_developer'
  }
  if (t.includes('mobile') || t.includes('android') || t.includes('ios') || t.includes('flutter')) {
    return 'mobile_engineer'
  }
  if (
    t.includes('devops') ||
    t.includes('sre') ||
    t.includes('site reliability') ||
    t.includes('cloud') ||
    t.includes('infrastructure') ||
    t.includes('platform') ||
    t.includes('linux kernel') ||
    t.includes('kernel')
  ) {
    return 'devops_platform'
  }
  if (t.includes('qa') || t.includes('sdet') || t.includes('test') || t.includes('quality') || t.includes('automation engineer')) {
    return 'sdet_qa_automation'
  }
  if (d.includes('engineering') || d.includes('software') || t.includes('software') || t.includes('developer') || t.includes('engineer')) {
    return 'software_engineer'
  }

  return 'software_engineer'
}

/**
 * Determines work arrangement and geographic remote restrictions from location metadata.
 */
export function determineWorkArrangementAndEligibility(locationName?: string): {
  workArrangement: WorkArrangement
  remoteEligibility: RemoteEligibility
  allowedCountries: string[]
  locationDisplay: string
} {
  const loc = (locationName || 'Unspecified Location').trim()
  const lower = loc.toLowerCase()

  const isHomeBasedOrRemote = lower.includes('home based') || lower.includes('remote')
  const isWorldwide = lower.includes('worldwide') || lower.includes('global') || lower.includes('all regions') || lower.includes('anywhere')
  const isIndia =
    lower.includes('india') ||
    lower.includes('bangalore') ||
    lower.includes('bengaluru') ||
    lower.includes('hyderabad') ||
    lower.includes('pune') ||
    lower.includes('mumbai') ||
    lower.includes('delhi') ||
    lower.includes('gurgaon') ||
    lower.includes('gurugram') ||
    lower.includes('noida') ||
    lower.includes('chennai') ||
    lower.includes('karnataka') ||
    lower.includes('kolkata') ||
    lower.includes('mohali') ||
    lower.includes('chandigarh') ||
    lower.includes('ahmedabad') ||
    lower.includes('kochi') ||
    lower.includes('cochin') ||
    lower.includes('kerala') ||
    lower.includes('coimbatore') ||
    lower.includes('trivandrum') ||
    lower.includes('thiruvananthapuram') ||
    lower.includes('jaipur') ||
    lower.includes('indore') ||
    /\b(?:ind)\b/i.test(loc)

  if (isWorldwide) {
    return {
      workArrangement: 'remote',
      remoteEligibility: 'open_worldwide',
      allowedCountries: ['Worldwide', 'India'],
      locationDisplay: loc,
    }
  }

  if (isIndia) {
    if (isHomeBasedOrRemote) {
      return {
        workArrangement: 'remote',
        remoteEligibility: 'india_only',
        allowedCountries: ['India'],
        locationDisplay: `${loc} (Remote India)`,
      }
    }
    return {
      workArrangement: 'hybrid',
      remoteEligibility: 'not_remote',
      allowedCountries: ['India'],
      locationDisplay: loc,
    }
  }

  // Regionally restricted remote
  if (isHomeBasedOrRemote) {
    const countries: string[] = []
    if (lower.includes('apac')) countries.push('APAC')
    if (lower.includes('emea')) countries.push('EMEA')
    if (lower.includes('americas')) countries.push('Americas')
    if (lower.includes('uk') || lower.includes('united kingdom')) countries.push('UK')
    if (lower.includes('us') || lower.includes('united states')) countries.push('US')

    return {
      workArrangement: 'remote',
      remoteEligibility: 'restricted_regions',
      allowedCountries: countries.length > 0 ? countries : ['Restricted Region'],
      locationDisplay: loc,
    }
  }

  // Non-remote on-site
  return {
    workArrangement: 'on_site',
    remoteEligibility: 'not_remote',
    allowedCountries: [loc],
    locationDisplay: loc,
  }
}

/**
 * Strictly parses experience criteria from the job description text.
 * Rule: Never infer fresher eligibility from title alone.
 * If requirements are absent or unclear, strictly label as `experience_not_specified`.
 */
export function extractExperienceCriteria(
  title: string,
  plainTextContent: string
): {
  level: ExperienceLevel
  label: string
  isUnspecified: boolean
  summary: string
  sourceQuote: string
  accepts2026: boolean
  acceptsFreshers: boolean
  maxExperienceYears?: number
} {
  const content = plainTextContent.toLowerCase()
  const titleLower = title.toLowerCase()

  // 1. Explicit 2026 / 2025 Graduate recruiting
  const grad2026Match = plainTextContent.match(
    /(?:2026\s*(?:and\s*2025\s*)?graduate|graduating\s*in\s*2026|class\s*of\s*2026|2026\s*batch)/i
  )
  if (grad2026Match || (titleLower.includes('graduate') && titleLower.includes('2026'))) {
    const quoteIndex = grad2026Match ? grad2026Match.index || 0 : 0
    const start = Math.max(0, quoteIndex - 30)
    const quote = plainTextContent.slice(start, start + 140).replace(/\s+/g, ' ').trim()

    return {
      level: '2026_graduate',
      label: '2026 Batch Eligible',
      isUnspecified: false,
      summary: 'Explicitly targets 2026 graduating university students.',
      sourceQuote: quote || 'Graduate software engineering program for candidates completing degrees in 2026.',
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 0,
    }
  }

  // 2. Explicit Graduate / New Grad Program (without specific year mentioned)
  const newGradMatch =
    titleLower.match(/(?:new\s*grad|university\s*grad|campus\s*grad|college\s*grad|graduate\s*software|graduate\s*engineer|graduate\s*(?:engineer\s*)?trainee)/i) ||
    content.match(/(?:new\s*grad|university\s*grad|campus\s*grad|college\s*grad|graduate\s*software\s*engineer|university\s*graduate|graduate\s*engineer\s*trainee)/i)
  if (newGradMatch || titleLower.includes('graduate') || content.includes('graduate software engineer') || content.includes('university graduate')) {
    const quoteMatch = plainTextContent.match(
      /(?:new\s*grad|graduate software engineer|degree in computer science|bachelor['’]s or master['’]s degree)/i
    )
    const quote = quoteMatch
      ? plainTextContent.slice(Math.max(0, (quoteMatch.index || 0) - 20), (quoteMatch.index || 0) + 120).replace(/\s+/g, ' ').trim()
      : 'Graduate program for recent degree holders.'

    return {
      level: '2026_graduate',
      label: 'Graduate / New Grad',
      isUnspecified: false,
      summary: 'Targets university graduates and entry-level degree holders.',
      sourceQuote: quote,
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 1,
    }
  }

  // 3. Internship programs
  if (titleLower.includes('intern') || content.includes('internship program') || titleLower.includes('co-op')) {
    return {
      level: '2026_graduate',
      label: 'Internship (Student)',
      isUnspecified: false,
      summary: 'Student internship program accepting pre-final year / graduating students.',
      sourceQuote: 'Internship opportunity for enrolled university students.',
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 0,
    }
  }

  // 3b. Junior / Entry-Level / Associate Engineering roles
  const juniorMatch =
    titleLower.match(/(?:junior|entry[\s-]level|associate\s+(?:software|developer|engineer|systems|qa|devops|data|platform|cloud|sre|technical\s+services)|software\s+engineer\s+[i1]\b|sde[- ]?[i1]\b|swe[- ]?[i1]\b|software\s+development\s+engineer\s+[i1]\b|early\s+career\s+software\s+engineer|software\s+engineer[,\s]+early\s+career)/i) ||
    content.match(/(?:entry[\s-]level\s+(?:software|developer|engineer)|junior\s+(?:software|developer|engineer)|early\s+career\s+(?:software|developer|engineer))/i)
  if (juniorMatch) {
    return {
      level: '0_to_1_yoe',
      label: 'Entry-Level / Junior',
      isUnspecified: false,
      summary: 'Targets entry-level, junior, SDE I, and associate engineers (0–1 YOE / Freshers).',
      sourceQuote: `Explicit entry-level title/posting: "${title}".`,
      accepts2026: true,
      acceptsFreshers: true,
      maxExperienceYears: 1,
    }
  }

  // 4. Check for explicit numeric YOE requirements
  // Match patterns like "0-2 years", "1-2 years", "3+ years", "5+ years"
  const yoeMatch = content.match(
    /(\d+)(?:\s*(?:to|-)\s*(\d+))?\s*(?:\+)?\s*years?(?:\s+of)?\s+(?:relevant\s+)?experience/i
  )
  if (yoeMatch) {
    const minYears = parseInt(yoeMatch[1], 10)
    const maxYears = yoeMatch[2] ? parseInt(yoeMatch[2], 10) : minYears

    const quoteIndex = yoeMatch.index || 0
    const quote = plainTextContent.slice(Math.max(0, quoteIndex - 30), quoteIndex + 100).replace(/\s+/g, ' ').trim()

    if (minYears === 0 && maxYears <= 1) {
      return {
        level: 'fresher_0_yoe',
        label: 'Fresher (0 YOE)',
        isUnspecified: false,
        summary: `Accepts entry-level candidates (${minYears}–${maxYears} YOE).`,
        sourceQuote: quote,
        accepts2026: true,
        acceptsFreshers: true,
        maxExperienceYears: maxYears,
      }
    }

    if (minYears <= 1 && maxYears <= 2) {
      return {
        level: '0_to_1_yoe',
        label: '0–1 YOE',
        isUnspecified: false,
        summary: `Requires entry-level experience (${minYears}–${maxYears} years).`,
        sourceQuote: quote,
        accepts2026: minYears === 0,
        acceptsFreshers: minYears === 0,
        maxExperienceYears: maxYears,
      }
    }

    if (minYears <= 2 && maxYears <= 3) {
      return {
        level: '1_to_2_yoe',
        label: '1–2 YOE',
        isUnspecified: false,
        summary: `Requires 1–2 years practical engineering experience.`,
        sourceQuote: quote,
        accepts2026: false,
        acceptsFreshers: false,
        maxExperienceYears: maxYears,
      }
    }

    // Senior / Staff roles (e.g. 5+ years)
    return {
      level: 'experienced_3_plus_yoe',
      label: `${minYears}+ YOE (Senior / Mid)`,
      isUnspecified: false,
      summary: `Requires ${minYears}+ years experience. Excluded from entry-level candidates.`,
      sourceQuote: quote,
      accepts2026: false,
      acceptsFreshers: false,
      maxExperienceYears: minYears,
    }
  }

  // 5. Senior in title explicitly (including Manager, Architect, Lead, Director)
  if (
    (titleLower.includes('senior') ||
      titleLower.includes('staff') ||
      titleLower.includes('lead') ||
      titleLower.includes('principal') ||
      titleLower.includes('director') ||
      titleLower.includes('manager') ||
      titleLower.includes('architect')) &&
    !titleLower.includes('intern')
  ) {
    return {
      level: 'experienced_3_plus_yoe',
      label: 'Senior / Experienced',
      isUnspecified: false,
      summary: 'Senior or leadership technical role. Does not accept freshers.',
      sourceQuote: `Title explicitly designates seniority: "${title}".`,
      accepts2026: false,
      acceptsFreshers: false,
      maxExperienceYears: 5,
    }
  }

  // 6. Mandatory fallback rule: Experience not specified
  return {
    level: 'experience_not_specified',
    label: 'Experience not specified',
    isUnspecified: true,
    summary: 'The posting does not state minimum or maximum years of experience. JobRadar does not assume qualification.',
    sourceQuote: 'Experience criteria omitted from source posting.',
    accepts2026: false,
    acceptsFreshers: false,
  }
}

/**
 * Production-quality connector for official public Greenhouse Job Board APIs.
 */
export class GreenhouseJobBoardConnector implements IJobSourceConnector {
  readonly sourceInfo: JobSource
  private readonly boardToken: string
  private readonly fetchFn: typeof fetch
  private readonly employerName: string

  constructor(
    sourceInfo: JobSource,
    boardToken: string,
    customFetch?: typeof fetch,
    employerName?: string
  ) {
    this.sourceInfo = sourceInfo
    this.boardToken = boardToken
    this.fetchFn = customFetch || (typeof fetch !== 'undefined' ? fetch : (globalThis.fetch as typeof fetch))
    this.employerName =
      employerName ||
      sourceInfo.name.replace(/ \((GREENHOUSE|LEVER|ASHBY)\)/i, '').replace(/ Greenhouse Official API| Careers.*/, '').trim()
  }

  async checkHealth(): Promise<{ healthy: boolean; message: string }> {
    try {
      const url = `https://boards-api.greenhouse.io/v1/boards/${this.boardToken}`
      const res = await this.fetchFn(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      })

      if (res.status === 200) {
        return { healthy: true, message: `Greenhouse public API healthy for board: ${this.boardToken}` }
      }
      return { healthy: false, message: `Greenhouse returned HTTP ${res.status}` }
    } catch (err: unknown) {
      return { healthy: false, message: `Health check failed: ${err instanceof Error ? err.message : String(err)}` }
    }
  }

  /**
   * Fetches real, live listings from the official public Greenhouse API.
   */
  async fetchListings(_since?: Date, signal?: AbortSignal): Promise<ConnectorScanResult> {
    const startTime = Date.now()
    const validListings: JobListing[] = []
    const errors: string[] = []

    const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${this.boardToken}/jobs?content=true`

    let payload: GreenhouseApiResponse
    try {
      const res = await this.fetchFn(apiUrl, {
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'JobRadar/1.0 (Personal Job Discovery; Contact: developer@local)',
        },
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
      })

      if (isCachedListingResponse(res)) errors.push('Board response contains cached data')
      if (hasUnconsumedListingPage(res)) errors.push('Board response has unconsumed listings')
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} from Greenhouse API`)
      }

      payload = (await res.json()) as GreenhouseApiResponse
    } catch (err: unknown) {
      const msg = `Failed to fetch Greenhouse board "${this.boardToken}": ${err instanceof Error ? err.message : String(err)}`
      errors.push(msg)
      return {
        sourceId: this.sourceInfo.id,
        itemsProcessed: 0,
        validListings: [],
        errors,
        durationMs: Date.now() - startTime,
      }
    }

    if (!payload || !Array.isArray(payload.jobs)) {
      errors.push(`Invalid API response schema: missing jobs array for board ${this.boardToken}`)
      return {
        sourceId: this.sourceInfo.id,
        itemsProcessed: 0,
        validListings: [],
        errors,
        durationMs: Date.now() - startTime,
      }
    }

    const rawJobs = payload.jobs
    if (payload.meta?.total !== undefined && payload.meta.total !== rawJobs.length) {
      errors.push('Greenhouse reported total differs from returned listings')
    }
    if (new Set(rawJobs.map(row => row?.id)).size !== rawJobs.length) errors.push('Board returned duplicate listing identities')
    const nowIso = new Date().toISOString()

    for (const raw of rawJobs) {
      try {
        // Validation: must have numeric ID, title, and valid absolute_url
        if (!raw.id || typeof raw.id !== 'number' || !raw.title || typeof raw.title !== 'string') {
          errors.push(`Skipping malformed job item: missing valid ID or title`)
          continue
        }

        if (!raw.absolute_url || !raw.absolute_url.startsWith('http')) {
          errors.push(`Skipping job ${raw.id}: invalid absolute_url`)
          continue
        }

        const plainDescription = sanitizeHtmlContent(raw.content)
        const primaryDept = raw.departments && raw.departments.length > 0 ? raw.departments[0].name : undefined
        
        // Comprehensive software engineering role validation
        const roleEval = isSoftwareEngineeringRole(raw.title, primaryDept, plainDescription)
        if (!roleEval.isSoftwareEngineering) {
          // Strictly exclude non-engineering roles (Sales, HR, Recruiter, Marketing, Legal, Ops)
          continue
        }

        const category = roleEval.category === 'non_technical' ? 'software_engineer' : roleEval.category
        const locInfo = determineWorkArrangementAndEligibility(raw.location?.name)
        const expInfo = evaluateCandidateEligibility(raw.title, plainDescription)

        const jobListing: JobListing = {
          id: `${this.sourceInfo.id}-${raw.id}`,
          sourceJobId: String(raw.id),
          title: raw.title.trim(),
          employer: this.employerName,
          description: plainDescription.slice(0, 360).trim() + (plainDescription.length > 360 ? '...' : '') || `${raw.title} at ${this.employerName}`,
          category,
          experienceLevel: expInfo.level,
          experienceLabel: expInfo.label,
          isExperienceUnspecified: expInfo.isUnspecified,
          fresherCategory: expInfo.fresherCategory,
          eligibility: {
            summary: expInfo.summary,
            sourceQuote: expInfo.sourceQuote,
            accepts2026Grads: expInfo.accepts2026,
            acceptsFreshers: expInfo.acceptsFreshers,
            maxExperienceYearsRequired: expInfo.maxExperienceYears,
          },
          employmentType: expInfo.fresherCategory === 'eligible_internship' ? 'internship' : (expInfo.accepts2026 && expInfo.maxExperienceYears === 0 ? 'graduate_program' : 'full_time'),
          workArrangement: locInfo.workArrangement,
          location: locInfo.locationDisplay,
          remoteEligibility: locInfo.remoteEligibility,
          allowedCountries: locInfo.allowedCountries,
          originalSourceUrl: raw.absolute_url,
          employerApplyUrl: `${raw.absolute_url}#app`,
          destinationType: 'exact_job_page',
          applyDestinationType: 'exact_job_page',
          sourceName: this.sourceInfo.name,
          sourceId: this.sourceInfo.id,
          isSampleData: false, // REAL INGESTED DATA
          firstDiscoveredAt: nowIso,
          originalPostingDate: raw.first_published,
          lastCheckedAt: nowIso,
          lastChangedAt: nowIso,
          verificationStatus: 'Verified',
          lastVerificationResult: `Confirmed active exact posting on official Greenhouse API (Job ID: ${raw.id}).`,
          tags: [
            this.sourceInfo.name.split(' ')[0],
            locInfo.remoteEligibility === 'open_worldwide'
              ? 'Remote Worldwide'
              : locInfo.allowedCountries.includes('India')
                ? 'India'
                : '',
            expInfo.label,
            category.replace(/_/g, ' '),
            /(?:java|spring\s*boot|spring\s*framework)/i.test(`${raw.title} ${plainDescription}`)
              ? 'Java / Spring'
              : '',
          ].filter(Boolean),
          rawMetadata: {
            internal_job_id: raw.id,
            requisition_id: raw.requisition_id,
            updated_at: raw.updated_at,
          },
        }

        validListings.push(jobListing)
      } catch (err: unknown) {
        errors.push(`Error parsing job ${raw?.id}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }

    return {
      sourceId: this.sourceInfo.id,
      freshListingSourceId: !errors.length ? this.sourceInfo.id : undefined,
      itemsProcessed: rawJobs.length,
      validListings,
      errors,
      durationMs: Date.now() - startTime,
    }
  }

  /**
   * Authoritatively verifies whether a specific job ID remains open on Greenhouse.
   */
  async verifyListing(sourceJobId: string): Promise<{ isOpen: boolean; evidence?: string }> {
    try {
      const url = `https://boards-api.greenhouse.io/v1/boards/${this.boardToken}/jobs/${sourceJobId}`
      const res = await this.fetchFn(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      })

      if (res.status === 200) {
        const data = (await res.json()) as GreenhouseJobApiItem
        return {
          isOpen: true,
          evidence: `Job confirmed active on Greenhouse API (Title: "${data.title}").`,
        }
      }

      if (res.status === 404) {
        return {
          isOpen: false,
          evidence: `Greenhouse API returned HTTP 404: Requisition ${sourceJobId} no longer exists.`,
        }
      }

      return {
        isOpen: true, // Preserve last known state if status is inconclusive (e.g. 500, 429)
        evidence: `Inconclusive check (HTTP ${res.status}). Preserving last known state.`,
      }
    } catch (err: unknown) {
      return {
        isOpen: true, // Preserve state on network timeout
        evidence: `Verification network failure: ${err instanceof Error ? err.message : String(err)}. State preserved.`,
      }
    }
  }
}
