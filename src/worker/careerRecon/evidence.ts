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
const provider = (host: string) => [...domains].find(([domain]) => host === domain || host.endsWith('.' + domain))?.[1]

export function reportUrl(url: URL): string {
  // Query strings, fragments and opaque path segments can carry session data.
  const path = url.pathname.split('/').map(segment =>
    /^[a-z0-9._~-]{1,48}$/i.test(segment) && !/^[a-f0-9]{16,}$/i.test(segment) ? segment : segment ? '_' : '',
  ).join('/')
  return (url.origin + path).slice(0, 300)
}

export function inspectPage(page: Page, url: URL) {
  const references: Array<{ kind: string; url: string; provider?: string }> = []
  const structured = new Set<string>()
  let title: string | undefined
  let canonicalUrl: string | undefined
  let detailLinks = 0
  let appShell = false
  let restricted = false
  let feed = false
  const matches = new Map<string, string>()
  const direct = provider(url.hostname)
  if (direct) matches.set(direct, 'page_host')

  function record(raw: string, kind: string) {
    try {
      const link = safeUrl(raw, url)
      const detected = provider(link.hostname)
      const path = link.pathname
      const feedLink = kind === 'feed' || (kind === 'link' && /\/(?:api\/[^?#]*jobs|jobs\.json|positions\.json)\/?$/i.test(path))
      if (feedLink) feed = true
      if (kind === 'link' && /\/(?:job|jobs|position|requisition)\/[^/]+/i.test(path)) detailLinks++
      if (detected && !matches.has(detected)) matches.set(detected, kind)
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
      feed = [data?.jobs, data?.jobPostings, data?.positions, data?.openings].some(
        rows => Array.isArray(rows) && rows.some(row => typeof row?.title === 'string'),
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
        for (const match of text().matchAll(/"@type"\s*:\s*(?:"([^"]+)"|\[([^\]]{0,200})\])/g)) {
          for (const type of match[1] ? [match[1]] : (match[2].match(/[A-Za-z]+/g) ?? [])) {
            if (['JobPosting', 'ItemList', 'Organization', 'WebSite', 'WebPage', 'BreadcrumbList'].includes(type)) structured.add(type)
          }
        }
      }
      if (node.tagName === 'script' && attrs.src) record(attrs.src, 'script')
      if (node.tagName === 'iframe' && attrs.src) record(attrs.src, 'iframe')
      if (node.tagName === 'a' && attrs.href) record(attrs.href, /sitemap/i.test(attrs.href) ? 'sitemap' : 'link')
      if (node.tagName === 'link' && attrs.href) {
        const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/)
        if (rel.includes('canonical')) canonicalUrl ??= record(attrs.href, 'canonical')
        if (rel.includes('sitemap')) record(attrs.href, 'sitemap')
        if (rel.includes('alternate') && /^(application\/(?:json|rss\+xml|atom\+xml))$/i.test(attrs.type ?? '')) record(attrs.href, 'feed')
      }
    }
  }

  const providers = [...matches].map(([name, signal]) => ({
    name, signal, confidence: signal === 'page_host' ? 'high' : 'candidate', supported: supported.has(name),
  }))
  const classification = restricted ? 'BLOCKED_OR_RESTRICTED'
    : providers.some(match => match.supported) ? 'EXISTING_ATS_SUPPORTED'
    : providers.length ? 'NEW_ATS_CANDIDATE'
    : feed ? 'PUBLIC_JSON_FEED_CANDIDATE'
    : detailLinks >= 2 ? 'STATIC_HTML_CANDIDATE'
    : structured.has('JobPosting') ? 'DETAIL_PAGE_STRUCTURED_DATA_ONLY'
    : appShell && references.some(ref => ref.kind === 'script') ? 'JS_RENDERED_CANDIDATE'
    : page.truncated || page.contentType === 'application/json' ? 'NEEDS_MANUAL_REVIEW'
    : 'UNKNOWN'
  return { title, canonicalUrl, providers, references, structuredTypes: [...structured].sort(),
    feedEvidence: feed, detailLinks, classification, truncated: !!page.truncated }
}
