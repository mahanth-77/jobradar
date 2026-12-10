// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { extractDirectory } from '../directoryExtraction/run'
import type { Transport } from '../careerRecon/transport'
import { verifyTargets } from './verify'

const origin = 'https://careers.example.com'
const scope = '/go/India-Locations/9247200/'
const target = { id: 'fixture', name: 'Fixture', url: origin + '/', registrySources: [] }
const html = (body: string, status = 200) => ({ body, status, contentType: 'text/html' })
const home = html('<link rel="stylesheet" href="//rmkcdn.successfactors.com/tenant/site.css"><a href="' + scope + '">India</a>')
const title = 'Junior Software Engineer'
const posting = (id: number) => '/job/Junior-Software-Engineer/' + id + '/'
const index = (id: number, offset: number, total = 2, next = scope + '1/?q=') => html(
  `<span class="paginationLabel">Results ${offset + 1} – ${offset + 1} of ${total}</span>
   <table id="searchresults"><tr class="data-row"><td>
     <a class="jobTitle-link" href="${posting(id)}">${title}</a>
     <a class="jobTitle-link" href="${posting(id)}">${title}</a>
   </td></tr></table><a href="${next}">2</a>`,
)
const detail = (id: number, { employer = 'Fixture®', application = id, extra = '' } = {}) => html(
  `<link rel="canonical" href="${posting(id)}">
   <div itemscope itemtype="http://schema.org/JobPosting">
     <meta itemprop="hiringOrganization" content="${employer}">
     <span itemprop="title">${title}</span><span itemprop="description">0 to 2 years of experience</span>
     <meta itemprop="addressLocality" content="Bengaluru">${extra}
     <a class="dialogApplyBtn" href="/talentcommunity/apply/${application}/?locale=en_US">Apply</a>
   </div>`,
)
function transportWith(...pages: ReturnType<typeof html>[]) {
  const transport = vi.fn<Transport>().mockResolvedValueOnce(home)
  for (const page of pages) transport.mockResolvedValueOnce(page)
  return transport
}

it('publishes a complete observed SAP category through the existing directory normalizer', async () => {
  const transport = transportWith(index(101, 0), index(102, 1), detail(101), detail(102))
  const output = await extractDirectory([target], [], { timestamp: '2026-12-09T00:00:00Z', transport, hostGap: 0 })
  expect(output.companies[0]).toMatchObject({ platform: 'sap_successfactors', listingScope: 'india_category',
    status: 'complete_with_listings', paginationVerified: true, publishable: 2 })
  expect(output.jobs[0]).toMatchObject({ sourceId: 'directory-ats-sap_successfactors-fixture', sourceJobId: '101',
    originalSourceUrl: origin + posting(101), employerApplyUrl: origin + '/talentcommunity/apply/101/',
    employmentType: 'unspecified', workArrangement: 'unspecified', location: 'Bengaluru' })
  expect(transport.mock.calls.map(([url]) => url.href)).toEqual([
    target.url, origin + scope, origin + scope + '1/?q=', origin + posting(101), origin + posting(102),
  ])
})

it.each([
  ['changed total', [index(101, 0), index(102, 1, 1)], 'successfactors_invalid_listing_contract'],
  ['duplicate requisition', [index(101, 0), index(101, 1)], 'overlapping_listing_pages'],
  ['filtered pagination', [index(101, 0, 2, scope + '1/?q=engineering')], 'successfactors_invalid_listing_contract'],
  ['external pagination', [index(101, 0, 2, 'https://alternate.example.com' + scope + '1/')], 'successfactors_invalid_listing_contract'],
  ['different employer', [index(101, 0, 1), detail(101, { employer: 'Other' })], 'successfactors_invalid_job_identity_or_application'],
  ['different requisition', [index(101, 0, 1), detail(101, { application: 102 })], 'successfactors_invalid_job_identity_or_application'],
  ['expired posting', [index(101, 0, 1), detail(101, { extra: '<meta itemprop="validThrough" content="2001-01-01">' })], 'successfactors_invalid_job_identity_or_application'],
  ['failed detail after a valid one', [index(101, 0), index(102, 1), detail(101), html('', 403)], 'successfactors_detail_unavailable'],
] as const)('withholds a %s', async (_name, pages, reason) => {
  const published = vi.fn()
  const report = await verifyTargets([target], { hostGap: 0, transport: transportWith(...pages), onVerifiedScopedListings: published })
  expect(report.results[0]).toMatchObject({ state: 'INCOMPLETE', reason })
  if (_name === 'failed detail after a valid one') expect(published).toHaveBeenCalledWith(target,
    [expect.objectContaining({ id: '101' })], expect.any(URL))
  else expect(published).not.toHaveBeenCalled()
})

