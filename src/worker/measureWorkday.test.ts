import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import canonicalInventory from '../data/canonicalCompanyInventory.json'
import { AshbyJobBoardConnector } from '../services/connectors/ashbyConnector'
import { GreenhouseJobBoardConnector } from '../services/connectors/greenhouseConnector'
import { LeverJobBoardConnector } from '../services/connectors/leverConnector'
import { SmartRecruitersJobBoardConnector } from '../services/connectors/smartRecruitersConnector'
import { createConnectorForSource, EMPLOYER_SOURCE_REGISTRY } from '../services/registry/sourceRegistry'
import { jobRepository } from '../services/storage/jobRepository'
import { measureWorkday, parseWorkdayCanaryOptions } from './measureWorkday'

vi.mock(import('../services/registry/sourceRegistry'), async importOriginal => {
  const registry = await importOriginal()
  return { ...registry, createConnectorForSource: vi.fn(registry.createConnectorForSource) }
})

const originalRegistryLength = EMPLOYER_SOURCE_REGISTRY.length
const sha = 'a'.repeat(40)

afterEach(() => {
  EMPLOYER_SOURCE_REGISTRY.splice(originalRegistryLength)
  vi.clearAllMocks()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('rejects an unpinned observation before starting any requests', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  await expect(measureWorkday('master')).rejects.toThrow('Expected a full commit SHA')
  expect(fetch).not.toHaveBeenCalled()
  expect(createConnectorForSource).not.toHaveBeenCalled()
})

it('rejects a duplicate canonical record before making requests', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const original = canonicalInventory[0]
  canonicalInventory[0] = canonicalInventory[1]
  try {
    await expect(measureWorkday(sha)).rejects.toThrow('Canonical coverage preflight failed')
    expect(fetch).not.toHaveBeenCalled()
    expect(createConnectorForSource).not.toHaveBeenCalled()
  } finally {
    canonicalInventory[0] = original
  }
})

