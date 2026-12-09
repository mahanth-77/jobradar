import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import { BlockList, isIP } from 'node:net'

const denied = new BlockList()
for (const [address, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) denied.addSubnet(address, bits)

export function publicAddress(address: string): boolean {
  return isIP(address) === 4 && !denied.check(address)
}

export function safeUrl(input: string, base?: URL): URL {
  const url = new URL(input, base)
  const host = url.hostname
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(host) ||
      /\.(?:localhost|local|internal|test|invalid|example|onion|arpa)$/.test(host)) {
    throw new Error('unsafe_url')
  }
  url.hash = ''
  return url
}

export const MAX_BYTES = 512 * 1024
export const TIMEOUT_MS = 10_000
export const MAX_REDIRECTS = 3

export interface Page {
  status: number
  contentType: string
  location?: string
  retryAfter?: boolean
  body: string
  truncated?: boolean
}

export type Transport = (url: URL, signal: AbortSignal) => Promise<Page>

export function transportFailure(error: unknown): { reason: string; code?: string } {
  const { code, message } = error instanceof Error ? error as NodeJS.ErrnoException : {}
  if (['unsafe_url', 'unsafe_dns', 'host_rate_limited', 'timeout', 'cancelled'].includes(message ?? '')) {
    return { reason: message! }
  }
  switch (code) {
    case 'EAI_AGAIN': case 'ENOTFOUND': case 'ENODATA': return { reason: 'dns_failure', code }
    case 'ECONNRESET': case 'EPIPE': return { reason: 'connection_reset', code }
    case 'ECONNREFUSED': case 'ENETUNREACH': case 'EHOSTUNREACH': return { reason: 'connection_failure', code }
    case 'ETIMEDOUT': return { reason: 'timeout', code }
    case 'CERT_HAS_EXPIRED': case 'DEPTH_ZERO_SELF_SIGNED_CERT': case 'SELF_SIGNED_CERT_IN_CHAIN':
    case 'UNABLE_TO_VERIFY_LEAF_SIGNATURE': case 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY':
    case 'ERR_TLS_CERT_ALTNAME_INVALID': case 'ERR_SSL_WRONG_VERSION_NUMBER': return { reason: 'tls_failure', code }
    default: return { reason: 'network_error' }
  }
}

export const getPage: Transport = async (url, signal) => {
  url = safeUrl(url.href)
  signal.throwIfAborted()
  // The caller bounds DNS waiting too. Late DNS results cannot start a request.
  const answers = await lookup(url.hostname, { all: true, family: 4 })
  signal.throwIfAborted()
  if (!answers.length || answers.some(answer => answer.family !== 4 || !publicAddress(answer.address))) {
    throw new Error('unsafe_dns')
  }
  const [{ address }] = answers
  return new Promise((resolve, reject) => {
    const req = request(url, {
      agent: false, family: 4, signal, rejectUnauthorized: true, maxHeaderSize: 16 * 1024,
      lookup: (_host, _options, callback) => callback(null, address, 4),
      headers: { 'User-Agent': 'JobRadar-CareerRecon/1.0', Accept: 'text/html, application/json', 'Accept-Encoding': 'identity' },
    }, res => {
      const status = res.statusCode ?? 0
      const contentType = String(res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
      const page = { status, contentType, location: res.headers.location, retryAfter: !!res.headers['retry-after'], body: '' }
      res.on('error', reject)
      if (status < 200 || status >= 300 || !/^(?:text\/html|application\/(?:xhtml\+xml|json))$/.test(contentType)
          || (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity')) {
        resolve(page)
        res.destroy()
        return
      }
      const chunks: Buffer[] = []
      let size = 0
      res.on('data', (chunk: Buffer) => {
        const part = chunk.subarray(0, MAX_BYTES - size)
        chunks.push(part)
        size += part.length
        if (part.length < chunk.length) {
          resolve({ ...page, body: Buffer.concat(chunks).toString('utf8'), truncated: true })
          res.destroy()
        }
      })
      res.on('end', () => resolve({ ...page, body: Buffer.concat(chunks).toString('utf8') }))
    })
    req.on('error', reject)
    req.end()
  })
}

export function boundedRequest(transport: Transport, url: URL, timeout = TIMEOUT_MS, signal?: AbortSignal): Promise<Page> {
  if (signal?.aborted) return Promise.reject(new Error('cancelled'))
  const controller = new AbortController()
  return new Promise<Page>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(new Error('cancelled'))
      controller.abort()
    }
    const timer = setTimeout(() => {
      reject(new Error('timeout'))
      controller.abort()
    }, timeout)
    signal?.addEventListener('abort', abort, { once: true })
    Promise.resolve().then(() => transport(url, controller.signal)).then(resolve, reject)
      .finally(() => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', abort)
      })
  })
}

export const redirects = new Set([301, 302, 303, 307, 308])

// A rate-limited hostname is deferred for the whole batch. In particular we
// never retry earlier than Retry-After or park a worker waiting for it.
export function createPageReader(transport: Transport = getPage, hostGap = 500, signal?: AbortSignal) {
  const deferred = new Set<string>()
  const turns = new Map<string, Promise<void>>()
  return async (url: URL) => {
    const previous = turns.get(url.hostname)
    const pending = (async () => {
      await previous
      if (signal?.aborted) throw new Error('cancelled')
      if (deferred.has(url.hostname)) throw new Error('host_rate_limited')
      const page = await boundedRequest(transport, url, TIMEOUT_MS, signal)
      if (page.status === 429 || (page.status === 503 && page.retryAfter)) deferred.add(url.hostname)
      return page
    })()
    turns.set(url.hostname, pending.catch(() => undefined).then(() =>
      new Promise<void>(resolve => setTimeout(resolve, hostGap)),
    ))
    return pending
  }
}
