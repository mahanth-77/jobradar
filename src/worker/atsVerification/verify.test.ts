// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { canonicalTargets } from '../careerRecon/targets'
import type { Page, Transport } from '../careerRecon/transport'
import { verifyTargets } from './verify'

const org = { id: 'fixture', name: 'Fixture', url: 'https://example.com/careers', registrySources: [] }
const one = '11111111-1111-1111-1111-111111111111'
const two = '22222222-2222-2222-2222-222222222222'
const html = (body: string): Page => ({ status: 200, contentType: 'text/html', body })
const json = (body: unknown): Page => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
const hosted = (url: string) => html(`<a href="${url}">Jobs</a>`)
const leverBoard = 'https://jobs.lever.co/fixture'
const lever = (id = one) => ({ id, text: 'Fixture Engineer', applyUrl: `${leverBoard}/${id}/apply?token=private-marker` })
const smartBoard = 'https://jobs.smartrecruiters.com/Fixture'
const smart = (id: string) => ({ id, name: 'Fixture Engineer', applyUrl: `${smartBoard}/${id}-fixture` })
const smartPage = (offset: number, totalFound: number, content: unknown[]) => json({ offset, totalFound, content })

async function run(...steps: Page[]) {
  const transport = vi.fn<Transport>()
  for (const step of steps) transport.mockResolvedValueOnce(step)
  const verified = vi.fn()
  const report = await verifyTargets([org], { transport, hostGap: 0, onVerifiedListings: verified })
  return { result: report.results[0], report, transport, verified }
}

it('verifies Greenhouse totals and drops private payload and URL fields', async () => {
  const { result, report, transport, verified } = await run(hosted('https://job-boards.greenhouse.io/fixture?secret=private-marker'),
    json({ jobs: [{ id: 123, title: 'Fixture Engineer', absolute_url: 'https://boards.greenhouse.io/fixture/jobs/123',
      description: 'person@example.com' }], meta: { total: 1 } }))
  expect(result).toMatchObject({ adapter: 'greenhouse', endpointAccessible: true, listingsVerified: true,
    paginationVerified: false, completeness: 'complete', state: 'LISTINGS_VERIFIED',
    productionAdapterImplemented: true, productionSourceEnabled: false, uniqueListings: 1 })
  expect(transport.mock.calls[1][0].href).toBe('https://boards-api.greenhouse.io/v1/boards/fixture/jobs')
  expect(verified.mock.calls[0][3]).toMatchObject([{ id: '123', applicationUrl: 'https://boards.greenhouse.io/fixture/jobs/123' }])
  expect(JSON.stringify(report)).not.toMatch(/private-marker|person@example|Fixture Engineer|\/123|boards\/fixture/)
  expect(report.reviewCandidates).toEqual([{ id: 'fixture', adapter: 'greenhouse', state: 'LISTINGS_VERIFIED', uniqueListings: 1 }])
})

it('reports an apparent Greenhouse listing with an inconsistent total as incomplete', async () => {
  const { result, report, verified } = await run(hosted('https://boards.greenhouse.io/fixture'), json({
    jobs: [{ id: 123, title: 'Fixture title', absolute_url: 'https://boards.greenhouse.io/fixture/jobs/123' }],
    meta: { total: 10 },
  }))
  expect(result).toMatchObject({ state: 'INCOMPLETE', listingsVerified: true, paginationVerified: false, completeness: 'partial' })
  expect(report.reviewCandidates).toEqual([])
  expect(verified).not.toHaveBeenCalled()
})

