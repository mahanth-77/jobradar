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

const fi = { id: 'comp-fi', name: 'Fi', url: 'https://fi.money/careers', registrySources: [] }
const leverId = '7c199550-ff3d-4b0f-ab70-0f470617619e'
const apiJson = (value: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(value) })

it('publishes only the reviewed board after the complete pagination contract', async () => {
  const posting = { id: leverId, text: 'Junior Backend Engineer', descriptionPlain: 'Requires 0 to 2 years of experience',
    categories: { location: 'Bengaluru, India' }, applyUrl: 'https://jobs.lever.co/epifi/' + leverId + '/apply?token=discard' }
  const transport = vi.fn<Transport>()
    .mockResolvedValueOnce(html('<a href="https://jobs.lever.co/epifi">Open jobs</a>'))
    .mockResolvedValueOnce(apiJson([posting]))
    .mockResolvedValueOnce(apiJson([]))
  const output = await extractDirectory([fi], [], { timestamp, transport, hostGap: 0 })
  expect(output.jobs).toMatchObject([{ sourceId: 'directory-ats-lever-comp-fi', sourceJobId: leverId,
    employer: 'Fi', employerApplyUrl: 'https://jobs.lever.co/epifi/' + leverId + '/apply', allowedCountries: [], location: 'Bengaluru, India',
    employmentType: 'unspecified', workArrangement: 'unspecified', remoteEligibility: 'unspecified' }])
  expect(output.companies[0]).toMatchObject({ status: 'complete_with_listings', publishable: 1, paginationVerified: true })
  const [job] = output.jobs
  expect(selectDirectoryJobs([job], [{ ...job, id: 'registered-job', sourceId: 'src-registered',
    originalSourceUrl: job.employerApplyUrl }])).toHaveLength(0)
  expect(JSON.stringify(output)).not.toContain('token=discard')

  transport.mockReset().mockResolvedValueOnce(html('')).mockResolvedValueOnce(apiJson([posting])).mockResolvedValueOnce(html('', 429))
  const incomplete = await extractDirectory([fi], [], { timestamp, transport, hostGap: 0 })
  expect(incomplete.jobs).toEqual([])
  expect(incomplete.companies[0]).toMatchObject({ status: 'partial', publishable: 0, paginationVerified: false })
})

it('withholds an observed but unapproved board even after valid pagination', async () => {
  const transport = vi.fn<Transport>()
    .mockResolvedValueOnce(html('<a href="https://jobs.lever.co/unrelated">Other jobs</a>'))
    .mockResolvedValueOnce(apiJson([{ id: leverId, text: 'Software Engineer',
      applyUrl: 'https://jobs.lever.co/unrelated/' + leverId }]))
    .mockResolvedValueOnce(apiJson([]))
  const result = await extractDirectory([fi], [], { timestamp, transport, hostGap: 0 })
  expect(result.jobs).toEqual([])
  expect(result.companies[0]).toMatchObject({ reason: 'board_ownership_review_required', listings: 1, publishable: 0 })
})

it('requires two same-origin structured jobs with independent employer and exact application evidence', async () => {
  const index = html('<a href="/jobs/a">A</a><a href="/jobs/b">B</a>')
  function detail(slug: string, org: string, directApply = true) {
    return html('<script type="application/ld+json">' + JSON.stringify({
      '@type': 'JobPosting', title: 'Junior Backend Engineer', url: 'https://jobs.example.com/jobs/' + slug,
      hiringOrganization: { name: org }, directApply, description: '0 to 2 years of experience',
    }) + '</script>')
  }
  const transport = vi.fn<Transport>().mockResolvedValueOnce(index)
    .mockResolvedValueOnce(detail('a', custom.name)).mockResolvedValueOnce(detail('b', custom.name))
  const ready = await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })
  expect(ready.jobs.map(job => job.employerApplyUrl)).toEqual(['https://jobs.example.com/jobs/a', 'https://jobs.example.com/jobs/b'])
  expect(ready.companies[0]).toMatchObject({ status: 'partial', publishable: 2, paginationVerified: false })
  transport.mockReset().mockResolvedValueOnce(index)
    .mockResolvedValueOnce(detail('a', custom.name)).mockResolvedValueOnce(detail('b', 'Unrelated employer'))
  const isolated = await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })
  expect(isolated.jobs).toEqual([])
  transport.mockReset().mockResolvedValueOnce(index)
    .mockResolvedValueOnce(detail('a', custom.name)).mockResolvedValueOnce(detail('b', custom.name, false))
  expect((await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })).jobs).toEqual([])
})

