import { createHash } from 'node:crypto'
import { parse } from 'parse5'
import { attr, elements, nodeText } from '../directoryExtraction/htmlIndex'
import { inspectPage } from '../careerRecon/evidence'
import { safeUrl, transportFailure, type Page } from '../careerRecon/transport'
import type { VerificationFailure, VerifiedListing } from './verify'

const category = /^\/go\/[\w%-]+\/[1-9]\d{0,12}\/$/
const posting = /^\/job\/[^/]+\/([1-9]\d{0,15})\/$/
const dom = (page: Page) => elements(parse(page.body, { scriptingEnabled: false }))
const hasClass = (node: ReturnType<typeof dom>[number], name: string) => attr(node, 'class')?.split(/\s+/).includes(name)
const nameKey = (name: string) => name.replace(/[®™]/g, '').normalize('NFKC').trim().toLowerCase()

function sameOrigin(raw: string | undefined, base: URL, allowEmptySearch = false) {
  if (!raw) return
  try {
    const link = safeUrl(raw, base)
    if (link.origin === base.origin && (!link.search || allowEmptySearch &&
      [...link.searchParams].every(([key, value]) =>
        link.searchParams.getAll(key).length === 1 &&
        (key === 'q' && value === '' || key === 'sortColumn' && value === 'referencedate' ||
          key === 'sortDirection' && value === 'desc'))) && !/%(?:2f|5c)/i.test(link.pathname)) return link
  } catch { /* Ignore unsafe routes. */ }
}