it('derives Ashby identity from its hosted job URL and excludes unlisted jobs', async () => {
  const url = 'https://jobs.ashbyhq.com/fixture/' + one
  const { result, transport, verified } = await run(hosted(url), json({ jobs: [
    { title: 'Fixture', jobUrl: url, applyUrl: url + '/application', isListed: true },
    { isListed: false, title: 'Private marker' },
  ] }))
  expect(result).toMatchObject({ adapter: 'ashby', state: 'LISTINGS_VERIFIED', uniqueListings: 1 })
  expect(transport.mock.calls[1][0].href).toBe('https://api.ashbyhq.com/posting-api/job-board/fixture')
  expect(verified.mock.calls[0][3]).toMatchObject([{ id: one, applicationUrl: url + '/application' }])
})

it('requires an observed empty continuation for Lever and preserves regional domains', async () => {
  const { result, transport, report } = await run(hosted('https://jobs.eu.lever.co/fixture'),
    json([{ ...lever(), applyUrl: `https://jobs.eu.lever.co/fixture/${one}/apply` }]), json([]))
  expect(result).toMatchObject({ state: 'PAGINATION_VERIFIED', uniqueListings: 1, pagesParsed: 2 })
  expect(transport.mock.calls.slice(1).map(([url]) => [url.hostname, url.searchParams.get('skip')]))
    .toEqual([['api.eu.lever.co', '0'], ['api.eu.lever.co', '1']])
  expect(JSON.stringify(report)).not.toMatch(/skip=|limit=|\?/)
})

it('uses only public SmartRecruiters pagination and verifies stable totals', async () => {
  const { result, transport, verified } = await run(hosted(smartBoard + '/123-fixture'), smartPage(0, 2, [smart('123')]),
    smartPage(1, 2, [smart('456')]))
  expect(result).toMatchObject({ adapter: 'smartrecruiters', state: 'PAGINATION_VERIFIED', uniqueListings: 2 })
  expect(transport.mock.calls[2][0].pathname).toBe('/v1/companies/Fixture/postings')
  expect(transport.mock.calls[2][0].searchParams.get('destination')).toBe('PUBLIC')
  expect(verified.mock.calls[0][3].map((job: { id: string }) => job.id)).toEqual(['123', '456'])
})

it('validates SmartRecruiters application URLs from bounded first-party details', async () => {
  const { result, transport } = await run(hosted(smartBoard), smartPage(0, 1, [{ id: '123', name: 'Fixture' }]),
    json({ id: '123', active: true, applyUrl: smartBoard + '/123-fixture' }))
  expect(result).toMatchObject({ state: 'LISTINGS_VERIFIED', completeness: 'complete', paginationVerified: false })
  expect(transport.mock.calls[2][0].pathname).toBe('/v1/companies/Fixture/postings/123')
  expect(result.requests[2].phase).toBe('detail')
})

it('caps SmartRecruiters detail requests and withholds complete review eligibility', async () => {
  const ids = ['1', '2', '3', '4', '5', '6']
  const { result, report, transport } = await run(hosted(smartBoard),
    smartPage(0, 6, ids.map(id => ({ id, name: 'Fixture' }))),
    ...ids.slice(0, 5).map(id => json({ id, applyUrl: smartBoard + '/' + id })))
  expect(result).toMatchObject({ state: 'INCOMPLETE', reason: 'application_detail_limit', uniqueListings: 5 })
  expect(transport).toHaveBeenCalledTimes(7)
  expect(report.reviewCandidates).toHaveLength(0)
})

it.each([
  [json([]), 'empty_board'],
  [json({ status: 'error' }), 'invalid_listing_contract'],
  [{ ...json({}), body: '{bad' }, 'invalid_json'],
  [html('<title>Careers</title>'), 'unexpected_content_type'],
])('withholds listing verification on non-listing response %#', async (response, reason) => {
  const { result } = await run(hosted(leverBoard), response)
  expect(result).toMatchObject({ state: 'ENDPOINT_ACCESSIBLE', reason, listingsVerified: false, paginationVerified: false })
})

