import { parse } from 'parse5'
import { object } from '../atsVerification/adapters'
import { safeUrl, type Page } from '../careerRecon/transport'
import { attr, elements, nodeText } from './htmlIndex'

const nameKey = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const routeKey = (url: URL) => url.origin + url.pathname.replace(/\/$/, '')
const detailShape = /\/(?:job|jobs|opening|openings|position|positions|requisition)\/[^/]+\/?$/i

function link(raw: string, base: URL) {
  try {
    const url = safeUrl(raw, base)
    if (url.origin === base.origin && !url.search && detailShape.test(url.pathname) &&
        !/\/(?:search|apply|login|list|locations?|categories|all)\/?$/i.test(url.pathname)) return url
  } catch { /* Ignore nonpublic or malformed URLs. */ }
}

export async function retrieveStructuredJobs(career: URL, page: Page, employer: string,
  read: (url: URL) => Promise<Page>, now: number, limit: number) {
  const jobs = new Set<string>()
  if (page.contentType !== 'text/html' || page.truncated) return jobs
  const index = elements(parse(page.body, { scriptingEnabled: false }))
  const candidates = new Map<string, URL>()
  for (const node of index) {
    if (node.tagName !== 'a') continue
    const raw = attr(node, 'href')
    const url = raw && link(raw, career)
    if (url) candidates.set(routeKey(url), url)
    if (candidates.size >= limit) break
  }

  function extract(body: string, expected?: URL) {
    for (const node of elements(parse(body, { scriptingEnabled: false }))) {
      if (node.tagName !== 'script' || attr(node, 'type') !== 'application/ld+json') continue
      try {
        const pending: unknown[] = [JSON.parse(nodeText(node, true))]
        while (pending.length) {
          const value = pending.pop()
          if (Array.isArray(value)) {
            for (const child of value) pending.push(child)
            continue
          }
          const row = object(value)
          const type = Array.isArray(row['@type']) ? row['@type'] : [row['@type']]
          const org = object(row.hiringOrganization).name
          if (type.some(name => name === 'JobPosting' || name === 'https://schema.org/JobPosting') &&
              typeof org === 'string' && nameKey(org) === nameKey(employer) &&
              typeof row.title === 'string' && /[\p{L}]/u.test(row.title) &&
              (row.validThrough === undefined || typeof row.validThrough === 'string' && Date.parse(row.validThrough) > now) &&
              typeof row.url === 'string') {
            const url = link(row.url, career)
            if (url && (expected ? routeKey(url) === routeKey(expected) : candidates.has(routeKey(url)))) {
              jobs.add(routeKey(url))
            }
          }
          for (const child of Object.values(row)) if (child && typeof child === 'object') pending.push(child)
        }
      } catch { /* Malformed JSON-LD is not job evidence. */ }
    }
  }

  extract(page.body)
  for (const [key, url] of candidates) {
    if (jobs.has(key)) continue
    try {
      const detail = await read(url)
      if (detail.status === 200 && detail.contentType === 'text/html' && !detail.truncated) extract(detail.body, url)
      if ([401, 403, 407, 429, 451].includes(detail.status) || (detail.status === 503 && detail.retryAfter)) break
    } catch { break }
  }
  return jobs
}
