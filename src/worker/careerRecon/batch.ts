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
  'STATIC_HTML_CANDIDATE', 'PUBLIC_STRUCTURED_DATA_CANDIDATE', 'JS_RENDERED_CANDIDATE', 'DETAIL_PAGE_STRUCTURED_DATA_ONLY',
  'BLOCKED_OR_RESTRICTED', 'ENDPOINT_UNAVAILABLE', 'NEEDS_MANUAL_REVIEW', 'UNKNOWN',
]

const adapterBySignal: Record<string, string> = {
  PUBLIC_JSON_FEED_CANDIDATE: 'public-json-listings',
  PUBLIC_STRUCTURED_DATA_CANDIDATE: 'schema-org-job-listings',
  STATIC_HTML_CANDIDATE: 'static-job-index',
  JS_RENDERED_CANDIDATE: 'javascript-portal-review',
}
const manualReasons: Record<string, string> = {
  BLOCKED_OR_RESTRICTED: 'check_access_policy',
  ENDPOINT_UNAVAILABLE: 'check_endpoint_availability',
  DETAIL_PAGE_STRUCTURED_DATA_ONLY: 'locate_listing_index',
  JS_RENDERED_CANDIDATE: 'locate_public_listing_endpoint',
  UNKNOWN: 'no_reliable_listing_signal',
  NEEDS_MANUAL_REVIEW: 'insufficient_or_unsafe_response',
}

