type Data = Record<string, unknown>
export const PAGE_SIZE = 25
const slug = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const digits = /^[1-9][0-9]{0,19}$/

export function object(value: unknown): Data {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {}
}

function integer(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

export interface Board {
  token: string
  endpoint: URL
  provider: Adapter
}
export interface Listing {
  id: unknown
  title: unknown
  application: unknown
  posting?: unknown
  description?: unknown
  location?: unknown
  employment?: unknown
  workplace?: unknown
  employerBoard?: unknown
}
export interface ListingPage {
  records: Listing[]
  count: number
  total?: number
  done: boolean
}

export interface Adapter {
  name: string
  pagination: 'offset' | 'single_response'
  hosts: readonly string[]
  recognize(url: URL): { token: string; endpoint: URL } | undefined
  parse(payload: unknown, offset: number, board: Board): ListingPage | undefined
  application(url: URL, board: Board, id: string): boolean
  detail?(board: Board, id: string): URL | undefined
}

const segments = (url: URL) => url.pathname.split('/').filter(Boolean)
const api = (origin: string, path: string, token: string) => new URL(path + token, origin)
const row = (raw: unknown, id: string, title: string, ...urls: string[]): Listing => {
  const data = object(raw)
  const location = object(data.location)
  const categories = object(data.categories)
  return { id: data[id], title: data[title], application: urls.map(key => data[key]).find(value => value != null),
    posting: data.hostedUrl ?? data.jobUrl ?? data.absolute_url ?? data.postingUrl ?? data.jobAdUrl,
    location: categories.location ?? (typeof data.location === 'string' ? data.location : location.name) ??
      [location.city, location.region, location.country].filter(value => typeof value === 'string' && value.trim()).join(', '),
    description: data.descriptionPlain ?? data.content ?? data.description }
}

const greenhouse: Adapter = {
  name: 'greenhouse', pagination: 'single_response',
  hosts: ['boards.greenhouse.io', 'job-boards.greenhouse.io', 'boards-api.greenhouse.io'],
  recognize(url) {
    const parts = segments(url)
    const onApi = url.hostname === 'boards-api.greenhouse.io'
    if (onApi ? !/^\/v1\/boards\/[^/]+\/jobs\/?$/.test(url.pathname)
      : !/^\/[^/]+(?:\/jobs\/[0-9]+)?\/?$/.test(url.pathname)) return
    const token = parts[onApi ? 2 : 0]
    return { token, endpoint: api('https://boards-api.greenhouse.io', '/v1/boards/', token + '/jobs') }
  },
  parse(payload) {
    const { jobs, meta } = object(payload)
    if (!Array.isArray(jobs)) return
    const total = integer(object(meta).total)
    return { records: jobs.map(job => row(job, 'id', 'title', 'absolute_url')),
      count: jobs.length, total, done: total === jobs.length }
  },
  application(url, board, id) {
    const [token, route, job, ...rest] = segments(url)
    return this.hosts.slice(0, 2).includes(url.hostname) && token === board.token &&
      route === 'jobs' && job === id && !rest.length && digits.test(id)
  },
}

const lever: Adapter = {
  name: 'lever', pagination: 'offset', hosts: ['jobs.lever.co', 'jobs.eu.lever.co', 'api.lever.co', 'api.eu.lever.co'],
  recognize(url) {
    const onApi = url.hostname.startsWith('api.')
    const parts = segments(url)
    if (onApi ? !/^\/v0\/postings\/[^/]+\/?$/.test(url.pathname)
      : !(parts.length === 1 || parts.length >= 2 && parts.length <= 3 && uuid.test(parts[1]) &&
        (parts.length === 2 || parts[2] === 'apply'))) return
    const token = parts[onApi ? 2 : 0]
    const eu = url.hostname.includes('.eu.')
    return { token, endpoint: api(eu ? 'https://api.eu.lever.co' : 'https://api.lever.co', '/v0/postings/', token) }
  },
  parse(payload) {
    if (!Array.isArray(payload) || payload.length > PAGE_SIZE) return
    return { records: payload.map(job => ({
      ...row(job, 'id', 'text', 'applyUrl', 'hostedUrl'),
      employment: object(object(job).categories).commitment, workplace: object(job).workplaceType,
    })),
      count: payload.length, done: payload.length === 0 }
  },
  application(url, board, id) {
    const [token, job, action, ...rest] = segments(url)
    return url.hostname === board.endpoint.hostname.replace(/^api\./, 'jobs.') &&
      token === board.token && job === id && uuid.test(id) && (!action || action === 'apply') && !rest.length
  },
}

const ashby: Adapter = {
  name: 'ashby', pagination: 'single_response', hosts: ['jobs.ashbyhq.com', 'api.ashbyhq.com'],
  recognize(url) {
    const parts = segments(url)
    const onApi = url.hostname === 'api.ashbyhq.com'
    if (onApi ? !/^\/posting-api\/job-board\/[^/]+\/?$/.test(url.pathname)
      : !(parts.length === 1 || parts.length >= 2 && parts.length <= 3 && uuid.test(parts[1]) &&
        (parts.length === 2 || parts[2] === 'application'))) return
    const token = parts[onApi ? 2 : 0]
    return { token, endpoint: api('https://api.ashbyhq.com', '/posting-api/job-board/', token) }
  },
  parse(payload, _offset, board) {
    const { jobs } = object(payload)
    if (!Array.isArray(jobs)) return
    if (jobs.some(job => typeof object(job).isListed !== 'boolean')) return
    const listed = jobs.filter(job => object(job).isListed === true)
    const records = listed.map(job => {
      const { title, jobUrl, applyUrl } = object(job)
      let id: string | undefined
      if (typeof jobUrl === 'string') {
        try {
          const url = new URL(jobUrl)
          const [, candidate, ...rest] = segments(url)
          if (!rest.length && this.application(url, board, candidate ?? '')) id = candidate
        } catch { /* Invalid job URL does not provide an identifier. */ }
      }
      return { ...row(job, 'id', 'title', 'applyUrl'), id, title, application: applyUrl, location: object(job).location,
        employment: object(job).employmentType, workplace: object(job).workplaceType }
    })
    return { records, count: listed.length, done: true }
  },
  application(url, board, id) {
    const [token, job, action, ...rest] = segments(url)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      url.hostname === 'jobs.ashbyhq.com' && token === board.token && job === id &&
      uuid.test(id) && (!action || action === 'application') && !rest.length
  },
}

const smartrecruiters: Adapter = {
  name: 'smartrecruiters', pagination: 'offset',
  hosts: ['careers.smartrecruiters.com', 'jobs.smartrecruiters.com', 'api.smartrecruiters.com'],
  recognize(url) {
    const parts = segments(url)
    const onApi = url.hostname === 'api.smartrecruiters.com'
    const isJob = url.hostname === 'jobs.smartrecruiters.com'
    if (onApi ? !/^\/v1\/companies\/[^/]+\/postings\/?$/.test(url.pathname)
      : !(parts.length === 1 || isJob && parts.length === 2 && /^[0-9]+(?:-|$)/.test(parts[1]))) return
    const token = parts[onApi ? 2 : 0]
    return { token, endpoint: api('https://api.smartrecruiters.com', '/v1/companies/', token + '/postings') }
  },
  parse(payload, offset) {
    const { content, totalFound, offset: reportedOffset } = object(payload)
    const total = integer(totalFound)
    if (!Array.isArray(content) || reportedOffset !== offset || total === undefined || content.length > PAGE_SIZE ||
        offset + content.length > total) return
    return { records: content.map(job => ({
      ...row(job, 'id', 'name', 'applyUrl', 'jobAdUrl', 'postingUrl'),
      employment: object(object(job).typeOfEmployment).label, employerBoard: object(object(job).company).identifier,
    })),
      count: content.length, total, done: offset + content.length === total }
  },
  detail(board, id) {
    if (digits.test(id)) return new URL(board.endpoint.pathname + '/' + id, board.endpoint)
  },
  application(url, board, id) {
    const [token, job, ...rest] = segments(url)
    return ['jobs.smartrecruiters.com', 'www.smartrecruiters.com'].includes(url.hostname) &&
      token.toLowerCase() === board.token.toLowerCase() && digits.test(id) &&
      (job === id || !!job?.startsWith(id + '-')) && !rest.length
  },
}

export function boardFromUrl(url: URL): Board | undefined {
  const provider = [greenhouse, lever, ashby, smartrecruiters].find(adapter => adapter.hosts.includes(url.hostname))
  const candidate = provider?.recognize(url)
  if (!provider || !candidate || !slug.test(candidate.token) ||
      /^(?:login|signin|search|jobs|careers|privacy|about|embed)$/i.test(candidate.token)) return
  return { ...candidate, provider }
}

export function pageUrl(board: Board, offset: number) {
  const url = new URL(board.endpoint)
  if (board.provider.name === 'lever') {
    url.searchParams.set('mode', 'json')
    url.searchParams.set('skip', String(offset))
    url.searchParams.set('limit', String(PAGE_SIZE))
  } else if (board.provider.name === 'smartrecruiters') {
    url.searchParams.set('destination', 'PUBLIC')
    url.searchParams.set('offset', String(offset))
    url.searchParams.set('limit', String(PAGE_SIZE))
  }
  return url
}