it('matches a reviewed first-party vacancy ID to its exact application workflow', async () => {
  const host = 'https://careers.tieto.com'
  const target = { id: 'comp-tietoevry', name: 'Tietoevry', url: 'https://www.tietoevry.com/en/careers/', registrySources: [] }
  const detail = (id: string, vacancy = id) => html('<script type="application/ld+json">' + JSON.stringify({
    '@type': 'JobPosting', title: 'Junior Software Engineer', url: `${host}/job/engineer-jid-${id}`,
    hiringOrganization: { name: 'Tieto' }, employmentType: ['Full-time'],
    jobLocation: [{ address: { addressLocality: 'Pune, India' } }],
  }) + `</script><a href="/Workflow?vacancyId=${vacancy}&amp;workflowId=${leverId}">Apply</a>`)
  const transport = vi.fn<Transport>().mockResolvedValueOnce(html('<a href="/job/engineer-jid-10">A</a><a href="/job/engineer-jid-20">B</a>'))
    .mockResolvedValueOnce(detail('10')).mockResolvedValueOnce(detail('20'))
  const ready = await extractDirectory([target], [], { timestamp, transport, hostGap: 0 })
  expect(ready.jobs).toHaveLength(2)
  expect(ready.jobs[0]).toMatchObject({ employer: 'Tietoevry', sourceJobId: '10', employmentType: 'full_time',
    location: 'Pune, India', allowedCountries: [], workArrangement: 'unspecified', remoteEligibility: 'unspecified',
    employerApplyUrl: `${host}/Workflow?vacancyId=10&workflowId=${leverId}`, sourceId: 'directory-structured-comp-tietoevry' })
  const [job] = ready.jobs
  expect(selectDirectoryJobs([job], [{ ...job, originalSourceUrl: host + '/job/renamed-jid-10' }])).toEqual([job])
  expect(transport.mock.calls[0][0].href).toBe(host + '/jobs')
  transport.mockReset().mockResolvedValueOnce(html('<a href="/job/engineer-jid-10">A</a><a href="/job/engineer-jid-20">B</a>'))
    .mockResolvedValueOnce(detail('10')).mockResolvedValueOnce(detail('20', '99'))
  expect((await extractDirectory([target], [], { timestamp, transport, hostGap: 0 })).jobs).toEqual([])
})

it('retains sourced ATS attributes and posting URLs without deriving authorization from a location', async () => {
  const posted = 'https://jobs.lever.co/epifi/' + leverId
  const transport = vi.fn<Transport>().mockResolvedValueOnce(html(''))
    .mockResolvedValueOnce(apiJson([{ id: leverId, text: 'Software Engineer',
      description: '<script>Must have 8 years of experience</script><p>We have operated for 20 years.</p>' +
        '<ul><li>Must have 1–2 years of software engineering experience.</li></ul>',
      categories: { commitment: 'Full-time', location: 'Bengaluru, India' }, workplaceType: 'remote',
      hostedUrl: posted + '?tracking=excluded', applyUrl: posted + '/apply?token=excluded',
    }])).mockResolvedValueOnce(apiJson([]))
  const { jobs: [job] } = await extractDirectory([fi], [], { timestamp, transport, hostGap: 0 })
  expect(job).toMatchObject({ employer: 'Fi', originalSourceUrl: posted, employerApplyUrl: posted + '/apply',
    employmentType: 'full_time', workArrangement: 'remote', remoteEligibility: 'unspecified',
    location: 'Bengaluru, India', allowedCountries: [], experienceLevel: '1_to_2_yoe',
    eligibility: { sourceQuote: 'Must have 1–2 years of software engineering experience',
      maxExperienceYearsRequired: 2, acceptsFreshers: false } })
  expect(job.description).not.toContain('8 years')
  expect(job.description).toContain('20 years')
})

it('does not infer employment, arrangement or numeric requirements from job titles and company prose', async () => {
  const posted = 'https://jobs.lever.co/epifi/' + leverId + '/apply'
  const transport = vi.fn<Transport>().mockResolvedValueOnce(html(''))
    .mockResolvedValueOnce(apiJson([{ id: leverId, text: 'Senior Remote Platform Engineer',
      descriptionPlain: 'Our team has 20 years of engineering experience.', applyUrl: posted }]))
    .mockResolvedValueOnce(apiJson([]))
  const { jobs: [job] } = await extractDirectory([fi], [], { timestamp, transport, hostGap: 0 })
  expect(job).toMatchObject({ originalSourceUrl: posted, employerApplyUrl: posted,
    employmentType: 'unspecified', workArrangement: 'unspecified', remoteEligibility: 'unspecified',
    experienceLevel: 'experience_not_specified', isExperienceUnspecified: true, location: 'unspecified',
    eligibility: { sourceQuote: '', acceptsFreshers: false, accepts2026Grads: false } })
  expect(job.eligibility.maxExperienceYearsRequired).toBeUndefined()
})


