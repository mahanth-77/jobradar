import { parse } from 'parse5'
import { object } from '../atsVerification/adapters'
import { safeUrl, type Page } from '../careerRecon/transport'
import { attr, elements, nodeText } from './htmlIndex'

const nameKey = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const routeKey = (url: URL) => url.origin + url.pathname.replace(/\/$/, '')
function tiedApplication(nodes: ReturnType<typeof elements>, expected: URL): string | undefined {
  const id = /-jid-(\d+)\/?$/.exec(expected.pathname)?.[1]
  if (!id) return
  const choices = new Set<string>()
  for (const node of nodes) {
    if (node.tagName !== 'a' || !/^apply(?: now)?$/i.test(nodeText(node))) continue
    try {
      const url = safeUrl(attr(node, 'href') ?? '', expected)
      const workflow = url.searchParams.get('workflowId')
      if (url.origin !== expected.origin || url.pathname !== '/Workflow' ||
          url.searchParams.get('vacancyId') !== id || !workflow ||
          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(workflow) ||
          [...url.searchParams].length !== 2) continue
      choices.add(url.origin + '/Workflow?vacancyId=' + id + '&workflowId=' + workflow)
    } catch { /* Do not accept off-site or ambiguous application links. */ }
  }
  if (choices.size === 1) return [...choices][0]
}

const detailShape = /\/(?:job|jobs|opening|openings|position|positions|requisition)\/[^/]+\/?$/i

function link(raw: string, base: URL) {
  try {
    const url = safeUrl(raw, base)
    if (url.origin === base.origin && !url.search && detailShape.test(url.pathname) &&
        !/\/(?:search|apply|login|list|locations?|categories|all)\/?$/i.test(url.pathname)) return url
  } catch { /* Ignore nonpublic or malformed URLs. */ }
}

// Read only explicit schema.org properties and stay inside the declared item
// scope. Plain HTML headings and links remain discovery evidence.
function microdata(nodes: ReturnType<typeof elements>) {
  type Element = (typeof nodes)[number]
  function properties(root: Element) {
    const values = new Map<string, string | Element>()
    const ambiguous = new Set<string>()
    for (const field of elements(root).slice(1)) {
      let parent = field.parentNode
      while (parent && parent !== root && !('attrs' in parent && attr(parent, 'itemscope') !== undefined)) {
        parent = 'parentNode' in parent ? parent.parentNode : null
      }
      if (parent !== root) continue
      const key = attr(field, 'itemprop')
      if (!key) continue
      if (values.has(key)) ambiguous.add(key)
      values.set(key, attr(field, 'itemscope') !== undefined ? field
        : attr(field, 'content') ?? attr(field, 'href') ?? attr(field, 'datetime') ?? nodeText(field))
    }
    for (const key of ambiguous) values.delete(key)
    return values
  }
  return nodes.filter(node => attr(node, 'itemscope') !== undefined &&
    attr(node, 'itemtype') === 'https://schema.org/JobPosting').map(node => {
    const fields = properties(node)
    const employer = fields.get('hiringOrganization')
    const value = (key: string) => {
      const field = fields.get(key)
      return typeof field === 'string' ? field : undefined
    }
    const rawName = employer && typeof employer !== 'string' && attr(employer, 'itemtype') === 'https://schema.org/Organization'
      ? properties(employer).get('name') : undefined
    return { '@type': 'JobPosting', title: value('title'), url: value('url'),
      hiringOrganization: { name: typeof rawName === 'string' ? rawName : undefined }, directApply: value('directApply') === 'true',
      validThrough: value('validThrough'), description: value('description'),
      employmentType: value('employmentType'), jobLocationType: value('jobLocationType') }
  })
}

export interface StructuredJob {
  vacancyId?: string
  title: string
  url: string
  applicationUrl: string
  description: string
  location: string
  experience: string
  employment?: string | string[]
  workplace?: string
}