it.each([[403, 'BLOCKED'], [429, 'BLOCKED'], [404, 'UNAVAILABLE'], [503, 'UNAVAILABLE']] as const)(
  'reports a first-page HTTP %s as %s', async (status, state) => {
    const report = await verifyTargets([target], { hostGap: 0, transport: transportWith(html('', status)) })
    expect(report.results[0]).toMatchObject({ state, endpointAccessible: false, uniqueListings: 0 })
  },
)

it('reports explicit empty results without verifying any listings', async () => {
  const report = await verifyTargets([target], { hostGap: 0,
    transport: transportWith(html('<div class="noresults">No jobs found</div>')) })
  expect(report.results[0]).toMatchObject({ state: 'ENDPOINT_ACCESSIBLE', reason: 'explicit_empty_scope',
    completeness: 'complete', listingsVerified: false })
})

it('leaves incomplete pagination unpublished when the page budget expires', async () => {
  const published = vi.fn()
  const report = await verifyTargets([target], { maxPages: 1, hostGap: 0, transport: transportWith(index(101, 0)),
    onVerifiedScopedListings: published })
  expect(report.results[0]).toMatchObject({ state: 'INCOMPLETE', reason: 'successfactors_verification_budget' })
  expect(published).not.toHaveBeenCalled()
})

it('reports the pinned DNS failure on the career phase without leaking the resolver message', async () => {
  const dnsError = Object.assign(new Error('getaddrinfo EAI_AGAIN private-diagnostic-data'), {
    code: 'EAI_AGAIN', syscall: 'getaddrinfo',
  })
  const transport = vi.fn<Transport>().mockRejectedValueOnce(dnsError)
  const output = await extractDirectory([target], [], { timestamp: '2026-12-09T00:00:00Z', transport, hostGap: 0 })
  expect(output.companies[0]).toMatchObject({ status: 'temporarily_unavailable', publishable: 0,
    failure: { phase: 'career', reason: 'dns_failure', code: 'EAI_AGAIN' } })
  expect(transport).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(output)).not.toContain('private-diagnostic-data')
})

it('withholds only the failed detail and finishes coverage on a later scan', async () => {
  const transport = transportWith(index(101, 0), index(102, 1), detail(101))
    .mockRejectedValueOnce(Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }))
  const options = { timestamp: '2026-12-09T00:00:00Z', transport, hostGap: 0, maxDetails: 2 }
  const failed = await extractDirectory([target], [], options)
  expect(failed.companies[0]).toMatchObject({ listingPagesVerified: 2, detailsAttempted: 2, detailsVerified: 1,
    status: 'partial', paginationVerified: false, publishable: 1,
    failure: { phase: 'detail', reason: 'connection_reset', code: 'ECONNRESET' } })
  expect(failed.companies[0].lastSuccessfulVerification).toBe(options.timestamp)
  expect(failed.jobs.map(job => job.sourceJobId)).toEqual(['101'])
  expect(transport).toHaveBeenCalledTimes(5)

  const complete = await extractDirectory([target], [], { ...options,
    priorReports: [{ directoryExtraction: failed.companies }],
    transport: transportWith(index(101, 0), index(102, 1), detail(102)) })
  expect(complete.companies[0]).toMatchObject({ status: 'complete_with_listings', listingPagesVerified: 2,
    detailsAttempted: 1, detailsVerified: 1, pendingDetails: 0, paginationVerified: true, publishable: 1 })
  expect(complete.jobs.map(job => job.sourceJobId)).toEqual(['102'])
})

