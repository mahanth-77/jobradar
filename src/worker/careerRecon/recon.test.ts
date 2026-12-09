// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import inventory from '../../data/canonicalCompanyInventory.json'
import { auditTargets } from './batch'
import { inspectPage } from './evidence'
import { boundedRequest, publicAddress, safeUrl, type Page, type Transport } from './transport'

const page = (body = '', status = 200): Page => ({ body, status, contentType: 'text/html' })
const target = (url: string, id = 'fixture') => ({ url, id, name: id, registrySources: [] })

describe('career reconnaissance', () => {
  it.each(['http://example.com', 'https://user:pass@example.com', 'https://example.com:123',
    'https://localhost', 'https://a.localhost', 'https://2130706433', 'https://[::1]'])('rejects %s', url => {
    expect(() => safeUrl(url)).toThrow()
  })

  it.each(['0.0.0.0', '10.2.3.4', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.16.0.1',
    '192.0.2.1', '192.168.0.1', '198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1',
    '240.0.0.1', '::ffff:127.0.0.1', '2606:4700::1111'])('fails closed for %s', ip => {
    expect(publicAddress(ip)).toBe(false)
    expect(publicAddress('8.8.8.8')).toBe(true)
  })

  it('revalidates redirect destinations and stops after three hops', async () => {
    const redirect = (location: string) => ({ ...page('', 302), location })
    const transport = vi.fn<Transport>().mockResolvedValue(redirect('https://127.0.0.1/admin'))
    const input = [target('https://careers.example.com/')]
    expect((await auditTargets(input, transport, 0)).results[0].reason).toBe('unsafe_url')
    expect(transport).toHaveBeenCalledTimes(1)
    transport.mockReset().mockImplementation(async url => redirect(url.pathname + 'next/'))
    expect((await auditTargets(input, transport, 0)).results[0].reason).toBe('redirect_limit_or_missing_location')
    expect(transport).toHaveBeenCalledTimes(4)
  })

  it('aborts a timed-out transport', async () => {
    let signal: AbortSignal | undefined
    const pending = boundedRequest((_url, next) => {
      signal = next
      return new Promise(() => {})
    }, new URL('https://careers.example.com'), 5)
    await expect(pending).rejects.toThrow('timeout')
    expect(signal?.aborted).toBe(true)
  })

  it('supports the full inventory, deduplicates URLs, bounds activity, and preserves input order', async () => {
    const targets = inventory.map((row, i) => target(`https://career-${i % 12}.example.com/jobs`, row.id))
    let active = 0
    let peak = 0
    const transport = vi.fn<Transport>(async () => {
      peak = Math.max(peak, ++active)
      await new Promise(resolve => setTimeout(resolve, 1))
      active--
      return page()
    })
    const result = await auditTargets(targets, transport, 0)
    expect(result.results.map(row => row.id)).toEqual(targets.map(row => row.id))
    expect(transport).toHaveBeenCalledTimes(12)
    expect(peak).toBe(6)
  })

  it('serializes same-host requests with spacing', async () => {
    vi.useFakeTimers()
    try {
      const transport = vi.fn<Transport>().mockResolvedValue(page())
      const pending = auditTargets([target('https://jobs.example.com/a', 'a'), target('https://jobs.example.com/b', 'b')], transport)
      await vi.advanceTimersByTimeAsync(499)
      expect(transport).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      await pending
      expect(transport).toHaveBeenCalledTimes(2)
      await vi.runAllTimersAsync()
    } finally { vi.useRealTimers() }
  })

  it('extracts bounded ATS, script, iframe, sitemap, and feed evidence without following links', async () => {
    const transport = vi.fn<Transport>().mockResolvedValue(page(`
      <title>Careers</title><link rel="canonical" href="/jobs?token=hidden-secret">
      <iframe src="https://boards.greenhouse.io/example?token=hidden-secret"></iframe>
      <script src="https://cdn.example.com/client.js"></script>
      <link rel="alternate" type="application/json" href="/jobs.json">
      <link rel="sitemap" href="/sitemap.xml"><p>private-body</p>`))
    const report = await auditTargets([target('https://jobs.example.com')], transport, 0)
    expect(report.results[0]).toMatchObject({
      title: 'Careers', canonicalUrl: 'https://jobs.example.com/jobs',
      classification: 'EXISTING_ATS_SUPPORTED', manualVerificationRequired: true,
      feedEvidence: true, references: expect.arrayContaining([
        expect.objectContaining({ kind: 'iframe', provider: 'greenhouse' }),
        expect.objectContaining({ kind: 'script' }),
        expect.objectContaining({ kind: 'sitemap' }),
      ]),
    })
    expect(JSON.stringify(report)).not.toMatch(/hidden-secret|private-body/)
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('distinguishes detail structured data, JSON feeds, app shells, and truncation', () => {
    const url = new URL('https://jobs.example.com')
    expect(inspectPage(page('<script type="application/ld+json">{"@type":"JobPosting"}</script>'), url))
      .toMatchObject({ classification: 'DETAIL_PAGE_STRUCTURED_DATA_ONLY', feedEvidence: false })
    expect(inspectPage({ ...page('{"jobs":[{"title":"fixture"}]}'), contentType: 'application/json' }, url).classification)
      .toBe('PUBLIC_JSON_FEED_CANDIDATE')
    expect(inspectPage(page('<div id="root"></div><script src="/app.js"></script>'), url).classification)
      .toBe('JS_RENDERED_CANDIDATE')
    expect(inspectPage({ ...page(), truncated: true }, url).classification).toBe('NEEDS_MANUAL_REVIEW')
  })

  it('reports restrictions and failures and the workflow has no production write path', async () => {
    const transport = vi.fn<Transport>().mockResolvedValueOnce(page('', 429)).mockResolvedValueOnce(page('', 404))
    const result = await auditTargets([target('https://a.example.com', 'a'), target('https://b.example.com', 'b')], transport, 0)
    expect(result.results.map(row => row.classification)).toEqual(['BLOCKED_OR_RESTRICTED', 'ENDPOINT_UNAVAILABLE'])
    const workflow = readFileSync('.github/workflows/career-recon.yml', 'utf8')
    expect(workflow).toMatch(/workflow_dispatch:[\s\S]*contents: read[\s\S]*upload-artifact/)
    expect(workflow).not.toMatch(/deploy|latest-jobs|git push|npm run scan/)
  })
})

it('ranks non-ATS evidence and keeps verified responses distinct from suggested adapters', async () => {
  const structured = JSON.stringify([
    { '@type': 'JobPosting', title: 'Fixture A', url: '/jobs/a' },
    { '@type': 'https://schema.org/JobPosting', title: 'Fixture B', url: '/jobs/b' },
  ])
  const transport = vi.fn<Transport>()
    .mockResolvedValueOnce({ ...page('{"jobs":[{"title":"Fixture","id":123}]}'), contentType: 'application/json' })
    .mockResolvedValueOnce(page(`<script type="application/ld+json">${structured}</script>`))
    .mockResolvedValueOnce(page('<a href="/jobs/a">A</a><a href="/jobs/b">B</a>'))
    .mockResolvedValueOnce(page('<div id="root"></div><script src="/app.js"></script>'))
    .mockResolvedValueOnce(page('<a href="/jobs.json">Job API</a>'))
  const result = await auditTargets(['json', 'schema', 'static', 'js', 'hint'].map(id =>
    target(`https://${id}.example.com/jobs`, id)), transport, 0)
  expect(result.results.map(row => [row.classification, row.publicListingsVerified])).toEqual([
    ['PUBLIC_JSON_FEED_CANDIDATE', true], ['PUBLIC_STRUCTURED_DATA_CANDIDATE', false],
    ['STATIC_HTML_CANDIDATE', false], ['JS_RENDERED_CANDIDATE', false], ['PUBLIC_JSON_FEED_CANDIDATE', false],
  ])
  expect(result.backlog[0]).toMatchObject({ adapter: 'public-json-listings', companyIds: ['json', 'hint'], strongSignals: 1 })
  expect(result.individualOpportunities.map(row => row.companyId)).toEqual(['json', 'hint', 'js', 'schema', 'static'])
  expect(result.results[0].manualVerificationReason).toBe('verify_pagination_and_coverage')
  expect(JSON.stringify(result)).not.toContain('Fixture')
})

it('does not promote duplicate, navigational or malformed evidence', () => {
  const url = new URL('https://jobs.example.com/jobs')
  const evidence = inspectPage(page(`
    <a href="/jobs/a?first">A</a><a href="/jobs/a/?second">A</a>
    <a href="/jobs/search">Search</a><a href="https://example.com/jobs/other">External</a>
    <link rel="alternate" type="application/json" href="/metadata.json">
    <script type="application/ld+json">{"@type":"JobPosting"</script>
    <a href="https://account.oraclecloud.com/login">Account</a>`), url)
  expect(evidence).toMatchObject({ classification: 'UNKNOWN', detailLinks: 1, feedEvidence: false, providers: [] })
  const json = { ...page('{"jobs":[{"title":"Fixture","id":1}]}'), contentType: 'application/json' }
  expect(inspectPage({ ...json, truncated: true }, url).publicListingsVerified).toBe(false)
  expect(inspectPage({ ...json, status: 206 }, url).publicListingsVerified).toBe(false)
  expect(inspectPage({ ...json, body: '{"jobs":[{"title":"Fixture"}]}' }, url).publicListingsVerified).toBe(false)
})

it('records sanitized redirect history without assigning a stale HTTP status to a failed hop', async () => {
  const transport = vi.fn<Transport>()
    .mockResolvedValueOnce({ ...page('', 302), location: '/token/path-secret?session=query-secret' })
    .mockRejectedValueOnce(new Error('unsafe_dns'))
  const report = await auditTargets([target('https://jobs.example.com/jobs')], transport, 0)
  expect(report.results[0]).toMatchObject({
    finalUrl: 'https://jobs.example.com/token/_', reason: 'unsafe_dns',
    redirectChain: [{ from: 'https://jobs.example.com/jobs', status: 302, to: 'https://jobs.example.com/token/_' }],
  })
  expect(report.results[0].status).toBeUndefined()
  expect(JSON.stringify(report)).not.toMatch(/path-secret|query-secret/)
})

it('stops redirect loops and avoids further requests to a rate-limited hostname', async () => {
  const transport = vi.fn<Transport>().mockResolvedValueOnce({ ...page('', 302), location: '/loop' })
    .mockResolvedValueOnce(page('', 429)).mockResolvedValueOnce(page())
  const loop = await auditTargets([target('https://jobs.example.com/loop')], transport, 0)
  expect(loop.results[0].reason).toBe('redirect_loop')
  const report = await auditTargets([
    target('https://jobs.example.com/a', 'a'), target('https://jobs.example.com/b', 'b'),
    target('https://health.example.com/', 'healthy'),
  ], transport, 0)
  expect(report.results.map(row => row.reason)).toEqual(['http_429', 'host_rate_limited', undefined])
  expect(transport).toHaveBeenCalledTimes(3)
})