export async function retrieveStructuredJobs(career: URL, page: Page, employer: string,
  read: (url: URL) => Promise<Page>, now: number, limit: number, ownership?: { names: string[]; tiedApplication: boolean }) {
  const jobs = new Set<string>()
  const verified = new Map<string, StructuredJob>()
  const ambiguous = new Set<string>()
  if (page.contentType !== 'text/html' || page.truncated) return { jobs, verified: [] as StructuredJob[] }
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
    const nodes = elements(parse(body, { scriptingEnabled: false }))
    const canonical = nodes.filter(node => node.tagName === 'link' && attr(node, 'rel')?.split(/\s+/).includes('canonical'))
    if (expected && canonical.some(node => {
      const url = link(attr(node, 'href') ?? '', career)
      return !url || routeKey(url) !== routeKey(expected)
    })) return
    const pending: unknown[] = microdata(nodes)
    for (const node of nodes) {
      if (node.tagName !== 'script' || attr(node, 'type') !== 'application/ld+json') continue
      try { pending.push(JSON.parse(nodeText(node, true))) } catch { /* Ignore malformed JSON-LD. */ }
    }
    while (pending.length) {
      const value = pending.pop()
      if (Array.isArray(value)) {
        for (const child of value) pending.push(child)
        continue
      }
      const row = object(value)
      const type = Array.isArray(row['@type']) ? row['@type'] : [row['@type']]
      const org = object(row.hiringOrganization).name
      if (expected && type.some(name => name === 'JobPosting' || name === 'https://schema.org/JobPosting') &&
          typeof row.url === 'string' && typeof org === 'string') {
        const declared = link(row.url, career)
        if (declared && routeKey(declared) === routeKey(expected) &&
            ownership?.names.length && !ownership.names.some(name => nameKey(org) === nameKey(name))) {
          ambiguous.add(routeKey(expected))
        }
      }
      if (type.some(name => name === 'JobPosting' || name === 'https://schema.org/JobPosting') &&
          typeof org === 'string' && [employer, ...(ownership?.names ?? [])].some(name => nameKey(org) === nameKey(name)) &&
          typeof row.title === 'string' && /[\p{L}]/u.test(row.title) &&
          (row.validThrough === undefined || typeof row.validThrough === 'string' && Date.parse(row.validThrough) > now) &&
          typeof row.url === 'string') {
        const url = link(row.url, career)
        if (url && (expected ? routeKey(url) === routeKey(expected) : candidates.has(routeKey(url)))) {
          const key = routeKey(url)
          jobs.add(key)
          if (!expected || !ownership?.names.some(name => nameKey(org) === nameKey(name))) continue
          const application = ownership.tiedApplication ? tiedApplication(nodes, expected)
            : row.directApply === true ? key : undefined
          if (!application) continue
          const vacancyId = ownership.tiedApplication ? /-jid-(\d+)\/?$/.exec(expected.pathname)?.[1] : undefined
          const places = Array.isArray(row.jobLocation) ? row.jobLocation : [row.jobLocation]
          const locations = places.map(place => {
            const address = object(object(place).address)
            return [address.addressLocality, address.addressRegion, address.addressCountry]
              .filter(value => typeof value === 'string' && value.trim()).join(', ')
          }).filter(Boolean)
          const record = { vacancyId, title: row.title.trim(), url: key, applicationUrl: application,
            description: typeof row.description === 'string' ? row.description.slice(0, 20_000) : '',
            location: [...new Set(locations)].join('; ').slice(0, 120),
            experience: typeof row.experienceRequirements === 'string' ? row.experienceRequirements : '',
            employment: typeof row.employmentType === 'string' ? row.employmentType
              : Array.isArray(row.employmentType) && row.employmentType.every(value => typeof value === 'string')
                ? row.employmentType : undefined,
            workplace: row.jobLocationType === 'TELECOMMUTE' ? 'remote' : undefined }
          const prior = verified.get(key)
          if (prior && (prior.title !== record.title || prior.applicationUrl !== record.applicationUrl)) ambiguous.add(key)
          verified.set(key, record)
        }
      }
      for (const child of Object.values(row)) if (child && typeof child === 'object') pending.push(child)
    }
  }

  extract(page.body)
  for (const [key, url] of candidates) {
    if (jobs.has(key) && !ownership?.names.length) continue
    try {
      const detail = await read(url)
      if (detail.status === 200 && detail.contentType === 'text/html' && !detail.truncated) extract(detail.body, url)
      if ([401, 403, 407, 429, 451].includes(detail.status) || (detail.status === 503 && detail.retryAfter)) break
    } catch { break }
  }
  const distinct = [...verified].filter(([key]) => !ambiguous.has(key)).map(([, job]) => job)
  return { jobs, verified: distinct.length >= 2 ? distinct : [] }
}