it('reports aggregate Workday behavior without writing production data', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-01T00:00:00Z') })
  vi.spyOn(Math, 'random').mockReturnValue(0)

  const verifiedWorkday = EMPLOYER_SOURCE_REGISTRY.filter(source => source.platform === 'workday' && source.verifiedWorking)
  const fixture = {
    ...verifiedWorkday[0],
    id: 'supplemental-workday-test',
    companyName: 'Supplemental fixture',
    workdayConfig: { tenant: 'supplemental-fixture', host: 'wd5', site: 'External' },
  }
  EMPLOYER_SOURCE_REGISTRY.push(fixture, {
    ...fixture,
    id: 'unverified-workday-test',
    verifiedWorking: false,
    workdayConfig: { ...fixture.workdayConfig, tenant: 'unverified-fixture' },
  })
  const expectedSources = [...verifiedWorkday, fixture]
  const nonWorkdayScans = [
    vi.spyOn(GreenhouseJobBoardConnector.prototype, 'fetchListings'),
    vi.spyOn(LeverJobBoardConnector.prototype, 'fetchListings'),
    vi.spyOn(AshbyJobBoardConnector.prototype, 'fetchListings'),
    vi.spyOn(SmartRecruitersJobBoardConnector.prototype, 'fetchListings'),
  ]

  const persistence = [
    vi.spyOn(jobRepository, 'loadRemoteCatalog'),
    vi.spyOn(jobRepository, 'upsertJobs'),
    vi.spyOn(jobRepository, 'recordScan'),
    vi.spyOn(jobRepository, 'updateSourceStats'),
    vi.spyOn(Storage.prototype, 'setItem'),
    vi.spyOn(Storage.prototype, 'removeItem'),
    vi.spyOn(Storage.prototype, 'clear'),
  ]
  const snapshot = () => [
    'public/data/latest-jobs.json', 'public/data/latest-manifest.json',
    'public/data/latest-digest.json', 'public/data/latest-digest.md',
    'public/data/canonicalCompanyInventory.json', 'src/data/canonicalCompanyInventory.json',
  ].map(file => createHash('sha256').update(readFileSync(file)).digest('hex'))
  const before = snapshot()
  const inventoryBefore = JSON.stringify(canonicalInventory)
  const privatePosting = { title: 'Software Engineer', externalPath: '/job/private-fixture' }
  const limited = (seconds: string) => new Response(null, { status: 429, headers: { 'Retry-After': seconds } })
  let longCooldownStarted = false
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const url = new URL(String(input))
    if (url.hostname.startsWith('supplemental-fixture.')) return new Response(null, { status: 503 })
    if (url.hostname.startsWith('broadcom.')) return limited('1')
    if (url.hostname.startsWith('nvidia.')) {
      if (!longCooldownStarted) {
        longCooldownStarted = true
        return limited('125')
      }
      if (JSON.parse(String(init?.body)).offset > 0) return limited('1')
      return Response.json({ total: 2, jobPostings: [privatePosting] })
    }
    if (url.hostname.startsWith('adobe.')) {
      if (init?.method !== 'POST') return limited('1')
      return Response.json({ total: 1, jobPostings: [privatePosting] })
    }
    return Response.json({ total: 0, jobPostings: [] })
  })
  vi.stubGlobal('fetch', fetch)

  const onProgress = vi.fn()
  const pending = measureWorkday(sha, onProgress)
  const [report] = await Promise.all([pending, vi.runAllTimersAsync()])

  expect(onProgress.mock.calls).toEqual([
    ...Array.from({ length: expectedSources.length + 1 }, (_, completed) =>
      ['collecting', completed, expectedSources.length]),
    ['validating report', expectedSources.length, expectedSources.length],
  ])
  expect(report.commit).toBe(sha)
  expect(report.totalCanonicalCompanies).toBe(452)
  expect(JSON.stringify(canonicalInventory)).toBe(inventoryBefore)
  expect(report.expectedWorkdaySources).toBe(expectedSources.length)
  expect(report.workdaySourcesChecked).toBe(expectedSources.length)
  expect(vi.mocked(createConnectorForSource).mock.calls.map(([source]) => source)).toEqual(expectedSources)
  for (const scan of nonWorkdayScans) expect(scan).not.toHaveBeenCalled()
  const expectedBoards = expectedSources.map(source => {
    const [tenant, host, site] = source.boardToken.split(':')
    const config = source.workdayConfig ?? { tenant, host, site }
    return `https://${config.tenant}.${config.host}.myworkdayjobs.com/wday/cxs/${config.tenant}/${config.site}/jobs`
  })
  expect(new Set(fetch.mock.calls.filter(([, init]) => init?.method === 'POST').map(([url]) => String(url))))
    .toEqual(new Set(expectedBoards))
  expect(fetch.mock.calls.every(([url]) => new URL(String(url)).hostname.endsWith('.myworkdayjobs.com'))).toBe(true)
  expect(report.canonicalTerminalListing429).toEqual({
    firstPage: 1, laterPage: 1, failed: 1, partialFailure: 1,
  })
  expect(report.workday.requests.firstPage).toMatchObject({ exhausted: 1 })
  expect(report.workday.requests.laterPage).toEqual({ started: 4, rateLimited: 4, exhausted: 1 })
  expect(report.workday.requests.detail).toEqual({ started: 5, rateLimited: 4, exhausted: 1 })
  if (!('cooldownTimerArms' in report.workday)) throw new Error('Expected aggregate observation metrics')
  expect(report.workday.cooldownTimerArms).toBeGreaterThan(0)
  expect(report.workday.cooldownTimerDelayMs).toBeGreaterThanOrEqual(125_000)
  expect(report.workday.attemptTimeouts).toBeGreaterThan(0)
  expect(report.workday.queuedDeadlineExpirationsDuringCooldown).toBeGreaterThan(0)
  expect(report.workdaySourceOutcomes).toEqual({
    canonical: { success: verifiedWorkday.length - 2, partial_failure: 1, failed: 1 },
    supplemental: { success: 0, partial_failure: 0, failed: 1 },
  })
  expect(JSON.stringify(report)).not.toMatch(/private-fixture|Software Engineer|https:\/\/|Broadcom/)
  for (const write of persistence) expect(write).not.toHaveBeenCalled()
  expect(snapshot()).toEqual(before)
})

it.each([
  { sourceIds: ['unknown-source'], error: 'Unapproved or unverified' },
  { sourceIds: ['src-workday-broadcom'], error: 'Unapproved or unverified' },
  { sourceIds: Array.from({ length: 7 }, (_, i) => `source-${i}`), error: 'one to six' },
  { sourceIds: ['src-workday-nvidia', 'src-workday-nvidia'], error: 'one to six' },
])('rejects invalid canary selection $sourceIds', async ({ sourceIds, error }) => {
  const customFetch = vi.fn()
  await expect(measureWorkday(sha, undefined, {
    policy: 'hybrid', sourceIds, requestBudget: 20, customFetch,
  })).rejects.toThrow(error)
  expect(customFetch).not.toHaveBeenCalled()
  expect(createConnectorForSource).not.toHaveBeenCalled()
})