it.each([0, 1])('records an incomplete scope when the configured detail limit is %i', async maxDetails => {
  const transport = transportWith(index(101, 0), index(102, 1), detail(101))
  const output = await extractDirectory([target], [], { timestamp: '2026-12-09T00:00:00Z', transport, hostGap: 0, maxDetails })
  expect(output.companies[0]).toMatchObject({ status: maxDetails ? 'partial' : 'incomplete', listingPagesVerified: 2, detailsAttempted: maxDetails,
    detailsVerified: maxDetails, publishable: maxDetails, reason: 'successfactors_detail_budget',
    failure: { phase: 'detail', reason: 'successfactors_detail_budget' } })
  expect(transport).toHaveBeenCalledTimes(3 + maxDetails)
})

it('verifies 27 requisitions over three bounded scans and resets on a changed index', async () => {
  const makeTransport = (first = 101) => vi.fn<Transport>(async url => {
    if (url.pathname === '/') return home
    if (url.pathname.startsWith(scope)) {
      const offset = Number(url.pathname.slice(scope.length).replace('/', '')) || 0
      const count = Math.min(10, 27 - offset)
      const rows = Array.from({ length: count }, (_, index) =>
        `<tr class="data-row"><td><a class="jobTitle-link" href="${posting(first + offset + index)}">${title}</a></td></tr>`)
      return html(`<span class="paginationLabel">Results ${offset + 1} – ${offset + count} of 27</span>
        <table id="searchresults">${rows.join('')}</table><a href="${scope + (offset + count)}/">Next</a>`)
    }
    return detail(Number(url.pathname.split('/').at(-2)))
  })
  let previous: Awaited<ReturnType<typeof extractDirectory>>['companies'] = []
  const allIds = new Set<string>()
  for (const [attempts, pending] of [[12, 15], [12, 3], [3, 0]]) {
    const result = await extractDirectory([target], [], { timestamp: '2026-12-09T00:00:00Z',
      hostGap: 0, maxDetails: 12, transport: makeTransport(), priorReports: [{ directoryExtraction: previous }] })
    expect(result.companies[0]).toMatchObject({ listingIndexComplete: true, listingPagesVerified: 3,
      totalRequisitions: 27, detailsAttempted: attempts, detailsVerified: attempts, pendingDetails: pending,
      paginationVerified: pending === 0, publishable: attempts })
    result.jobs.forEach(job => allIds.add(job.sourceJobId!))
    if (pending === 15) {
      const changed = await extractDirectory([target], [], { timestamp: '2026-12-09T00:00:00Z',
        hostGap: 0, maxDetails: 12, transport: makeTransport(102), priorReports: [{ directoryExtraction: result.companies }] })
      expect(changed.jobs.map(job => job.sourceJobId)).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 102)))
    }
    previous = result.companies
  }
  expect(allIds.size).toBe(27)
})

it.each([false, true])('reports exact duplicate positions (within page: %s) without requesting details', async within => {
  const first = index(101, 0)
  const row = first.body.match(/<tr class="data-row">[\s\S]*?<\/tr>/)![0]
  const transport = within ? transportWith(html(first.body.replace('1 – 1', '1 – 2')
    .replace('</table>', row + '</table>'))) : transportWith(first, index(101, 1))
  const publish = vi.fn()
  const result = await verifyTargets([target], { transport, hostGap: 0, onVerifiedScopedListings: publish })
  expect(result.results[0]).toMatchObject({ listingIndexComplete: false, detailsAttempted: 0,
    pagesParsed: within ? 0 : 1, failure: { phase: 'listing',
      reason: within ? 'duplicate_listing_id_within_page' : 'overlapping_listing_pages',
      duplicate: { requisitionId: '101', firstOffset: 0, repeatedOffset: within ? 0 : 1,
        firstRow: 1, repeatedRow: within ? 2 : 1 } },
  })
  expect(transport).toHaveBeenCalledTimes(within ? 2 : 3)
  expect(publish).not.toHaveBeenCalled()
})

it('rejects an offset link that would skip a result', async () => {
  const transport = transportWith(index(101, 0, 2, scope + '2/'))
  const result = await verifyTargets([target], { transport, hostGap: 0 })
  expect(result.results[0]).toMatchObject({ listingIndexComplete: false, detailsAttempted: 0,
    reason: 'successfactors_invalid_listing_contract' })
  expect(transport).toHaveBeenCalledTimes(2)
})