// This public Recruiting Marketing template identifies the provider without
// fetching its CDN, and links to a country category without search filters.
export function successFactorsScope(career: URL, page: Page) {
  if (page.contentType !== 'text/html' || page.truncated) return
  const nodes = dom(page)
  if (!nodes.some(node => node.tagName === 'link' && attr(node, 'rel') === 'stylesheet' &&
    /^(?:https:)?\/\/rmkcdn\.successfactors\.com\//.test(attr(node, 'href') ?? ''))) return
  const scopes = new Map<string, URL>()
  for (const node of nodes) {
    if (node.tagName !== 'a' || nodeText(node).toLowerCase() !== 'india') continue
    const url = sameOrigin(attr(node, 'href'), career)
    if (url && category.test(url.pathname)) scopes.set(url.href, url)
  }
  if (scopes.size === 1) return scopes.values().next().value
}

function parseListings(page: Page, scope: URL, offset: number) {
  const nodes = dom(page)
  const labels = nodes.filter(node => hasClass(node, 'paginationLabel'))
  const tables = nodes.filter(node => node.tagName === 'table' && attr(node, 'id') === 'searchresults')
  if (!offset && !tables.length && !labels.length && nodes.some(node => hasClass(node, 'noresults') &&
    /^No (?:jobs|results) (?:found|matching)/i.test(nodeText(node)))) return { total: 0, rows: [], next: undefined }
  if (tables.length !== 1 || labels.length !== 1) return
  const counts = /^Results ([\d,]+)\s*[–-]\s*([\d,]+) of ([\d,]+)$/.exec(nodeText(labels[0]))
  if (!counts) return
  const [first, last, total] = counts.slice(1).map(value => Number(value.replaceAll(',', '')))
  if (![first, last, total].every(Number.isSafeInteger) || first !== offset + 1 || last < first || last > total) return
  const rows = []
  for (const row of elements(tables[0]).filter(node => node.tagName === 'tr' && hasClass(node, 'data-row'))) {
    const links = new Map<string, { id: string; title: string; url: URL }>()
    for (const node of elements(row).filter(node => node.tagName === 'a' && hasClass(node, 'jobTitle-link'))) {
      const url = sameOrigin(attr(node, 'href'), scope)
      const id = url && posting.exec(url.pathname)?.[1]
      const title = nodeText(node)
      if (!url || !id || !title || title.length > 300 || links.has(url.href) && links.get(url.href)?.title !== title) return
      links.set(url.href, { id, title, url })
    }
    if (links.size !== 1) return
    rows.push([...links.values()][0])
  }
  if (rows.length !== last - offset) return
  const next = last < total ? nodes.filter(node => node.tagName === 'a')
    .map(node => sameOrigin(attr(node, 'href'), scope, true))
    .find(url => url?.pathname === scope.pathname + last + '/') : undefined
  if (last < total && !next) return
  return { total, rows, next }
}

function parseDetail(page: Page, record: { id: string; title: string; url: URL }, names: string[], now: number): VerifiedListing | undefined {
  const nodes = dom(page)
  const canonical = nodes.filter(node => node.tagName === 'link' && attr(node, 'rel') === 'canonical')
  if (canonical.length !== 1 || sameOrigin(attr(canonical[0], 'href'), record.url)?.href !== record.url.href) return
  const scopes = nodes.filter(node => attr(node, 'itemscope') !== undefined &&
    /^https?:\/\/schema\.org\/JobPosting$/.test(attr(node, 'itemtype') ?? ''))
  if (scopes.length !== 1) return
  const fields = elements(scopes[0])
  const values = (property: string) => [...new Set(fields.filter(node => attr(node, 'itemprop') === property)
    .map(node => attr(node, 'content') ?? nodeText(node)).filter(Boolean))]
  const employers = values('hiringOrganization')
  if (employers.length !== 1 || !names.some(name => nameKey(name) === nameKey(employers[0]))) return
  const titles = values('title')
  if (titles.length !== 1 || titles[0] !== record.title) return
  const statuses = values('employmentStatus').concat(values('jobPostingStatus'))
  if (statuses.some(status => !/^(?:active|open|published)$/i.test(status)) ||
      values('validThrough').some(value => !(Date.parse(value) > now))) return
  const applications = new Set<string>()
  for (const node of fields.filter(node => node.tagName === 'a' && hasClass(node, 'dialogApplyBtn'))) {
    try {
      const link = safeUrl(attr(node, 'href') ?? '', record.url)
      if (link.origin !== record.url.origin || link.pathname !== '/talentcommunity/apply/' + record.id + '/' ||
        [...link.searchParams].some(([key, value]) => key !== 'locale' || !/^[a-z]{2}_[A-Z]{2}$/.test(value))) return
      link.search = ''
      applications.add(link.href)
    } catch { return }
  }
  if (applications.size !== 1) return
  return { id: record.id, title: record.title, postingUrl: record.url.href, applicationUrl: [...applications][0],
    description: values('description')[0]?.slice(0, 20_000) ?? '',
    location: ['addressLocality', 'addressRegion', 'addressCountry'].flatMap(values).join(', ').slice(0, 120),
    employment: values('employmentType')[0] }
}

export interface SuccessFactorsProgress {
  fingerprint: string
  verifiedIds: string[]
  cursor: number
}

const MAX_INDEX_RECORDS = 500

export async function verifySuccessFactors(scope: URL, names: string[], options: {
  maxPages: number; maxDetails: number; now: number; previous?: unknown
}, read: (url: URL, phase: 'listing' | 'detail', offset?: number) => Promise<Page>) {
  const records: VerifiedListing[] = []
  const ids = new Map<string, { offset: number; row: number }>()
  const rows: Array<{ id: string; title: string; url: URL }> = []
  let url: URL | undefined = scope
  let total: number | undefined
  let pages = 0
  let accessible = false
  let detailsAttempted = 0
  let failure: VerificationFailure | undefined
  let listingIndexComplete = false
  let pendingDetails: number | undefined
  let progress: SuccessFactorsProgress | undefined
  const finish = (state: 'BLOCKED' | 'UNAVAILABLE' | 'MANUAL_REVIEW' | 'INCOMPLETE' | 'ENDPOINT_ACCESSIBLE' |
    'LISTINGS_VERIFIED' | 'PAGINATION_VERIFIED', reason: string, complete = false) =>
    ({ state, reason, complete, pages, accessible, records, detailsAttempted, failure, listingIndexComplete, total, pendingDetails, progress })
  const incomplete = (phase: 'listing' | 'detail', reason: string) => {
    failure = { phase, reason }
    return finish('INCOMPLETE', reason)
  }
  async function request(route: URL, phase: 'listing' | 'detail', offset?: number) {
    try {
      const page = await read(route, phase, offset)
      if (phase === 'listing' && page.status === 200) accessible = true
      const blocked = [401, 403, 407, 429, 451].includes(page.status) || (page.status === 503 && page.retryAfter)
      const reason = blocked ? 'upstream_restricted' : page.status !== 200 ? 'upstream_http_status'
        : page.truncated ? 'response_truncated' : page.contentType !== 'text/html' ? 'unexpected_content_type'
        : inspectPage(page, route).classification === 'BLOCKED_OR_RESTRICTED' ? 'restriction_marker' : undefined
      if (!reason) return page
      failure = { phase, reason, status: page.status }
    } catch (error) {
      failure = { phase, ...transportFailure(error) }
    }
  }
  while (url && pages < options.maxPages) {
    const page = await request(url, 'listing', rows.length)
    if (!page) {
      const reason = failure?.reason
      const state = reason === 'upstream_restricted' || reason === 'restriction_marker' || reason === 'host_rate_limited'
        ? 'BLOCKED' : reason === 'unsafe_dns' || reason === 'unsafe_url' ? 'MANUAL_REVIEW'
        : accessible ? 'INCOMPLETE' : 'UNAVAILABLE'
      return finish(pages ? 'INCOMPLETE' : state, 'successfactors_listing_unavailable')
    }
    const parsed = parseListings(page, scope, rows.length)
    if (!parsed || total !== undefined && parsed.total !== total) return incomplete('listing', 'successfactors_invalid_listing_contract')
    total = parsed.total
    const offset = rows.length
    for (const [index, row] of parsed.rows.entries()) {
      const first = ids.get(row.id)
      if (first) {
        const reason = first.offset === offset ? 'duplicate_listing_id_within_page' : 'overlapping_listing_pages'
        failure = { phase: 'listing', reason, duplicate: { requisitionId: row.id, firstOffset: first.offset,
          repeatedOffset: offset, firstRow: first.row, repeatedRow: index + 1 } }
        return finish('INCOMPLETE', reason)
      }
      ids.set(row.id, { offset, row: index + 1 })
      rows.push(row)
    }
    pages++
    if (total > MAX_INDEX_RECORDS) return incomplete('listing', 'successfactors_index_limit')
    url = parsed.next
  }
  if (url || rows.length !== total) return incomplete('listing', 'successfactors_verification_budget')
  listingIndexComplete = true
  pendingDetails = rows.length
  if (!rows.length) return finish('ENDPOINT_ACCESSIBLE', 'explicit_empty_scope', true)
  // Stable order and a fingerprint tying the cursor to the entire validated index.
  rows.sort((a, b) => a.id.localeCompare(b.id))
  const fingerprint = createHash('sha256').update(JSON.stringify([scope.href, names,
    rows.map(row => [row.id, row.title, row.url.href])])).digest('hex')
  const previous = options.previous as Partial<SuccessFactorsProgress> | undefined
  const verified = new Set<string>()
  let cursor = 0
  if (previous?.fingerprint === fingerprint && Array.isArray(previous.verifiedIds) &&
      previous.verifiedIds.length < rows.length && previous.verifiedIds.every(id => ids.has(id)) &&
      typeof previous.cursor === 'number' && Number.isInteger(previous.cursor) &&
      previous.cursor >= 0 && previous.cursor < rows.length) {
    for (const id of previous.verifiedIds) verified.add(id)
    cursor = previous.cursor
  }
  const batch = [...rows.slice(cursor), ...rows.slice(0, cursor)]
    .filter(row => !verified.has(row.id)).slice(0, options.maxDetails)
  for (const row of batch) {
    cursor = (rows.indexOf(row) + 1) % rows.length
    detailsAttempted++
    const detail = await request(row.url, 'detail')
    if (!detail) break
    const record = parseDetail(detail, row, names, options.now)
    if (!record) {
      failure ??= { phase: 'detail', reason: 'successfactors_invalid_job_identity_or_application' }
      continue
    }
    records.push(record)
    verified.add(row.id)
  }
  pendingDetails = rows.length - verified.size
  progress = { fingerprint, verifiedIds: [...verified], cursor }
  if (failure) return finish('INCOMPLETE', failure.reason === 'successfactors_invalid_job_identity_or_application'
    ? failure.reason : 'successfactors_detail_unavailable')
  if (pendingDetails) return incomplete('detail', 'successfactors_detail_budget')
  return finish(pages > 1 ? 'PAGINATION_VERIFIED' : 'LISTINGS_VERIFIED', 'successfactors_india_scope_verified', true)
}