it.each(['global', 'hybrid', 'slow-global'] as const)('caps even retries and detail requests in the read-only %s observation', async policy => {
  vi.useFakeTimers({ now: 10_000 })
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const writes = [
    vi.spyOn(jobRepository, 'loadRemoteCatalog'),
    vi.spyOn(jobRepository, 'recordScan'),
    vi.spyOn(jobRepository, 'upsertJobs'),
    vi.spyOn(jobRepository, 'updateSourceStats'),
    vi.spyOn(Storage.prototype, 'setItem'),
  ]
  const privatePosting = { title: 'Software Engineer', externalPath: '/job/private-fixture' }
  const customFetch = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '1' } }))
    .mockResolvedValueOnce(Response.json({ total: 1, jobPostings: [privatePosting] }))
  const pending = measureWorkday(sha, undefined, {
    policy, sourceIds: ['src-workday-nvidia'], requestBudget: 2, customFetch,
  })
  await vi.runAllTimersAsync()
  const report = await pending
  expect(customFetch).toHaveBeenCalledTimes(2)
  expect(customFetch.mock.calls.every(([, init]) => init?.redirect === 'error')).toBe(true)
  expect(report.schemaVersion).toBe(2)
  expect(Object.keys(report.workday).sort()).toEqual(['attemptTimeouts', 'requests'])
  expect(report.experiment).toMatchObject({
    policy, sourceIds: ['src-workday-nvidia'], started: 2, completed: 2,
    http429: 1, http200: 1, retryCount: 1, budgetDenied: 1,
    queueWaitMs: 0, cooldownWaitMs: 1_000, deadlineExpirations: 0,
    sources: [{ paginationComplete: true, detailsPlanned: 1, detailsCompleted: 0, completed: false }],
    attempts: [{ requests: [
      { kind: 'firstPage', status: 429, retryAfterMs: 1_000 },
      { kind: 'firstPage', status: 200, cooldownWaitMs: 1_000 },
      { kind: 'detail', httpDurationMs: null },
    ] }],
  })
  expect(JSON.stringify(report)).not.toMatch(/private-fixture|Software Engineer|https:\/\//)
  for (const write of writes) expect(write).not.toHaveBeenCalled()
})

it.each(['hybrid', 'slow-global'] as const)('cancels %s retries at the engine deadline and reports both expired attempts', async policy => {
  vi.useFakeTimers({ now: 10_000 })
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const customFetch = vi.fn<typeof fetch>().mockResolvedValueOnce(
    new Response(null, { status: 429, headers: { 'Retry-After': '300' } })
  )
  const pending = measureWorkday(sha, undefined, {
    policy, sourceIds: ['src-workday-nvidia'], requestBudget: 10, customFetch,
  })
  await vi.advanceTimersByTimeAsync(301_000)
  const { experiment } = await pending
  expect(customFetch).toHaveBeenCalledOnce()
  expect(experiment).toMatchObject({
    started: 1, deadlineExpirations: 2, globalCooldownActivations: 1,
    attempts: [
      { timedOut: true, timeoutPhases: ['before_request'] },
      { timedOut: true, timeoutPhases: ['before_request'] },
    ],
  })
})

it('counts listing pagination and health requests against the same transport budget', async () => {
  vi.useFakeTimers({ now: 10_000 })
  const { WorkdayCanaryScheduler } = await import('../services/connectors/workdayCanaryScheduler')
  const source = EMPLOYER_SOURCE_REGISTRY.find(entry => entry.id === 'src-workday-nvidia')!
  const customFetch = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ total: 2, jobPostings: [] }))
    .mockResolvedValueOnce(Response.json({
      total: 2, jobPostings: [{ title: 'Finance Analyst', externalPath: '/job/item' }],
    }))
  const scheduler = new WorkdayCanaryScheduler('hybrid', 2)
  const connector = createConnectorForSource(source, customFetch, undefined, scheduler)
  expect((await connector.checkHealth()).healthy).toBe(true)
  const pending = connector.fetchListings()
  await vi.runAllTimersAsync()
  const result = await pending
  expect(customFetch).toHaveBeenCalledTimes(2)
  expect(result.errors).toEqual(['Error executing Workday scan: Workday canary request budget exhausted'])
  expect(result.freshListingSourceId).toBeUndefined()
  expect(scheduler.summary()).toMatchObject({ started: 2, budgetDenied: 1 })
})

