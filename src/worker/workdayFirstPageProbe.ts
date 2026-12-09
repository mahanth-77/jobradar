import { EMPLOYER_SOURCE_REGISTRY } from '../services/registry/sourceRegistry'

const approvedSourceIds = new Set([
  'src-workday-nvidia',
  'src-workday-adobe',
  'src-workday-salesforce',
  'src-workday-postman',
  'src-workday-thermo-fisher',
  'src-wd-kyndryl',
  'src-workday-target',
  'src-workday-redhat',
  'src-workday-broadcom',
  'src-workday-micron',
])
const SAFE_HEADERS = ['server', 'via', 'retry-after', 'cf-ray', 'x-request-id'] as const
const MAX_SOURCES = 8
const MAX_INTERVAL_MS = 30_000
const REQUEST_TIMEOUT_MS = 20_000

export interface FirstPageProbeOptions {
  sourceIds: readonly string[]
  intervalMs: number
  customFetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
}

function validRetryAfter(value: string | null): boolean {
  if (!value) return false
  if (/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return Number.isFinite(Number(value))
  const parsed = Date.parse(value)
  return Number.isFinite(parsed)
}

export async function probeWorkdayFirstPages(options: FirstPageProbeOptions) {
  const ids = new Set(options.sourceIds)
  if (ids.size < 1 || ids.size > MAX_SOURCES || ids.size !== options.sourceIds.length) {
    throw new Error('Expected one to eight distinct approved Workday source IDs')
  }
  if (!Number.isInteger(options.intervalMs) || options.intervalMs < 5_000 || options.intervalMs > MAX_INTERVAL_MS) {
    throw new Error('Probe interval must be between 5000 and 30000 milliseconds')
  }

  const selected = options.sourceIds.map(id => {
    if (!approvedSourceIds.has(id)) throw new Error('Unapproved Workday source')
    const source = EMPLOYER_SOURCE_REGISTRY.find(entry => entry.id === id &&
      entry.platform === 'workday' && entry.verifiedWorking && entry.workdayConfig)
    if (!source?.workdayConfig) throw new Error('Unverified Workday source')
    return { id, config: source.workdayConfig }
  })
  const fetcher = options.customFetch ?? fetch
  const sleep = options.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)))
  const results = []

  for (let index = 0; index < selected.length; index++) {
    const { id, config } = selected[index]
    if (index > 0) await sleep(options.intervalMs)
    const url = `https://${config.tenant}.${config.host}.myworkdayjobs.com/wday/cxs/${config.tenant}/${config.site}/jobs`
    const started = Date.now()
    let status: number | null = null
    let retryAfterPresent = false
    let retryAfterValid = false
    let headersPresent: Record<string, boolean> = Object.fromEntries(SAFE_HEADERS.map(name => [name, false]))
    let outcome: 'success' | 'rate_limited' | 'http_error' | 'invalid_response' | 'timeout' | 'network_error' = 'network_error'
    try {
      const response = await fetcher(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'application/json',
        },
        body: JSON.stringify({ appliedFacets: {}, limit: 1, offset: 0, searchText: '' }),
        redirect: 'error',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
      status = response.status
      headersPresent = Object.fromEntries(SAFE_HEADERS.map(name => [name, response.headers.has(name)]))
      retryAfterPresent = response.headers.has('retry-after')
      retryAfterValid = validRetryAfter(response.headers.get('retry-after'))
      if (response.status === 429) outcome = 'rate_limited'
      else if (!response.ok) outcome = 'http_error'
      else {
        const payload: unknown = await response.json().catch(() => null)
        outcome = payload && typeof payload === 'object' &&
          typeof (payload as { total?: unknown }).total === 'number' &&
          Array.isArray((payload as { jobPostings?: unknown }).jobPostings)
          ? 'success' : 'invalid_response'
      }
    } catch (error) {
      outcome = error instanceof DOMException && error.name === 'TimeoutError' ? 'timeout' : 'network_error'
    }
    results.push({
      sourceId: id,
      outcome,
      status,
      latencyMs: Date.now() - started,
      retryAfterPresent,
      retryAfterValid,
      headersPresent,
    })
  }

  return {
    schemaVersion: 1,
    mode: 'first-page-tenant-isolation',
    requestCount: results.length,
    intervalMs: options.intervalMs,
    timeoutMs: REQUEST_TIMEOUT_MS,
    results,
  }
}