it.each([
  { ...lever(), id: undefined }, { ...lever(), text: ' ... ' },
  { ...lever(), applyUrl: 'https://10.0.0.1/private' },
  { ...lever(), applyUrl: `https://jobs.lever.co/another/${one}/apply` },
  { ...lever(), applyUrl: `https://user:pass@jobs.lever.co/fixture/${one}/apply` },
])('rejects invalid job identifiers, titles, and application URLs %#', async listing => {
  const { result } = await run(hosted(leverBoard), json([listing]))
  expect(result).toMatchObject({ state: 'INCOMPLETE', listingsVerified: false, uniqueListings: 0 })
})

it.each([
  [[lever(), lever()], undefined, 'duplicate_listing_id'],
  [[lever()], [lever()], 'pagination_no_progress'],
  [[lever()], [lever(), lever(two)], 'duplicate_listing_id'],
])('deduplicates and withholds completeness on repeated IDs %#', async (first, second, reason) => {
  const { result } = await run(hosted(leverBoard), json(first), ...(second ? [json(second)] : []))
  expect(result).toMatchObject({ state: 'INCOMPLETE', reason, listingsVerified: true, paginationVerified: false })
})

it('rejects repeated offset or changed total', async () => {
  const offset = await run(hosted(smartBoard), smartPage(0, 2, [smart('1')]), smartPage(0, 2, [smart('2')]))
  expect(offset.result).toMatchObject({ state: 'INCOMPLETE', reason: 'invalid_listing_contract' })
  const total = await run(hosted(smartBoard), smartPage(0, 2, [smart('1')]), smartPage(1, 3, [smart('2')]))
  expect(total.result).toMatchObject({ state: 'INCOMPLETE', reason: 'listing_total_changed' })
})

it('stops at five listing pages instead of declaring a first page complete', async () => {
  const pages = Array.from({ length: 5 }, (_, i) => json([lever(`11111111-1111-1111-1111-11111111111${i}`)]))
  const { result, transport } = await run(hosted(leverBoard), ...pages)
  expect(result).toMatchObject({ state: 'INCOMPLETE', reason: 'page_limit', uniqueListings: 5 })
  expect(transport).toHaveBeenCalledTimes(6)
})

it.each([[403, 'BLOCKED'], [404, 'UNAVAILABLE'], [429, 'BLOCKED'], [502, 'UNAVAILABLE']])(
  'classifies HTTP %d as %s', async (status, state) => {
    const { result } = await run(hosted(leverBoard), { ...json(null), status })
    expect(result).toMatchObject({ state, listingsVerified: false, endpointAccessible: false })
  },
)

it('defers a shared API hostname for the whole batch after Retry-After', async () => {
  const transport = vi.fn<Transport>(async url => url.hostname === 'api.lever.co'
    ? { ...json(null), status: 503, retryAfter: true }
    : hosted('https://jobs.lever.co/' + url.hostname.split('.')[0]))
  const report = await verifyTargets([
    { ...org, url: 'https://first.example.com' },
    { ...org, id: 'second', url: 'https://second.example.com' },
  ], { transport, hostGap: 0 })
  expect(report.results.map(result => result.reason)).toEqual(['retry_after', 'host_rate_limited'])
  expect(transport.mock.calls.filter(([url]) => url.hostname === 'api.lever.co')).toHaveLength(1)
})

it('blocks unsafe career redirects and refuses listing redirects even to another public host', async () => {
  const redirect = (location: string) => ({ ...html(''), status: 302, location })
  const unsafe = await run(redirect('https://127.0.0.1/private'))
  expect(unsafe.result).toMatchObject({ state: 'MANUAL_REVIEW', reason: 'unsafe_url' })
  expect(unsafe.transport).toHaveBeenCalledTimes(1)
  const listing = await run(hosted(leverBoard), redirect('https://api.lever.co/v0/postings/unrelated'))
  expect(listing.result).toMatchObject({ state: 'MANUAL_REVIEW', reason: 'redirect_listing_contract' })
  expect(listing.transport).toHaveBeenCalledTimes(2)
})