it.each([
  {
    scenario: 'malformed description fails sanitization',
    detailBody: { jobPostingInfo: { jobDescription: 42 } },
    detailStatus: 200,
    recovered429: false,
    complete: false,
  },
  {
    scenario: 'malformed detail object falls back to listing metadata',
    detailBody: { jobPostingInfo: [] },
    detailStatus: 200,
    recovered429: false,
    complete: false,
  },
  {
    scenario: 'HTTP detail failure falls back to listing metadata',
    detailBody: {},
    detailStatus: 503,
    recovered429: false,
    complete: false,
  },
  {
    scenario: 'listing and detail are processed successfully',
    detailBody: { jobPostingInfo: { jobDescription: '<p>Software Engineer</p>', location: 'Pune' } },
    detailStatus: 200,
    recovered429: false,
    complete: true,
  },
  {
    scenario: 'listing and detail are processed successfully after a recovered 429',
    detailBody: { jobPostingInfo: { jobDescription: '<p>Software Engineer</p>', location: 'Pune' } },
    detailStatus: 200,
    recovered429: true,
    complete: true,
  },
])('classifies completion when $scenario', async ({ detailBody, detailStatus, recovered429, complete }) => {
  vi.useFakeTimers({ now: 10_000 })
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const customFetch = vi.fn<typeof fetch>()
  if (recovered429) {
    customFetch.mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '1' } }))
  }
  customFetch
    .mockResolvedValueOnce(Response.json({
      total: 1, jobPostings: [{ title: 'Software Engineer', externalPath: '/job/item' }],
    }))
    .mockResolvedValueOnce(Response.json(detailBody, { status: detailStatus }))

  const pending = measureWorkday(sha, undefined, {
    policy: 'hybrid', sourceIds: ['src-workday-nvidia'], requestBudget: 10, customFetch,
  })
  await vi.runAllTimersAsync()
  const report = await pending
  expect(report.experiment).toMatchObject({
    retryCount: recovered429 ? 1 : 0,
    sources: [{
      outcome: 'success', paginationComplete: true,
      detailsPlanned: 1, detailsCompleted: Number(complete), completed: complete,
    }],
  })
})

it.each([
  { totals: [1], pageSizes: [2], complete: false },
  { totals: [2, 3], pageSizes: [1, 2], complete: false },
  { totals: [3, 2], pageSizes: [1, 2], complete: false },
  { totals: [2, 2], pageSizes: [1, 1], complete: true },
  { totals: [2, 0], pageSizes: [1, 1], complete: true },
])('classifies unique listing counts against page totals $totals', async ({ totals, pageSizes, complete }) => {
  vi.useFakeTimers({ now: 10_000 })
  const customFetch = vi.fn<typeof fetch>()
  for (const [index, total] of totals.entries()) {
    customFetch.mockResolvedValueOnce(Response.json({
      total,
      jobPostings: Array.from({ length: pageSizes[index] }, (_, item) => ({
        title: 'Finance Analyst', externalPath: `/job/item-${index}-${item}`,
      })),
    }))
  }

  const pending = measureWorkday(sha, undefined, {
    policy: 'global', sourceIds: ['src-workday-nvidia'], requestBudget: 10, customFetch,
  })
  await vi.runAllTimersAsync()
  const report = await pending
  expect(customFetch).toHaveBeenCalledTimes(totals.length)
  expect(report.experiment?.sources).toMatchObject([{
    paginationComplete: complete, detailsPlanned: 0, completed: complete,
  }])
})

const engineer = { title: 'Software Engineer', externalPath: '/job/Engineer_R123' }