it('rejects the whole supplemental pass on cancellation after accumulating a verified listing', async () => {
  const controller = new AbortController()
  const cancelled = new Error('supplemental cancelled')
  const transport = vi.fn<Transport>()
    .mockResolvedValueOnce(html('<section id="job-listing">' +
      row('Junior Backend Engineer', 'https://apply.workable.com/j/012345678A') + '</section>'))
    .mockImplementationOnce(async () => {
      controller.abort(cancelled)
      return html('')
    })
  await expect(extractDirectory([tiger, custom], [], { timestamp, transport, hostGap: 0, signal: controller.signal }))
    .rejects.toBe(cancelled)
  expect(transport).toHaveBeenCalledTimes(2)
})

const greenhousePage = 'https://job-boards.greenhouse.io/fixture-tech'
const greenhousePosting = greenhousePage + '/jobs/123'
const greenhouseJson = apiJson({ jobs: [{ id: 123, title: 'Junior Backend Engineer',
  absolute_url: greenhousePosting }], meta: { total: 1 } })

it('binds a recognized board from an exact first-party link and provider branding', async () => {
  const transport = vi.fn<Transport>(async url => {
    if (url.href === custom.url) return html('<a href="' + greenhousePage + '">Open roles</a>')
    if (url.href === greenhousePage) return html('<title>Jobs at Fixture Technologies</title>')
    return greenhouseJson
  })
  const result = await extractDirectory([{ ...custom, aliases: ['Fixture Technologies'] }], [],
    { timestamp, transport, hostGap: 0 })
  expect(result.jobs).toMatchObject([{ employer: custom.name, sourceId: 'directory-ats-greenhouse-fixture',
    sourceJobId: '123', employerApplyUrl: greenhousePosting }])
  expect(result.companies[0]).toMatchObject({ status: 'complete_with_listings', publishable: 1 })
})

it.each([
  ['iframe', '<iframe src="' + greenhousePage + '"></iframe>', '<title>Jobs at Fixture Tech</title>'],
  ['deep link', '<a href="' + greenhousePosting + '">A role</a>', '<title>Jobs at Fixture Tech</title>'],
  ['conflicting branding', '<a href="' + greenhousePage + '">Open roles</a>',
    '<title>Jobs at Fixture Tech</title><h1>Other Employer</h1>'],
  ['substring', '<a href="' + greenhousePage + '">Open roles</a>', '<title>Jobs at Fixture Technologies</title>'],
])('withholds %s board evidence even with valid records', async (_reason, career, branding) => {
  const transport = vi.fn<Transport>(async url => {
    if (url.href === custom.url) return html(career)
    if (url.href === greenhousePage) return html(branding)
    return greenhouseJson
  })
  const result = await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })
  expect(result.jobs).toEqual([])
  expect(result.companies[0]).toMatchObject({ listings: 1, publishable: 0, reason: 'board_ownership_review_required' })
})

it('rejects conflicting canonical employer claims for the same board', async () => {
  const other = { ...custom, id: 'other', name: 'Other', aliases: [custom.name], url: 'https://other.example.org/careers' }
  const transport = vi.fn<Transport>(async url => {
    if ([custom.url, other.url].includes(url.href)) return html('<a href="' + greenhousePage + '">Open roles</a>')
    if (url.href === greenhousePage) return html('<title>Jobs at Fixture Tech</title>')
    return greenhouseJson
  })
  const result = await extractDirectory([custom, other], [], { timestamp, transport, hostGap: 0 })
  expect(result.jobs).toEqual([])
  expect(result.companies.map(row => row.reason)).toEqual(['conflicting_employer_board_claims', 'conflicting_employer_board_claims'])
})

it('accepts provider branding on a direct official redirect without another request to the board page', async () => {
  const transport = vi.fn<Transport>(async url => {
    if (url.href === custom.url) return { ...html('', 302), location: greenhousePage }
    if (url.href === greenhousePage) return html('<title>Jobs at Fixture Tech</title>')
    return greenhouseJson
  })
  const result = await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })
  expect(result.jobs).toHaveLength(1)
  expect(transport.mock.calls.filter(([url]) => url.href === greenhousePage)).toHaveLength(1)
})

