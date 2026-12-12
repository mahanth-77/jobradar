import { parse, type DefaultTreeAdapterTypes } from 'parse5'
import { safeUrl, type Page } from './transport'

const supported = new Set(['greenhouse', 'lever', 'ashby', 'smartrecruiters', 'workday'])
const domains = new Map([
  ['greenhouse.io', 'greenhouse'], ['lever.co', 'lever'], ['ashbyhq.com', 'ashby'],
  ['smartrecruiters.com', 'smartrecruiters'], ['myworkdayjobs.com', 'workday'],
  ['myworkdaysite.com', 'workday'], ['successfactors.com', 'sap_successfactors'],
  ['successfactors.eu', 'sap_successfactors'], ['oraclecloud.com', 'oracle_cloud'],
  ['icims.com', 'icims'], ['workable.com', 'workable'], ['bamboohr.com', 'bamboohr'],
  ['taleo.net', 'taleo'], ['jobvite.com', 'jobvite'], ['recruitee.com', 'recruitee'],
])
function provider(url: URL) {
  for (const [domain, name] of domains) {
    if (url.hostname !== domain && !url.hostname.endsWith('.' + domain)) continue
    if (name === 'oracle_cloud' && !/\/(?:hcmUI\/CandidateExperience|hcmRestApi)\b/i.test(url.pathname)) return undefined
    return name
  }
}

// Retain route vocabulary only. Tenant slugs and short identifiers can look
// identical, so unrecognized segments are never copied to the artifact.
const routeSegments = new Set([
  'api', 'embed', 'widget', 'board', 'boards', 'career', 'careers', 'job', 'jobs',
  'job-board', 'jobboard', 'job-search', 'jobpostings', 'posting', 'postings',
  'position', 'positions', 'opening', 'openings', 'vacancies', 'requisition',
  'search', 'listing', 'listings', 'apply', 'candidateexperience', 'candidate',
  'hcmui', 'hcmrestapi', 'external', 'sites', 'site', 'wday', 'cxs',
  'assets', 'static', 'app.js', 'jobs.js', 'jobs.json', 'positions.json', 'sitemap.xml',
])

export function reportUrl(url: URL): string {
  const path = []
  for (const segment of url.pathname.split('/')) {
    const key = segment.toLowerCase()
    // An allowlisted word can also be an identifier on these routes.
    if (/^(?:session(?:id)?|token|auth|credentials?|password|reset|invite|key|(?:user|profile|account|employee)s?)$/.test(key)) {
      path.push(key, '_')
      break
    }
    path.push(!segment ? '' : routeSegments.has(key) ? key
      : /^(?:v[1-9]|en-us|en-gb|en-in)$/.test(key) ? key : '_')
  }
  return (url.origin + path.join('/')).slice(0, 300)
}

