// @vitest-environment node
import { expect, it, vi } from 'vitest'
import { extractDirectory, selectDirectoryJobs } from './run'
import type { Transport } from '../careerRecon/transport'

const timestamp = '2026-12-09T00:00:00Z'
const tiger = { id: 'comp-tiger-analytics', name: 'Tiger Analytics',
  url: 'https://www.tigeranalytics.com/careers/', registrySources: [] }
const custom = { id: 'fixture', name: 'Fixture Tech', url: 'https://jobs.example.com/careers', registrySources: [] }
const row = (title: string, url: string) => `<div class="all-jobs-list-wrap">
  <div class="jobs-title">${title}</div><div class="jobs-exp">Exp. 0-2 yrs</div><div class="jobs-location">India</div>
  <div class="jobs-apply"><a href="${url}">Apply now</a></div></div>`
const html = (body: string, status = 200) => ({ status, contentType: 'text/html', body })

it('normalizes a scoped official index, ignores generic URLs and duplicates, and never claims full coverage', async () => {
  const url = 'https://apply.workable.com/j/012345678A'
  const body = '<section id="job-listing">' +
    row('Junior Backend Engineer', url + '?token=discard') +
    row('Junior Backend Engineer', url) +
    row('Portal only', 'https://careers.tigeranalytics.com/') +
    row('Spoofed job', 'https://apply.workable.com.example.com/j/9876543210') + '</section>'
  const transport = vi.fn<Transport>()
    .mockResolvedValueOnce({ ...html('', 302), location: '/about-us/current-openings/' })
    .mockResolvedValueOnce(html(body))
  const result = await extractDirectory([tiger], [], { timestamp, transport, hostGap: 0 })
  expect(result.companies[0]).toMatchObject({ status: 'partial', listings: 1, publishable: 1, paginationVerified: false })
  expect(result.jobs).toHaveLength(1)
  const [job] = result.jobs
  expect(job).toMatchObject({ employer: tiger.name, sourceId: 'directory-html-comp-tiger-analytics',
    sourceJobId: '012345678A', employerApplyUrl: url, verificationStatus: 'Verified', isSampleData: false })
  expect(selectDirectoryJobs([job, job], [job])).toEqual([job])
  expect(selectDirectoryJobs([job], [{ ...job, sourceId: 'registered',
    originalSourceUrl: 'https://apply.workable.com/tiger-analytics/j/012345678A/?tracking=true',
    employerApplyUrl: 'https://apply.workable.com/tiger-analytics/j/012345678A/apply',
  }])).toEqual([])
})

it('rejects a cross-host index, blocked response, and conflicting titles for one ID', async () => {
  const body = '<section id="job-listing">' +
    row('Backend Engineer', 'https://apply.workable.com/j/012345678A') +
    row('Frontend Engineer', 'https://apply.workable.com/j/012345678A') + '</section>'
  const conflict = await extractDirectory([tiger], [], { timestamp, hostGap: 0, transport: async () => html(body) })
  expect(conflict.jobs).toEqual([])
  const redirect: Transport = async url => url.hostname === 'www.tigeranalytics.com'
    ? { ...html('', 302), location: 'https://other.example.com/careers' } : html(body)
  expect((await extractDirectory([tiger], [], { timestamp, hostGap: 0, transport: redirect })).jobs).toEqual([])
  const blocked = await extractDirectory([tiger], [], { timestamp, hostGap: 0, transport: async () => html(body, 403) })
  expect(blocked.companies[0].status).toBe('blocked')
  expect(blocked.jobs).toEqual([])
})

it('follows same-origin job details with matching structured data and leaves them in review', async () => {
  const transport = vi.fn<Transport>()
    .mockResolvedValueOnce(html('<a href="/jobs/position-a">Job A</a><a href="https://other.example.com/jobs/position-b">Unrelated</a>'))
    .mockResolvedValueOnce(html('<script type="application/ld+json">' + JSON.stringify({ '@type': 'JobPosting',
      title: 'Backend engineer', hiringOrganization: { name: 'Fixture Tech' },
      url: 'https://jobs.example.com/jobs/position-a', validThrough: '2026-12-20' }) + '</script>'))
  const result = await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })
  expect(result.companies[0]).toMatchObject({ status: 'partial', strategy: 'structured_detail', listings: 1,
    publishable: 0, paginationVerified: false })
  expect(result.jobs).toHaveLength(0)
  expect(transport.mock.calls.map(([url]) => url.hostname)).toEqual(['jobs.example.com', 'jobs.example.com'])
})

it('distinguishes explicit empty ATS boards from unproven empty pages and reuses registered outcomes', async () => {
  const transport = vi.fn<Transport>()
    .mockResolvedValueOnce(html('<a href="https://boards.greenhouse.io/fixture">Jobs</a>'))
    .mockResolvedValueOnce({ status: 200, contentType: 'application/json', body: '{"jobs":[],"meta":{"total":0}}' })
  const result = await extractDirectory([custom, { ...tiger, registrySources: ['registered'] }], [], {
    timestamp, transport, hostGap: 0,
  })
  expect(result.companies.map(company => [company.strategy, company.status])).toEqual([
    ['public_ats', 'complete_empty'], ['registered_connector', 'failed'],
  ])
  expect(result.jobs).toHaveLength(0)
  expect(transport).toHaveBeenCalledTimes(2)
})