it('defers recent restrictions without trusting historical URLs or renewing the cooldown', async () => {
  const transport = vi.fn<Transport>().mockResolvedValue(html(''))
  const observedAt = '2026-12-08T00:00:00Z'
  const priorReports = [{ auditedAt: observedAt, results: [{ id: custom.id,
    classification: 'BLOCKED_OR_RESTRICTED', finalUrl: 'https://not-official.example.org' }] }]
  const deferred = await extractDirectory([custom], [], { timestamp, transport, priorReports })
  expect(transport).not.toHaveBeenCalled()
  expect(deferred.companies[0]).toMatchObject({ reason: 'deferred_after_recent_failure', lastAttemptedAt: observedAt,
    status: 'blocked', listings: 0, publishable: 0 })
  await extractDirectory([custom], [], { timestamp: '2026-12-11T00:00:01Z', transport,
    priorReports: [{ directoryExtraction: deferred.companies }] })
  expect(transport.mock.calls.map(([url]) => url.href)).toEqual([custom.url])
})

it('corroborates two static Microdata details against exact employer routes', async () => {
  const transport = vi.fn<Transport>(async url => {
    if (url.href === custom.url) return html('<a href="/jobs/a">A</a><a href="/jobs/b">B</a>')
    return html(`<article itemscope itemtype="https://schema.org/JobPosting">
      <h1 itemprop="title">Junior Backend Engineer</h1>
      <a itemprop="url" href="${url.pathname}">Posting</a>
      <meta itemprop="directApply" content="true">
      <div itemprop="hiringOrganization" itemscope itemtype="https://schema.org/Organization">
        <span itemprop="name">Fixture Tech</span>
      </div>
    </article>`)
  })
  const result = await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })
  expect(result.jobs.map(job => job.employerApplyUrl)).toEqual([
    'https://jobs.example.com/jobs/a', 'https://jobs.example.com/jobs/b',
  ])
  expect(result.companies[0]).toMatchObject({ status: 'partial', publishable: 2, paginationVerified: false })
})

it('uses the same employer binding for a regional Lever board and complete pagination', async () => {
  const boardUrl = 'https://jobs.eu.lever.co/fixture-tech'
  const applyUrl = boardUrl + '/' + leverId + '/apply'
  const transport = vi.fn<Transport>(async url => {
    if (url.href === custom.url) return html('<a href="' + boardUrl + '">Open roles</a>')
    if (url.href === boardUrl) return html('<title>Fixture Tech - Lever</title>')
    return apiJson(url.searchParams.get('skip') === '0' ? [{ id: leverId, text: 'Software Engineer', applyUrl }] : [])
  })
  const result = await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })
  expect(transport.mock.calls.some(([url]) => url.hostname === 'api.eu.lever.co')).toBe(true)
  expect(result.jobs).toMatchObject([{ employerApplyUrl: applyUrl, sourceId: 'directory-ats-lever-fixture' }])
  expect(result.companies[0]).toMatchObject({ paginationVerified: true })
})

it('prioritizes verified historical candidates using only canonical target URLs', async () => {
  const other = { ...custom, id: 'unknown', url: 'https://other.example.org/careers' }
  const transport = vi.fn<Transport>().mockResolvedValue(html(''))
  await extractDirectory([other, custom], [], { timestamp, transport, priorReports: [{
    verifiedAt: '2026-12-08T00:00:00Z',
    results: [{ id: custom.id, state: 'PAGINATION_VERIFIED', endpoint: 'https://not-official.example.org' }],
  }] })
  expect(transport.mock.calls.map(([url]) => url.href)).toEqual([custom.url, other.url])
})

it('does not accept a canonical ATS URL marked unverified without a first-party tie', async () => {
  const candidate = { ...custom, url: greenhousePage, careersVerified: false,
    officialWebsite: 'https://www.example.org' }
  const transport = vi.fn<Transport>(async url =>
    url.href === greenhousePage ? html('<title>Jobs at Fixture Tech</title>') : greenhouseJson)
  const result = await extractDirectory([candidate], [], { timestamp, transport, hostGap: 0 })
  expect(result.jobs).toEqual([])
  expect(result.companies[0]).toMatchObject({ status: 'manual_review', listings: 1, publishable: 0 })
})

it('withholds a structured route when the exact detail names different hiring organizations', async () => {
  const transport = vi.fn<Transport>(async url => {
    if (url.href === custom.url) return html('<a href="/jobs/a">A</a><a href="/jobs/b">B</a>')
    const record = { '@type': 'JobPosting', title: 'Junior Backend Engineer', url: url.href,
      hiringOrganization: { name: custom.name }, directApply: true }
    return html('<script type="application/ld+json">' + JSON.stringify(url.pathname === '/jobs/a'
      ? [record, { ...record, hiringOrganization: { name: 'Different Employer' } }] : [record]) + '</script>')
  })
  const result = await extractDirectory([custom], [], { timestamp, transport, hostGap: 0 })
  expect(result.jobs).toEqual([])
})
