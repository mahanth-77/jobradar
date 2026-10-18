import type {
  DestinationType,
  VerificationStatus,
  UrlVerificationRecord,
} from '../../types/job'

export interface VerificationOptions {
  expectedTitle?: string
  expectedEmployer?: string
  isSampleData?: boolean
  timeoutMs?: number
  fetchFn?: typeof fetch
}

const SOFT_404_PATTERNS = [
  /job (is )?no longer (accepting|available)/i,
  /position (has been )?closed/i,
  /this job (has )?expired/i,
  /requisition (is )?closed/i,
  /no longer active/i,
  /page not found/i,
  /job not found/i,
  /404 not found/i,
  /we couldn['’]t find that job/i,
  /the page you requested cannot be found/i,
  /explore other opportunities/i,
]

/**
 * Classifies the likely destination type based on URL path and query signatures.
 */
export function classifyUrlStructure(urlStr: string): DestinationType {
  try {
    const url = new URL(urlStr)
    const path = url.pathname.toLowerCase()
    const search = url.search.toLowerCase()

    // Non-routable or mock placeholder domains
    if (url.hostname.endsWith('.invalid') || url.hostname.endsWith('.local') || url.hostname.includes('finvibelabs') || url.hostname.includes('hypertrend')) {
      return 'unreachable'
    }

    // Search results pages
    if (
      path.includes('/search') ||
      path.includes('/results') ||
      search.includes('q=') ||
      search.includes('base_query=') ||
      search.includes('keywords=')
    ) {
      return 'search_results_page'
    }

    // Generic homepages
    if (
      path === '' ||
      path === '/' ||
      path === '/careers' ||
      path === '/careers/' ||
      path === '/jobs' ||
      path === '/jobs/' ||
      path === '/open-positions' ||
      path === '/open-positions/'
    ) {
      return 'careers_homepage'
    }

    // Exact job IDs (numeric or long alphanumeric requisition hashes)
    const hasJobIdPattern =
      /\/jobs\/\d+/.test(path) ||
      /\/job\/\d+/.test(path) ||
      /\/jobs\/[a-f0-9-]{8,}/.test(path) ||
      url.searchParams.has('gh_jid') ||
      /\/requisition\//.test(path)

    if (hasJobIdPattern) {
      return 'exact_job_page'
    }

    return 'generic_portal'
  } catch {
    return 'unknown'
  }
}

/**
 * Robust URL verification engine enforcing all integrity rules:
 * 1. HTTP 200 does not prove exact job exists (detects soft 404s and redirect to search/homepage).
 * 2. HTTP 403, 429, timeouts, and network errors NEVER mark a job as Closed.
 * 3. Generic career homepages are classified accurately instead of posing as direct job pages.
 * 4. Original URLs are strictly preserved; redirects are tracked in the record.
 */
export async function verifyJobUrl(
  originalUrl: string,
  options: VerificationOptions = {}
): Promise<UrlVerificationRecord> {
  const {
    expectedTitle,
    expectedEmployer,
    isSampleData = false,
    timeoutMs = 7000,
    fetchFn = typeof fetch !== 'undefined' ? fetch : undefined,
  } = options

  const now = new Date().toISOString()

  // 1. Validate URL syntax
  let parsedUrl: URL
  try {
    parsedUrl = new URL(originalUrl)
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new Error('Unsupported protocol')
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      originalUrl,
      checkedAt: now,
      responseType: 'network_error',
      destinationType: 'unknown',
      isExactJobConfirmed: false,
      isSampleData,
      uncertaintyNotes: `Malformed or invalid URL: ${message}`,
      evidenceDetails: 'URL could not be parsed as a standard HTTP/HTTPS web address.',
    }
  }

  // 2. Identify unverified sample mock URLs with dummy IDs or fictional domains
  const path = parsedUrl.pathname
  const isDummyPlaceholder =
    path.includes('1234567') ||
    path.includes('44589') ||
    path.includes('2891044') ||
    path.includes('phonepe_java_be_01') ||
    path.includes('postman_devops_assoc') ||
    path.includes('sdet-freshers-2026') ||
    parsedUrl.hostname.endsWith('.dev') ||
    parsedUrl.hostname.includes('finvibelabs')

  if (isSampleData && isDummyPlaceholder) {
    const structuralType = classifyUrlStructure(originalUrl)
    return {
      originalUrl,
      checkedAt: now,
      responseType: 'unverified_demo',
      destinationType: structuralType === 'unreachable' ? 'unreachable' : structuralType,
      isExactJobConfirmed: false,
      isSampleData: true,
      uncertaintyNotes: 'Demonstration listing generated with placeholder ID/domain. Not substantiated by a live posting.',
      evidenceDetails: 'Identified as development sample placeholder. Requires official employer verification before live listing.',
    }
  }

  // 3. Official Greenhouse API fast-path verification (authoritative)
  const greenhouseMatch = originalUrl.match(/(?:boards|job-boards)\.greenhouse\.io\/([^/]+)\/jobs\/(\d+)/)
  if (greenhouseMatch && fetchFn) {
    const [, boardToken, jobId] = greenhouseMatch
    try {
      const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${boardToken}/jobs/${jobId}`
      const apiRes = await fetchFn(apiUrl, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      })

      if (apiRes.status === 200) {
        const data = await apiRes.json()
        const titleMatches = expectedTitle
          ? data.title?.toLowerCase().includes(expectedTitle.toLowerCase().slice(0, 10))
          : true

        return {
          originalUrl,
          finalUrl: data.absolute_url || originalUrl,
          checkedAt: now,
          httpStatus: 200,
          responseType: 'success_confirmed',
          destinationType: 'exact_job_page',
          isExactJobConfirmed: titleMatches,
          isSampleData: false,
          evidenceDetails: `Confirmed open on Greenhouse official board API for ${boardToken} (Job ID: ${jobId}, Title: "${data.title}").`,
        }
      } else if (apiRes.status === 404) {
        return {
          originalUrl,
          checkedAt: now,
          httpStatus: 404,
          responseType: 'http_404_not_found',
          destinationType: 'exact_job_page',
          isExactJobConfirmed: false,
          isSampleData: false,
          evidenceDetails: `Greenhouse API returned 404: Job ID ${jobId} does not exist or has been taken down.`,
        }
      }
    } catch {
      // Fall through to standard fetch if API check fails
    }
  }

  // 4. Standard HTTP check with redirect and soft-404 inspection
  if (!fetchFn) {
    return {
      originalUrl,
      checkedAt: now,
      responseType: 'unverified_demo',
      destinationType: classifyUrlStructure(originalUrl),
      isExactJobConfirmed: false,
      isSampleData,
      uncertaintyNotes: 'No fetch provider available in current environment.',
      evidenceDetails: 'Network check skipped.',
    }
  }

  try {
    const res = await fetchFn(originalUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 JobRadarBot/1.0',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    })

    const finalUrl = res.url || originalUrl
    const status = res.status
    const initialStructuralType = classifyUrlStructure(originalUrl)
    const finalStructuralType = classifyUrlStructure(finalUrl)

    // Check for redirects to generic pages
    if (finalUrl !== originalUrl) {
      if (finalStructuralType === 'careers_homepage') {
        return {
          originalUrl,
          finalUrl,
          checkedAt: now,
          httpStatus: status,
          responseType: 'redirect_to_homepage',
          destinationType: 'careers_homepage',
          isExactJobConfirmed: false,
          isSampleData,
          uncertaintyNotes: 'Posting redirected to employer careers homepage. Exact job posting is no longer active.',
          evidenceDetails: `Redirect chain terminated at careers homepage: ${finalUrl}`,
        }
      }
      if (finalStructuralType === 'search_results_page') {
        return {
          originalUrl,
          finalUrl,
          checkedAt: now,
          httpStatus: status,
          responseType: 'redirect_to_search',
          destinationType: 'search_results_page',
          isExactJobConfirmed: false,
          isSampleData,
          uncertaintyNotes: 'Posting redirected to general search results page.',
          evidenceDetails: `Redirect chain terminated at search page: ${finalUrl}`,
        }
      }
    }

    // Inspect HTTP status codes
    if (status === 403) {
      return {
        originalUrl,
        finalUrl,
        checkedAt: now,
        httpStatus: 403,
        responseType: 'access_denied_bot_protection',
        destinationType: initialStructuralType,
        isExactJobConfirmed: false,
        isSampleData,
        uncertaintyNotes: 'Source protected by Cloudflare/WAF bot challenge. Cannot verify headless.',
        evidenceDetails: 'HTTP 403 Forbidden. Job state unknown; source requires manual recheck (never mark closed).',
      }
    }

    if (status === 429) {
      return {
        originalUrl,
        finalUrl,
        checkedAt: now,
        httpStatus: 429,
        responseType: 'rate_limited',
        destinationType: initialStructuralType,
        isExactJobConfirmed: false,
        isSampleData,
        uncertaintyNotes: 'Source rate limit reached during automated check.',
        evidenceDetails: 'HTTP 429 Too Many Requests. Retrying in next cadence (never mark closed).',
      }
    }

    if (status === 404 || status === 410) {
      return {
        originalUrl,
        finalUrl,
        checkedAt: now,
        httpStatus: status,
        responseType: 'http_404_not_found',
        destinationType: initialStructuralType,
        isExactJobConfirmed: false,
        isSampleData,
        evidenceDetails: `HTTP ${status}: Destination returned Not Found / Gone.`,
      }
    }

    if (status >= 500) {
      return {
        originalUrl,
        finalUrl,
        checkedAt: now,
        httpStatus: status,
        responseType: 'network_error',
        destinationType: initialStructuralType,
        isExactJobConfirmed: false,
        isSampleData,
        uncertaintyNotes: `Employer server error (HTTP ${status}). Isolated failure.`,
        evidenceDetails: `HTTP ${status} server error encountered.`,
      }
    }

    // Inspect body content for Soft 404s
    const text = await res.text()
    for (const pattern of SOFT_404_PATTERNS) {
      if (pattern.test(text)) {
        return {
          originalUrl,
          finalUrl,
          checkedAt: now,
          httpStatus: status,
          responseType: 'soft_404_generic_content',
          destinationType: 'generic_portal',
          isExactJobConfirmed: false,
          isSampleData,
          uncertaintyNotes: 'Page returned HTTP 200 but text explicitly indicates the job is closed or missing.',
          evidenceDetails: `Soft-404 match: detected "${pattern.source}" in response body.`,
        }
      }
    }

    // Check if title or employer matches content
    let confirmed = true
    if (expectedTitle && !text.toLowerCase().includes(expectedTitle.toLowerCase().slice(0, 10))) {
      confirmed = false
    }
    if (expectedEmployer && !text.toLowerCase().includes(expectedEmployer.toLowerCase().slice(0, 6))) {
      confirmed = false
    }

    return {
      originalUrl,
      finalUrl,
      checkedAt: now,
      httpStatus: status,
      responseType: 'success_confirmed',
      destinationType: finalStructuralType === 'unknown' ? 'exact_job_page' : finalStructuralType,
      isExactJobConfirmed: confirmed,
      isSampleData,
      evidenceDetails: `HTTP 200 OK with specific job content substantiated at ${finalUrl}.`,
    }
  } catch (err: unknown) {
    const isTimeout =
      (err instanceof Error && err.name === 'TimeoutError') ||
      (err instanceof Error && err.message.toLowerCase().includes('timeout')) ||
      (err instanceof Error && err.name === 'AbortError')

    return {
      originalUrl,
      checkedAt: now,
      responseType: isTimeout ? 'timeout' : 'network_error',
      destinationType: classifyUrlStructure(originalUrl),
      isExactJobConfirmed: false,
      isSampleData,
      uncertaintyNotes: isTimeout
        ? 'Request timed out after waiting for employer host.'
        : `Network connectivity failure: ${err instanceof Error ? err.message : String(err)}`,
      evidenceDetails: isTimeout ? 'Verification timed out; source preserved without closing job.' : 'Network error occurred.',
    }
  }
}

/**
 * Maps a verification record to the corresponding user-facing status.
 */
export function deriveVerificationStatus(record: UrlVerificationRecord): VerificationStatus {
  if (record.isSampleData) {
    return 'Needs recheck'
  }

  switch (record.responseType) {
    case 'success_confirmed':
      return record.isExactJobConfirmed ? 'Verified' : 'Needs recheck'
    case 'soft_404_generic_content':
    case 'http_404_not_found':
      return 'Closed'
    case 'redirect_to_homepage':
    case 'redirect_to_search':
    case 'access_denied_bot_protection':
    case 'rate_limited':
    case 'timeout':
    case 'unverified_demo':
      return 'Needs recheck'
    case 'network_error':
      return 'Source error'
  }
}

/**
 * Produces accurate, transparent button label and action behavior.
 */
export function getLinkActionDescriptor(
  destinationType: DestinationType,
  verificationStatus: VerificationStatus,
  isSampleData: boolean
): {
  label: string
  isEnabled: boolean
  disabledReason?: string
  badgeText?: string
  badgeVariant: 'verified' | 'recheck' | 'closed' | 'demo'
} {
  if (verificationStatus === 'Closed') {
    return {
      label: 'Posting Closed',
      isEnabled: false,
      disabledReason: 'This job posting has been authoritatively closed or expired on the employer career portal.',
      badgeText: 'Closed on Source',
      badgeVariant: 'closed',
    }
  }

  if (isSampleData) {
    return {
      label: destinationType === 'careers_homepage' ? 'Visit Company Careers' : 'Visit Demo Link',
      isEnabled: true,
      badgeText: 'Sample Data',
      badgeVariant: 'demo',
    }
  }

  if (destinationType === 'careers_homepage') {
    return {
      label: 'Visit Company Careers',
      isEnabled: true,
      badgeText: 'Careers Homepage',
      badgeVariant: 'recheck',
    }
  }

  if (destinationType === 'search_results_page') {
    return {
      label: 'Search on Employer Portal',
      isEnabled: true,
      badgeText: 'Search Results',
      badgeVariant: 'recheck',
    }
  }

  if (destinationType === 'unreachable') {
    return {
      label: 'Domain Inaccessible',
      isEnabled: false,
      disabledReason: 'The target domain is currently unreachable or non-resolvable.',
      badgeText: 'Unreachable',
      badgeVariant: 'closed',
    }
  }

  return {
    label: 'Apply on Employer Site',
    isEnabled: true,
    badgeText: 'Direct Job Page',
    badgeVariant: 'verified',
  }
}
