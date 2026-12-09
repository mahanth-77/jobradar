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
  ['duplicate requisition', [index(101, 0), index(101, 1)], 'duplicate_listing_id'],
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
  expect(published).not.toHaveBeenCalled()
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