it('never guesses provider identifiers from redacted evidence, scripts, or ambiguous boards', async () => {
  const unsupported = await run(hosted('https://example.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/site/jobs'))
  expect(unsupported.result).toMatchObject({ state: 'PROVIDER_DETECTED', providers: ['oracle_cloud'] })
  const script = await run(html('<script src="https://jobs.lever.co/fixture"></script>'))
  expect(script.result.state).toBe('PROVIDER_DETECTED')
  const ambiguous = await run(html(`<a href="${leverBoard}">One</a><iframe src="https://jobs.lever.co/other"></iframe>`))
  expect(ambiguous.result.reason).toBe('ambiguous_board_evidence')
  expect(ambiguous.transport).toHaveBeenCalledTimes(1)
})

it.each(['unsafe_dns', 'timeout', 'EAI_AGAIN'])('keeps transport errors bounded and redacted for %s', async error => {
  const transport = vi.fn<Transport>().mockRejectedValue(new Error(error))
  const report = await verifyTargets([org], { transport, hostGap: 0 })
  expect(report.results[0].reason).toBe(error === 'EAI_AGAIN' ? 'network_error' : error)
  expect(transport).toHaveBeenCalledTimes(1)
})

it('honors truncation and cancellation before or during the batch', async () => {
  const capped = await run(hosted(leverBoard), { ...json([lever()]), truncated: true })
  expect(capped.result).toMatchObject({ state: 'INCOMPLETE', reason: 'listing_response_truncated', listingsVerified: false })
  const controller = new AbortController()
  const transport = vi.fn<Transport>(async () => {
    controller.abort()
    return hosted(leverBoard)
  })
  const report = await verifyTargets([org], { transport, hostGap: 0, signal: controller.signal })
  expect(report.results[0].reason).toBe('cancelled')
  await verifyTargets([org], { transport, signal: controller.signal })
  expect(transport).toHaveBeenCalledTimes(1)
})

it('bounds concurrent requests and keeps the full canonical target selection', async () => {
  expect(canonicalTargets()).toHaveLength(452)
  let active = 0
  let peak = 0
  const transport = vi.fn<Transport>(async () => {
    peak = Math.max(peak, ++active)
    await new Promise(resolve => setTimeout(resolve, 1))
    active--
    return html('')
  })
  const targets = Array.from({ length: 12 }, (_, index) => ({ ...org, id: String(index), url: `https://career-${index}.example.com` }))
  const report = await verifyTargets(targets, { transport, hostGap: 0 })
  expect(peak).toBe(6)
  expect(report.results.map(result => result.id)).toEqual(targets.map(target => target.id))
})

it('has an artifact-only workflow and no production lifecycle import', async () => {
  const workflow = readFileSync('.github/workflows/ats-verification.yml', 'utf8')
  expect(workflow).toMatch(/workflow_dispatch:[\s\S]*contents: read[\s\S]*upload-artifact/)
  expect(workflow).not.toMatch(/deploy|latest-jobs|git push|npm run scan/)
  const engine = readFileSync('src/worker/atsVerification/verify.ts', 'utf8')
  expect(engine).not.toMatch(/jobRepository|DiscoveryEngine|freshListingSourceId|upsertJobs/)
  const { report } = await run(hosted(leverBoard), json([lever()]), html(''))
  expect(report.reviewCandidates).toEqual([])
  expect(report.results[0].state).toBe('INCOMPLETE')
})

it('rejects mismatched provider employer identity even when an application link has the right shape', async () => {
  const { result, verified } = await run(hosted(smartBoard), smartPage(0, 1, [
    { ...smart('123'), company: { identifier: 'another-employer' } },
  ]))
  expect(result).toMatchObject({ state: 'INCOMPLETE', reason: 'invalid_job_identity_title_or_application_url' })
  expect(verified).not.toHaveBeenCalled()
})