it.each([
  {
    scenario: 'numeric path',
    total: 1,
    rows: [{ title: 'Finance Analyst', externalPath: 42 }],
    unique: 0,
    complete: false,
  },
  {
    scenario: 'missing title',
    total: 1,
    rows: [{ externalPath: '/job/item' }],
    unique: 0,
    complete: false,
  },
  {
    scenario: 'invalid path',
    total: 1,
    rows: [{ ...engineer, externalPath: 'https://example.org/job/Engineer_R123' }],
    unique: 0,
    complete: false,
  },
  {
    scenario: 'a malformed extra row even when the canonical count matches',
    total: 1,
    rows: [engineer, { externalPath: '/job/item' }],
    unique: 1,
    complete: false,
  },
  {
    scenario: 'exact duplicate paths and a canonical total',
    total: 1,
    rows: [engineer, { ...engineer }],
    unique: 1,
    complete: true,
  },
  {
    scenario: 'URL variants of one requisition and a canonical total',
    total: 1,
    rows: [
      { ...engineer, externalPath: '/job/Engineer_R123?view=1' },
      { ...engineer, externalPath: '/job/Engineer_R123?view=2' },
    ],
    unique: 1,
    complete: true,
  },
  {
    scenario: 'URL variants of one requisition and a raw-row total',
    total: 2,
    rows: [
      { ...engineer, externalPath: '/job/Engineer_R123?view=1' },
      { ...engineer, externalPath: '/job/Engineer_R123?view=2' },
    ],
    unique: 1,
    complete: false,
  },
  {
    scenario: 'conflicting listings for one requisition',
    total: 1,
    rows: [engineer, { title: 'Backend Engineer', externalPath: '/job/Backend-Engineer_R123' }],
    unique: 1,
    complete: false,
  },
  {
    scenario: 'two distinct requisitions',
    total: 2,
    rows: [engineer, { ...engineer, externalPath: '/job/Engineer_R124' }],
    unique: 2,
    complete: true,
  },
])('validates canary pagination with $scenario', async ({ total, rows, unique, complete }) => {
  vi.useFakeTimers({ now: 10_000 })
  const customFetch = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ total, jobPostings: rows }))
    .mockImplementation(async () => Response.json({
      jobPostingInfo: { jobDescription: '<p>Software Engineer</p>', location: 'Pune' },
    }))

  const pending = measureWorkday(sha, undefined, {
    policy: 'hybrid', sourceIds: ['src-workday-nvidia'], requestBudget: 10, customFetch,
  })
  await vi.runAllTimersAsync()
  const report = await pending
  expect(customFetch).toHaveBeenCalledTimes(1 + unique)
  expect(report.experiment?.sources).toMatchObject([{
    paginationComplete: complete, detailsPlanned: unique, detailsCompleted: unique, completed: complete,
  }])
})

it('records only bounded 429 metadata and distinguishes missing, malformed and valid Retry-After', async () => {
  vi.useFakeTimers({ now: 10_000 })
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const rateLimit = (headers?: HeadersInit) => new Response('private-429-response-body', { status: 429, headers })
  const responses = [
    rateLimit({
      Server: 'private-server-value'.repeat(500),
      'CF-Ray': 'private-ray-id',
      'Set-Cookie': 'private-cookie',
    }),
    rateLimit({
      Via: 'private-via-value',
      'Retry-After': 'private-malformed-retry-after',
      'X-Request-ID': 'private-request-id',
      Authorization: 'private-authorization',
    }),
    rateLimit({ 'Retry-After': '3.5' }),
    Response.json({
      total: 1, jobPostings: [{ title: 'Software Engineer', externalPath: '/job/private-posting-path' }],
    }),
    rateLimit(),
    Response.json({ jobPostingInfo: { jobDescription: 'private-job-description' } }),
  ]
  const starts: number[] = []
  const customFetch = vi.fn<typeof fetch>(async () => {
    starts.push(Date.now())
    const response = responses.shift()
    if (!response) throw new Error('Unexpected fetch')
    return response
  })
  const options = parseWorkdayCanaryOptions('slow-global', 'src-workday-nvidia', '7')
  const pending = measureWorkday(sha, undefined, { ...options, customFetch })
  await vi.runAllTimersAsync()
  const report = await pending
  // Missing and malformed values use 1s and 2s fallback. A valid value
  // applies its full 3.5s delay despite the shorter profile pacing.
  expect(starts).toEqual([10_000, 11_000, 13_000, 16_500, 17_500, 18_500])
  expect(report.experiment).toMatchObject({
    policy: 'slow-global', maxConcurrentRequests: 1, minStartIntervalMs: 1_000,
    http429: 4, budgetExhausted: false, started: 6,
    sources: [{ completed: true }],
  })
  const observations = report.experiment?.rateLimitResponses
  expect(observations).toEqual([
    {
      attempt: 1, category: 'firstPage', retryAfterPresent: false, retryAfterValid: false,
      headersPresent: { server: true, via: false, 'retry-after': false, 'cf-ray': true, 'x-request-id': false },
    },
    {
      attempt: 2, category: 'firstPage', retryAfterPresent: true, retryAfterValid: false,
      headersPresent: { server: false, via: true, 'retry-after': true, 'cf-ray': false, 'x-request-id': true },
    },
    {
      attempt: 3, category: 'firstPage', retryAfterPresent: true, retryAfterValid: true,
      headersPresent: { server: false, via: false, 'retry-after': true, 'cf-ray': false, 'x-request-id': false },
    },
    {
      attempt: 1, category: 'detail', retryAfterPresent: false, retryAfterValid: false,
      headersPresent: { server: false, via: false, 'retry-after': false, 'cf-ray': false, 'x-request-id': false },
    },
  ])
  expect(JSON.stringify(observations).length).toBeLessThan(1_000)
  expect(JSON.stringify(report)).not.toMatch(/private-|authorization|set-cookie|https?:\/\//i)
})
