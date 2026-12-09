import { inspectPage, reportUrl } from './evidence'
import { boundedRequest, getPage, MAX_REDIRECTS, safeUrl, type Transport } from './transport'

export interface Target {
  id: string
  name: string
  url: string
  registrySources: string[]
}

const redirects = new Set([301, 302, 303, 307, 308])
const classifications = [
  'EXISTING_ATS_SUPPORTED', 'NEW_ATS_CANDIDATE', 'PUBLIC_JSON_FEED_CANDIDATE',
  'STATIC_HTML_CANDIDATE', 'JS_RENDERED_CANDIDATE', 'DETAIL_PAGE_STRUCTURED_DATA_ONLY',
  'BLOCKED_OR_RESTRICTED', 'ENDPOINT_UNAVAILABLE', 'NEEDS_MANUAL_REVIEW', 'UNKNOWN',
]

export async function auditTargets(targets: Target[], transport: Transport = getPage, hostGap = 500) {
  if (new Set(targets.map(target => target.id)).size !== targets.length) throw new Error('Duplicate company ID')
  const auditedAt = new Date().toISOString()
  const hostTurns = new Map<string, Promise<void>>()
  async function request(url: URL) {
    const previous = hostTurns.get(url.hostname)
    const pending = (async () => {
      await previous
      return boundedRequest(transport, url)
    })()
    hostTurns.set(url.hostname, pending.catch(() => undefined).then(() =>
      new Promise<void>(resolve => setTimeout(resolve, hostGap)),
    ))
    return pending
  }

  async function inspect(input: string) {
    let originalUrl: string | undefined
    let finalUrl: string | undefined
    let status: number | undefined
    let contentType: string | undefined
    try {
      let url = safeUrl(input)
      originalUrl = reportUrl(url)
      for (let hops = 0; ; hops++) {
        finalUrl = reportUrl(url)
        const page = await request(url)
        status = page.status
        contentType = /^[a-z0-9.+-]{1,30}\/[a-z0-9.+-]{1,50}$/.test(page.contentType) ? page.contentType : undefined
        if (redirects.has(status)) {
          if (!page.location || hops >= MAX_REDIRECTS) throw new Error('redirect_limit_or_missing_location')
          url = safeUrl(page.location, url)
          continue
        }
        const restricted = [401, 403, 407, 429, 451].includes(status)
        if (status < 200 || status >= 300) {
          return { originalUrl, finalUrl, status, contentType,
            classification: restricted ? 'BLOCKED_OR_RESTRICTED' : 'ENDPOINT_UNAVAILABLE',
            reason: `http_${status}` }
        }
        const evidence = inspectPage(page, url)
        return { originalUrl, finalUrl, status, contentType, ...evidence,
          reason: evidence.classification === 'BLOCKED_OR_RESTRICTED' ? 'page_restriction_marker' : undefined }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const reason = ['unsafe_url', 'unsafe_dns', 'timeout', 'redirect_limit_or_missing_location'].includes(message)
        ? message : error instanceof TypeError ? 'invalid_url_or_response' : 'network_error'
      return { originalUrl, finalUrl, status, contentType, reason,
        classification: /^(unsafe|invalid|redirect)/.test(reason) ? 'NEEDS_MANUAL_REVIEW' : 'ENDPOINT_UNAVAILABLE' }
    }
  }

  const cache = new Map<string, ReturnType<typeof inspect>>()
  const results = new Array<Awaited<ReturnType<typeof inspect>> & Omit<Target, 'url'> & { manualVerificationRequired: boolean }>(targets.length)
  let index = 0
  await Promise.all(Array.from({ length: Math.min(6, targets.length) }, async () => {
    while (index < targets.length) {
      const current = index++
      const { url, ...target } = targets[current]
      let key = url
      try { key = safeUrl(url).href } catch { /* Validation failure still gets a result. */ }
      let observation = cache.get(key)
      if (!observation) {
        observation = inspect(url)
        cache.set(key, observation)
      }
      const result = await observation
      results[current] = { ...target, ...result, manualVerificationRequired: true }
    }
  }))
  const counts = Object.fromEntries(classifications.map(key => [key, 0]))
  const opportunities = new Map<string, { companies: number; direct: number; supported: boolean }>()
  for (const row of results) {
    counts[row.classification]++
    if (row.registrySources.length || row.classification === 'BLOCKED_OR_RESTRICTED') continue
    for (const match of ('providers' in row ? row.providers : []) ?? []) {
      const entry = opportunities.get(match.name) ?? { companies: 0, direct: 0, supported: match.supported }
      entry.companies++
      if (match.signal === 'page_host') entry.direct++
      opportunities.set(match.name, entry)
    }
  }
  const backlog = [...opportunities].map(([provider, evidence]) => ({ provider, ...evidence }))
    .sort((a, b) => b.direct - a.direct || b.companies - a.companies ||
      Number(b.supported) - Number(a.supported) || a.provider.localeCompare(b.provider))
  const providerCounts: Record<string, number> = {}
  for (const row of results) for (const match of ('providers' in row ? row.providers : []) ?? []) {
    providerCounts[match.name] = (providerCounts[match.name] ?? 0) + 1
  }
  return { schemaVersion: 1, auditedAt, total: results.length,
    successfulResponses: results.filter(row => row.status && row.status >= 200 && row.status < 300).length,
    counts, providerCounts, backlog, results }
}