export async function auditTargets(targets: Target[], transport: Transport = getPage, hostGap = 500) {
  if (new Set(targets.map(target => target.id)).size !== targets.length) throw new Error('Duplicate company ID')
  const auditedAt = new Date().toISOString()
  const rateLimitedHosts = new Set<string>()
  const hostTurns = new Map<string, Promise<void>>()
  async function request(url: URL) {
    const previous = hostTurns.get(url.hostname)
    const pending = (async () => {
      await previous
      if (rateLimitedHosts.has(url.hostname)) throw new Error('host_rate_limited')
      const page = await boundedRequest(transport, url)
      if (page.status === 429 || (page.status === 503 && page.retryAfter)) rateLimitedHosts.add(url.hostname)
      return page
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
    const redirectChain: Array<{ from: string; status: number; to?: string }> = []
    const visited = new Set<string>()
    try {
      let url = safeUrl(input)
      originalUrl = reportUrl(url)
      for (let hops = 0; ; hops++) {
        finalUrl = reportUrl(url)
        status = undefined
        contentType = undefined
        visited.add(url.href)
        const page = await request(url)
        status = page.status
        contentType = /^[a-z0-9.+-]{1,30}\/[a-z0-9.+-]{1,50}$/.test(page.contentType) ? page.contentType : undefined
        if (redirects.has(status)) {
          const hop: (typeof redirectChain)[number] = { from: finalUrl, status }
          redirectChain.push(hop)
          if (!page.location) throw new Error('redirect_limit_or_missing_location')
          const destination = safeUrl(page.location, url)
          hop.to = reportUrl(destination)
          if (hops >= MAX_REDIRECTS) throw new Error('redirect_limit_or_missing_location')
          if (visited.has(destination.href)) throw new Error('redirect_loop')
          url = destination
          continue
        }
        const restricted = [401, 403, 407, 429, 451].includes(status)
        if (status < 200 || status >= 300) {
          return { originalUrl, finalUrl, status, contentType, redirectChain,
            classification: restricted ? 'BLOCKED_OR_RESTRICTED' : 'ENDPOINT_UNAVAILABLE',
            reason: `http_${status}` }
        }
        const evidence = inspectPage(page, url)
        return { originalUrl, finalUrl, status, contentType, redirectChain, ...evidence,
          reason: evidence.classification === 'BLOCKED_OR_RESTRICTED' ? 'page_restriction_marker' : undefined }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const reason = ['unsafe_url', 'unsafe_dns', 'timeout', 'redirect_limit_or_missing_location', 'redirect_loop', 'host_rate_limited'].includes(message)
        ? message : error instanceof TypeError ? 'invalid_url_or_response' : 'network_error'
      return { originalUrl, finalUrl, status, contentType, redirectChain, reason,
        classification: reason === 'host_rate_limited' ? 'BLOCKED_OR_RESTRICTED' : /^(unsafe|invalid|redirect)/.test(reason) ? 'NEEDS_MANUAL_REVIEW' : 'ENDPOINT_UNAVAILABLE' }
    }
  }

  const cache = new Map<string, ReturnType<typeof inspect>>()
  function enrich(target: Omit<Target, 'url'>, result: Awaited<ReturnType<typeof inspect>>) {
    const blocked = ['BLOCKED_OR_RESTRICTED', 'ENDPOINT_UNAVAILABLE'].includes(result.classification)
    const providers = ('providers' in result ? result.providers : []) ?? []
    const signals = ('signals' in result ? result.signals : []) ?? []
    const publicListingsVerified = ('publicListingsVerified' in result && result.publicListingsVerified) === true
    const adapters = blocked ? [] : [
      ...providers.map(provider => ({ key: provider.name, evidence: provider.signal })),
      ...signals.filter(signal => adapterBySignal[signal]).map(signal => ({
        key: adapterBySignal[signal], evidence: publicListingsVerified && signal === 'PUBLIC_JSON_FEED_CANDIDATE'
          ? 'observed_listing_response' : signal,
      })),
    ]
    return {
      ...target, ...result, adapters, publicListingsVerified,
      confidence: publicListingsVerified || !!result.status && blocked ? 'high'
        : adapters.length || result.classification === 'DETAIL_PAGE_STRUCTURED_DATA_ONLY' ? 'candidate' : 'low',
      manualVerificationRequired: true,
      manualVerificationReason: publicListingsVerified ? 'verify_pagination_and_coverage'
        : manualReasons[result.classification] ?? 'verify_public_listing_access_and_coverage',
    }
  }
  const results = new Array<ReturnType<typeof enrich>>(targets.length)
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
      results[current] = enrich(target, result)
    }
  }))
  const counts = Object.fromEntries(classifications.map(key => [key, 0]))
  const opportunities = new Map<string, { companyIds: string[]; strongSignals: number }>()
  for (const row of results) {
    counts[row.classification]++
    if (row.registrySources.length) continue
    for (const adapter of row.adapters) {
      const entry = opportunities.get(adapter.key) ?? { companyIds: [], strongSignals: 0 }
      entry.companyIds.push(row.id)
      if (['observed_listing_response', 'page_host', 'PUBLIC_STRUCTURED_DATA_CANDIDATE'].includes(adapter.evidence)) entry.strongSignals++
      opportunities.set(adapter.key, entry)
    }
  }
  const backlog = [...opportunities].map(([adapter, evidence]) => ({
    adapter, ...evidence, companies: evidence.companyIds.length,
    nextStep: adapter === 'javascript-portal-review' ? 'locate_public_listing_endpoint' : 'verify_endpoint_and_shared_listing_contract',
  })).sort((a, b) => b.companies - a.companies || b.strongSignals - a.strongSignals || a.adapter.localeCompare(b.adapter))
  const individualOpportunities = results.filter(row => !row.registrySources.length && row.adapters.length)
    .map(row => ({ companyId: row.id, classification: row.classification, adapters: row.adapters.map(adapter => adapter.key),
      publicListingsVerified: row.publicListingsVerified, nextStep: row.manualVerificationReason }))
    .sort((a, b) => Number(b.publicListingsVerified) - Number(a.publicListingsVerified) ||
      a.companyId.localeCompare(b.companyId))
  const providerCounts: Record<string, number> = {}
  for (const row of results) for (const match of ('providers' in row ? row.providers : []) ?? []) {
    providerCounts[match.name] = (providerCounts[match.name] ?? 0) + 1
  }
  return { schemaVersion: 2, auditedAt, total: results.length,
    successfulResponses: results.filter(row => row.status && row.status >= 200 && row.status < 300).length,
    counts, providerCounts, backlog, individualOpportunities, results }
}