export function inspectPage(page: Page, url: URL, onBoardLink?: (url: URL, kind: string) => void) {
  const references: Array<{ kind: string; url: string; provider?: string }> = []
  const structured = new Set<string>()
  let title: string | undefined
  let canonicalUrl: string | undefined
  const detailUrls = new Set<string>()
  const structuredJobs = new Set<string>()
  let scriptSeen = false
  let jsonListingObserved = false
  function publicLink(value: unknown) {
    if (typeof value !== 'string' || !/^(?:https:\/\/|\/(?!\/))/.test(value)) return undefined
    try {
      const link = safeUrl(value, url)
      return link.origin + link.pathname.replace(/\/$/, '')
    } catch { return undefined }
  }
  let appShell = false
  let restricted = false
  let feed = false
  const matches = new Map<string, string>()
  const direct = provider(url)
  if (direct) matches.set(direct, 'page_host')

  function record(raw: string, kind: string) {
    try {
      const link = safeUrl(raw, url)
      if (kind === 'link' || kind === 'iframe' || kind === 'feed') onBoardLink?.(link, kind)
      const detected = provider(link)
      const path = link.pathname
      const feedLink = kind === 'feed' || (kind === 'link' && /\/(?:api\/[^?#]*jobs|jobs\.json|positions\.json)\/?$/i.test(path))
      if (feedLink) feed = true
      if (kind === 'link' && link.origin === url.origin && path.replace(/\/$/, '') !== url.pathname.replace(/\/$/, '') &&
          /\/(?:job|jobs|position|requisition)\/[^/]+/i.test(path) &&
          !/\/(?:apply|search|filter|category|locations?|departments?|login|faq|benefits?)\b/i.test(path)) {
        detailUrls.add(path.replace(/\/$/, ''))
      }
      if (detected && ['link', 'iframe', 'script', 'feed'].includes(kind) && !matches.has(detected)) matches.set(detected, kind)
      if (detected || feedLink || ['iframe', 'script', 'sitemap'].includes(kind)) {
        const item = { kind: feedLink ? 'feed' : kind, url: reportUrl(link), provider: detected }
        if (references.length < 24 && !references.some(prior => prior.url === item.url && prior.kind === item.kind)) references.push(item)
      }
      return reportUrl(link)
    } catch {
      return undefined
    }
  }

  if (page.contentType === 'application/json') {
    try {
      const data = JSON.parse(page.body)
      const collections = [data?.jobs, data?.jobPostings, data?.positions, data?.openings]
      if (/\/(?:jobs|careers|positions|openings|vacancies)(?:\/|\.json$|$)/i.test(url.pathname)) collections.push(data)
      feed = collections.some(rows => Array.isArray(rows))
      jsonListingObserved = page.status === 200 && !page.truncated && collections.some(rows =>
        Array.isArray(rows) && rows.length > 0 && rows.every(row =>
          typeof row?.title === 'string' && row.title.trim() && (
            (typeof row.id === 'string' && row.id.trim()) || Number.isSafeInteger(row.id) ||
            [row.url, row.absolute_url, row.externalPath].some(publicLink)
          )),
      )
    } catch { /* An invalid JSON response is not feed evidence. */ }
  } else if (page.contentType.includes('html')) {
    const pending: DefaultTreeAdapterTypes.Node[] = [parse(page.body, { scriptingEnabled: false })]
    while (pending.length) {
      const node = pending.pop()!
      if ('childNodes' in node) for (let i = node.childNodes.length - 1; i >= 0; i--) pending.push(node.childNodes[i])
      if (!('attrs' in node)) continue
      const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]))
      const text = () => node.childNodes.map(child => 'value' in child ? child.value : '').join('')
      if (node.tagName === 'title' && title === undefined) {
        const value = text().replace(/[^\p{L}\p{N} .,&|:()'-]/gu, ' ').replace(/\s+/g, ' ').trim()
        // Restriction markers are inspected locally. Only generic career titles are emitted.
        restricted ||= /^(?:access denied|verify you are human|just a moment|request blocked|captcha)\b/i.test(value)
        if (/^(?:careers|jobs|career opportunities|open positions|job search|join our team)$/i.test(value)) title = value
      }
      if (/^(?:app|root|__next)$/.test(attrs.id ?? '') && !node.childNodes.length) appShell = true
      for (const itemtype of (attrs.itemtype ?? '').split(/\s+/)) {
        if (/^https?:\/\/schema\.org\/JobPosting$/.test(itemtype)) structured.add('JobPosting')
      }
      if (node.tagName === 'script' && attrs.type === 'application/ld+json') {
        try {
          const values: unknown[] = [JSON.parse(text())]
          while (values.length) {
            const value = values.pop()
            if (Array.isArray(value)) {
              for (const entry of value) values.push(entry)
            } else if (value && typeof value === 'object') {
              const record = value as Record<string, unknown>
              const types = Array.isArray(record['@type']) ? record['@type'] : [record['@type']]
              for (const type of types) {
                if (typeof type !== 'string') continue
                const name = type.replace(/^https?:\/\/schema\.org\//, '')
                if (['JobPosting', 'ItemList', 'Organization', 'WebSite', 'WebPage', 'BreadcrumbList'].includes(name)) structured.add(name)
                if (name === 'JobPosting' && typeof record.title === 'string' && record.title.trim()) {
                  const identifier = record.identifier
                  const value = typeof identifier === 'object' && identifier
                    ? (identifier as { value?: unknown }).value : identifier
                  const identity = publicLink(record.url) ?? publicLink(record['@id']) ??
                    (typeof value === 'string' && value.trim() ? value.trim() : undefined)
                  if (identity) structuredJobs.add(identity)
                }
              }
              for (const child of Object.values(record)) if (child && typeof child === 'object') values.push(child)
            }
          }
        } catch { /* Invalid JSON-LD cannot establish structured data evidence. */ }
      }
      if (node.tagName === 'script' && attrs.src && record(attrs.src, 'script')) scriptSeen = true
      if (node.tagName === 'iframe' && attrs.src) record(attrs.src, 'iframe')
      if (node.tagName === 'a' && attrs.href) record(attrs.href, /sitemap/i.test(attrs.href) ? 'sitemap' : 'link')
      if (node.tagName === 'link' && attrs.href) {
        const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/)
        if (rel.includes('canonical')) canonicalUrl ??= record(attrs.href, 'canonical')
        if (rel.includes('sitemap')) record(attrs.href, 'sitemap')
        if (rel.includes('alternate') && /(?:job|career|position|opening|vacanc|requisition)/i.test(attrs.href.split(/[?#]/, 1)[0]) && /^application\/json$/i.test(attrs.type ?? '')) record(attrs.href, 'feed')
      }
    }
  }

  const providers = [...matches].map(([name, signal]) => ({
    name, signal, confidence: signal === 'page_host' ? 'high' : 'candidate', supported: supported.has(name),
  }))
  const detailLinks = detailUrls.size
  const signals = [
    ...(jsonListingObserved || feed ? ['PUBLIC_JSON_FEED_CANDIDATE'] : []),
    ...(structuredJobs.size >= 2 ? ['PUBLIC_STRUCTURED_DATA_CANDIDATE'] : []),
    ...(detailLinks >= 2 ? ['STATIC_HTML_CANDIDATE'] : []),
    ...(providers.some(match => match.supported) ? ['EXISTING_ATS_SUPPORTED'] : []),
    ...(providers.some(match => !match.supported) ? ['NEW_ATS_CANDIDATE'] : []),
    ...(structured.has('JobPosting') && structuredJobs.size < 2 ? ['DETAIL_PAGE_STRUCTURED_DATA_ONLY'] : []),
    ...(appShell && scriptSeen ? ['JS_RENDERED_CANDIDATE'] : []),
  ]
  const classification = restricted ? 'BLOCKED_OR_RESTRICTED'
    : jsonListingObserved ? 'PUBLIC_JSON_FEED_CANDIDATE'
    : signals.find(signal => signal !== 'PUBLIC_JSON_FEED_CANDIDATE') ?? signals[0] ??
      (page.truncated || page.contentType === 'application/json' ? 'NEEDS_MANUAL_REVIEW' : 'UNKNOWN')
  return { title, canonicalUrl, providers, references, structuredTypes: [...structured].sort(),
    structuredJobCount: structuredJobs.size, publicListingsVerified: !restricted && jsonListingObserved,
    signals, feedEvidence: feed, detailLinks, classification, truncated: !!page.truncated }
}
