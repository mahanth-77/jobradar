import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GreenhouseJobBoardConnector } from './greenhouseConnector'
import { DiscoveryEngine } from './discoveryEngine'
import { SmartRecruitersJobBoardConnector } from './smartRecruitersConnector'
import { createConnectorForSource, EMPLOYER_SOURCE_REGISTRY } from '../registry/sourceRegistry'
import { jobRepository } from '../storage/jobRepository'
import type { IJobSourceConnector } from './types'
import type { WorkdayAttemptDiagnostic } from './workdayDiagnostics'
import type { JobSource } from '../../types/source'

const source: JobSource = {
  id: 'src-incomplete-test',
  name: 'Incomplete Test',
  type: 'official_api',
  baseUrl: 'https://example.com',
  status: 'healthy',
  lastSyncAt: null,
  syncCadenceHours: 24,
  activeListingsCount: 0,
  totalDiscoveredCount: 0,
  failureCountConsecutive: 0,
  isPermitted: true,
  requiresAuth: false,
  notes: 'test',
}

const listing = (sourceJobId: string) => ({
  id: `job-${sourceJobId}`,
  sourceJobId,
  title: 'Software Engineer',
  employer: 'TestCo',
  description: 'Software role',
  category: 'software_engineer' as const,
  experienceLevel: 'experience_not_specified' as const,
  experienceLabel: 'Experience not specified',
  isExperienceUnspecified: true,
  eligibility: { summary: 'none', sourceQuote: 'none', accepts2026Grads: false, acceptsFreshers: false },
  employmentType: 'full_time' as const,
  workArrangement: 'remote' as const,
  location: 'Bengaluru',
  remoteEligibility: 'india_only' as const,
  allowedCountries: ['India'],
  originalSourceUrl: `https://example.com/${sourceJobId}`,
  employerApplyUrl: `https://example.com/${sourceJobId}`,
  destinationType: 'exact_job_page' as const,
  sourceName: 'TestCo',
  sourceId: source.id,
  isSampleData: false,
  firstDiscoveredAt: '2026-11-01T00:00:00.000Z',
  lastCheckedAt: '2026-11-01T00:00:00.000Z',
  lastChangedAt: '2026-11-01T00:00:00.000Z',
  verificationStatus: 'Verified' as const,
  lastVerificationResult: 'active',
  tags: ['Software'],
})

describe('DiscoveryEngine incomplete retrieval', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it.each([
    { incomplete: true, hasListings: false, errors: [], outcome: 'failed', closed: 0 },
    { incomplete: true, hasListings: true, errors: [], outcome: 'partial_failure', closed: 0 },
    { incomplete: false, hasListings: false, errors: [], outcome: 'success', closed: 0 },
    { incomplete: false, hasListings: true, errors: [], outcome: 'success', closed: 1 },
    { incomplete: false, hasListings: false, errors: ['fetch failed'], outcome: 'failed', closed: 0 },
    { incomplete: false, hasListings: true, errors: ['page failed'], outcome: 'partial_failure', closed: 0 },
  ])('reports $outcome for incomplete=$incomplete, hasListings=$hasListings, errors=$errors',
    async ({ incomplete, hasListings, errors, outcome, closed }) => {
      const oldVerification = '2025-01-01T12:00:00Z'
      const previous = { ...listing('classification-previous'), lastVerifiedAt: oldVerification }
      const observed = { ...listing('classification-observed'), lastVerifiedAt: oldVerification }
      await jobRepository.loadRemoteCatalog([previous, observed])
      const validListings = hasListings ? [listing('classification-observed')] : []
      const engine = new DiscoveryEngine()
      engine.clearConnectors()
      engine.registerConnector(source.id, {
        sourceInfo: source,
        checkHealth: async () => ({ healthy: true, message: 'ok' }),
        fetchListings: async () => ({
          sourceId: source.id,
          itemsProcessed: validListings.length,
          validListings,
          errors,
          durationMs: 0,
          retrievalIncomplete: incomplete,
          freshListingSourceId: source.id,
        }),
        verifyListing: async () => ({ isOpen: true }),
      })

      const report = await engine.runSync({ sourceId: source.id })

      expect(report.outcome).toBe(outcome)
      expect(report.scans[0].outcome).toBe(outcome)
      expect(report.companyScans?.[0]).toMatchObject({
        outcome,
        lastSuccessfulScan: outcome === 'success' ? expect.any(String) : null,
      })
      expect(report.jobsMarkedClosed).toBe(closed)
      const returned = await jobRepository.getJobById(observed.id)
      expect(returned?.lastVerifiedAt).toBe(hasListings && outcome === 'success'
        ? report.scans[0].completedAt : oldVerification)
      expect(returned?.firstDiscoveredAt).toBe(observed.firstDiscoveredAt)
      expect(returned?.discoveryRecorded).toBeUndefined()
      const retained = await jobRepository.getJobById(previous.id)
      expect(retained?.lastVerifiedAt).toBe(oldVerification)
      if (closed) expect(retained?.verificationStatus).toBe('Closed')
      else expect(retained).toEqual(previous)
    }
  )

  it('dates an observed requisition at ingestion and refreshes it only with fresh complete board evidence', async () => {
    const first = '2026-11-01T10:00:00.000Z'
    const next = '2026-11-02T12:00:00.000Z'
    const published = '2025-01-07T00:00:00Z'
    const raw = { id: 42, title: 'Software Engineer', absolute_url: 'https://example.com/jobs/42',
      first_published: published, updated_at: '2025-04-08T00:00:00Z' }
    const fetchFn = vi.fn<typeof fetch>()
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    engine.registerConnector(source.id, new GreenhouseJobBoardConnector(source, 'test', fetchFn))
    await jobRepository.loadRemoteCatalog([])
    const id = `${source.id}-42`
    vi.useFakeTimers()
    try {
      vi.setSystemTime(first)
      fetchFn.mockResolvedValueOnce(Response.json({ jobs: [raw], meta: { total: 1 } }))
      await engine.runSync()
      expect(await jobRepository.getJobById(id)).toMatchObject({ firstDiscoveredAt: first, discoveryRecorded: true,
        lastChangedAt: first, lastVerifiedAt: first, originalPostingDate: published })
      vi.setSystemTime(next)
      fetchFn.mockResolvedValueOnce(Response.json({ jobs: [raw] }))
      await engine.runSync()
      expect(await jobRepository.getJobById(id)).toMatchObject({ firstDiscoveredAt: first, lastChangedAt: first, lastVerifiedAt: next })

      vi.setSystemTime('2026-11-03T00:00:00Z')
      for (const response of [
        Response.json({ jobs: [{ ...raw, title: 'Backend Software Engineer' }], meta: { total: 2 } }),
        Response.json({ jobs: [raw] }, { headers: { Age: '90' } }),
        Response.json({ jobs: [raw] }, { headers: { Link: '<https://example.com/page2>; rel="next"' } }),
        new Response(null, { status: 429 }),
      ]) {
        fetchFn.mockResolvedValueOnce(response)
        await engine.runSync()
        expect(await jobRepository.getJobById(id)).toMatchObject({ firstDiscoveredAt: first, lastVerifiedAt: next,
          originalPostingDate: published, verificationStatus: 'Verified' })
      }
      expect(fetchFn.mock.calls.every(([, init]) => init?.cache === 'no-store')).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('upserts retrieved listings from an incomplete scan without closing previously known jobs', async () => {
    await jobRepository.upsertJobs(
      [listing('existing')],
      { sourceId: source.id, isFullSourceSync: true }
    )

    const connector: IJobSourceConnector = {
      sourceInfo: source,
      checkHealth: async () => ({ healthy: true, message: 'ok' }),
      fetchListings: async () => ({
        sourceId: source.id,
        itemsProcessed: 1,
        validListings: [listing('retrieved')],
        errors: ['stopped at safety cap'],
        durationMs: 1,
        retrievalIncomplete: true,
      }),
      verifyListing: async () => ({ isOpen: true, evidence: 'ok' }),
    }

    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    engine.registerConnector(source.id, connector)

    const report = await engine.runSync({ sourceId: source.id })
    expect(report.companyScans?.[0]?.outcome).toBe('partial_failure')
    expect(report.jobsMarkedClosed).toBe(0)

    const jobs = await jobRepository.getJobs()
    expect(jobs.find(job => job.sourceJobId === 'existing')?.verificationStatus).toBe('Verified')
    expect(jobs.find(job => job.sourceJobId === 'retrieved')).toBeDefined()
  })

  it.each([false, true])('handles repeated connector rows safely when identity conflict is %s', async conflict => {
    const prior = listing('prior-identity')
    await jobRepository.loadRemoteCatalog([prior])
    const first = listing('incoming-identity')
    const second = conflict ? { ...first, originalSourceUrl: 'https://example.com/different' } : { ...first }
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    engine.registerConnector(source.id, {
      sourceInfo: source,
      checkHealth: async () => ({ healthy: true, message: 'ok' }),
      fetchListings: async () => ({
        sourceId: source.id, itemsProcessed: 2,
        validListings: [first, second], errors: [], durationMs: 1, freshListingSourceId: source.id,
      }),
      verifyListing: async () => ({ isOpen: true }),
    })

    const report = await engine.runSync({ sourceId: source.id })

    expect(report.outcome).toBe(conflict ? 'failed' : 'success')
    expect(report.validJobsIngested).toBe(conflict ? 0 : 1)
    expect(report.jobsMarkedClosed).toBe(conflict ? 0 : 1)
    if (conflict) expect(await jobRepository.getJobById(prior.id)).toEqual(prior)
  })

  it.each([
    { board: 'over-cap', failingOffset: null, pages: 60, fetched: 6000 },
    { board: 'unavailable-page', failingOffset: 700, pages: 8, fetched: 700 },
  ])('preserves verified jobs after partial pagination on $board', async ({ board, failingOffset, pages, fetched }) => {
    const sourceId = `src-sr-${board}`
    const known = { ...listing(`previous-${board}`), sourceId }
    await jobRepository.upsertJobs([known], { sourceId, isFullSourceSync: true })
    const offsets: number[] = []
    const fetchFn: typeof fetch = async input => {
      const query = new URL(String(input)).searchParams
      expect(query.get('limit')).toBe('100')
      const offset = Number(query.get('offset'))
      offsets.push(offset)
      if (offset === failingOffset) return new Response(null, { status: 503 })
      const content = Array.from({ length: 100 }, (_, index) => ({
        id: `${board}-${offset + index}`,
        name: offset + index === 0 ? 'Senior Software Engineer' : 'Payroll Clerk',
      }))
      return Response.json({ totalFound: 6001, offset, limit: 100, content })
    }
    const connector = new SmartRecruitersJobBoardConnector(
      { ...source, id: sourceId }, board, board, fetchFn
    )
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    engine.registerConnector(sourceId, connector)

    const report = await engine.runSync({ sourceId })
    expect(offsets).toEqual(Array.from({ length: pages }, (_, index) => index * 100))
    expect(report.totalItemsFetched).toBe(fetched)
    expect(report.companyScans?.[0]?.outcome).toBe('partial_failure')
    expect(report.jobsMarkedClosed).toBe(0)
    const jobs = await jobRepository.getJobs()
    expect(jobs.find(job => job.id === known.id)?.verificationStatus).toBe('Verified')
    expect(jobs.find(job => job.sourceId === sourceId && job.sourceJobId === `${board}-0`)?.verificationStatus).toBe('Verified')
  })

  it.each([
    { scenario: 'missing', total: {} },
    { scenario: 'zero with returned postings', total: { totalFound: 0 } },
  ])('preserves known SmartRecruiters jobs when the total is $scenario', async ({ total }) => {
    const sourceId = 'src-sr-freshworks'
    const existingJobId = `existing-${total.totalFound ?? 'missing-total'}`
    const retrievedJobId = `retrieved-${total.totalFound ?? 'missing-total'}`
    await jobRepository.upsertJobs(
      [{ ...listing(existingJobId), sourceId }],
      { sourceId, isFullSourceSync: true }
    )
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ...total, content: [{ id: retrievedJobId, name: 'Software Engineer', location: { city: 'Bengaluru', country: 'in' }, department: { label: 'Engineering' } }] }),
    })
    const connector = new SmartRecruitersJobBoardConnector(
      { ...source, id: sourceId, name: 'Freshworks' },
      'freshworks',
      'Freshworks',
      fetchFn as any,
      1
    )
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    engine.registerConnector(sourceId, connector)

    const report = await engine.runSync({ sourceId })
    expect(report.jobsMarkedClosed).toBe(0)
    expect(report.companyScans?.[0]?.outcome).toBe('partial_failure')
    const jobs = await jobRepository.getJobs()
    expect(jobs.find(job => job.sourceId === sourceId && job.sourceJobId === existingJobId)?.verificationStatus).toBe('Verified')
    expect(jobs.find(job => job.sourceId === sourceId && job.sourceJobId === retrievedJobId)).toBeDefined()
  })

  it.each([
    { scenario: 'missing', globalPage: { totalFound: 0 } },
    { scenario: 'null', globalPage: { totalFound: 0, content: null } },
  ])('preserves verified jobs when global content is $scenario but the India query succeeds', async ({ scenario, globalPage }) => {
    const sourceId = 'src-sr-freshworks'
    const existingJobId = `existing-malformed-global-${scenario}`
    const regionalJobId = `regional-valid-posting-${scenario}`
    await jobRepository.upsertJobs(
      [{ ...listing(existingJobId), sourceId }],
      { sourceId, isFullSourceSync: true }
    )

    const indiaSource = { ...source, id: sourceId, name: 'Freshworks', hiringInIndia: true }
    const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/postings?')) {
        if (!url.includes('country=in')) {
          return Response.json(globalPage)
        }
        return Response.json({
          totalFound: 1,
          content: [{
            id: regionalJobId,
            name: 'Software Engineer',
            location: { city: 'Bengaluru', country: 'in' },
            department: { label: 'Engineering' },
          }],
        })
      }
      return Response.json({ id: regionalJobId, name: 'Software Engineer', active: true })
    })
    const connector = new SmartRecruitersJobBoardConnector(
      indiaSource,
      'freshworks',
      'Freshworks',
      fetchFn as typeof fetch,
      1
    )
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    engine.registerConnector(sourceId, connector)

    const report = await engine.runSync({ sourceId })
    expect(report.jobsMarkedClosed).toBe(0)
    expect(report.companyScans?.[0]?.outcome).toBe('partial_failure')
    const jobs = await jobRepository.getJobs()
    expect(jobs.find(job => job.sourceId === sourceId && job.sourceJobId === existingJobId)?.verificationStatus).toBe('Verified')
    expect(jobs.find(job => job.sourceId === sourceId && job.sourceJobId === regionalJobId)).toBeDefined()
  })


  it.each([
    { scenario: 'decreased total', total: 1, duplicate: false, diagnostic: 'reportedTotal=1, baselineTotal=2' },
    { scenario: 'invalid total', total: 'unknown', duplicate: false, diagnostic: 'reportedTotal=unknown, baselineTotal=2' },
    { scenario: 'repeated posting', total: 2, duplicate: true, diagnostic: 'provider total 2 exceeds unique retrieved 1' },
    { scenario: 'undersized positive total after an initial zero', firstTotal: 0, total: 1, duplicate: false, diagnostic: 'provider total 1 is less than unique retrieved 2' },
  ])('preserves known Sony Europe jobs after a later page with $scenario', async ({ scenario, firstTotal = 2, total, duplicate, diagnostic }) => {
    const sony = EMPLOYER_SOURCE_REGISTRY.find(entry => entry.id === 'src-wd-sony')!
    const existing = { ...listing(`sony-existing-${scenario}`), sourceId: sony.id }
    await jobRepository.upsertJobs([existing], { sourceId: sony.id, isFullSourceSync: true })

    const first = { title: 'Software Engineer', externalPath: '/job/a', bulletFields: ['fixture-a'] }
    const second = { ...first, externalPath: '/job/b', bulletFields: ['fixture-b'] }
    const offsets: number[] = []
    const fetchFn: typeof fetch = async (input, init) => {
      const url = new URL(String(input))
      expect(url.hostname).toBe('sonyglobal.wd1.myworkdayjobs.com')
      expect(url.pathname).toMatch(/^\/wday\/cxs\/sonyglobal\/Sony_Europe_Careers\//)
      if (init?.method !== 'POST') return Response.json({})
      const { offset } = JSON.parse(String(init.body))
      offsets.push(offset)
      return Response.json(offset === 0
        ? { total: firstTotal, jobPostings: [first] }
        : { total, jobPostings: [duplicate ? first : second] })
    }
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    engine.registerConnector(sony.id, createConnectorForSource(sony, fetchFn))

    const report = await engine.runSync({ sourceId: sony.id })
    expect(offsets).toEqual([0, 1])
    expect(report.companyScans?.[0]?.outcome).toBe('partial_failure')
    expect(report.errors.join(' ')).toContain(diagnostic)
    expect(report.jobsMarkedClosed).toBe(0)
    const jobs = await jobRepository.getJobs()
    expect(jobs.find(job => job.id === existing.id)?.verificationStatus).toBe('Verified')
    expect(jobs.find(job => job.sourceId === sony.id && job.originalSourceUrl.endsWith('/job/a'))?.verificationStatus).toBe('Verified')
  })

  it('cancels SmartRecruiters detail work before retrying and preserves previously verified jobs', async () => {
    vi.useFakeTimers()
    try {
      const sourceId = 'src-sr-freshworks'
      const known = { ...listing('before-smartrecruiters-deadline'), sourceId }
      await jobRepository.upsertJobs([known], { sourceId, isFullSourceSync: true })
      let listingCalls = 0
      let activeDetails = 0
      let detailsAtRetry: number | undefined
      const fetchFn = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
        if (new URL(String(input)).searchParams.has('offset')) {
          listingCalls++
          if (listingCalls === 2) detailsAtRetry = activeDetails
          return Response.json({
            totalFound: listingCalls,
            content: [{
              id: listingCalls === 1 ? 'abandoned-scan' : 'retry-partial',
              name: listingCalls === 1 ? 'Software Engineer' : 'Senior Software Engineer',
            }],
          })
        }
        const requestSignal = init?.signal
        if (!requestSignal) throw new Error('Missing request signal')
        activeDetails++
        try {
          return await new Promise<Response>((_, reject) => {
            requestSignal.addEventListener('abort', () => reject(requestSignal.reason), { once: true })
          })
        } finally {
          activeDetails--
        }
      })
      const connector = new SmartRecruitersJobBoardConnector(
        { ...source, id: sourceId }, 'freshworks', 'Freshworks', fetchFn
      )
      const engine = new DiscoveryEngine()
      engine.clearConnectors()
      engine.registerConnector(sourceId, connector)

      const sync = engine.runSync({ sourceId })
      await vi.advanceTimersByTimeAsync(90_399)
      expect(listingCalls).toBe(1)
      expect(activeDetails).toBe(0)
      await vi.advanceTimersByTimeAsync(1)
      const report = await sync

      expect(listingCalls).toBe(2)
      expect(detailsAtRetry).toBe(0)
      expect(fetchFn).toHaveBeenCalledTimes(3)
      expect(report.companyScans?.[0]?.outcome).toBe('partial_failure')
      expect(report.jobsMarkedClosed).toBe(0)
      const jobs = await jobRepository.getJobs()
      expect(jobs.find(job => job.id === known.id)?.verificationStatus).toBe('Verified')
      expect(jobs.find(job => job.sourceId === sourceId && job.sourceJobId === 'retry-partial')?.verificationStatus).toBe('Verified')
      expect(jobs.find(job => job.sourceId === sourceId && job.sourceJobId === 'retry-partial')?.lastVerifiedAt).toBeUndefined()
      expect(jobs.some(job => job.sourceId === sourceId && job.sourceJobId === 'abandoned-scan')).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(['first-page 429', 'duplicate path', 'failed detail', 'incomplete detail', 'clean board'])(
    'requires complete Workday board evidence for closure after %s',
    async scenario => {
      vi.useFakeTimers()
      try {
        vi.resetModules()
        const { WorkdayConnector } = await import('./workdayConnector')
        const previous = {
          ...listing('missing-workday-job'),
          discoveryRecorded: true as const,
          lastVerifiedAt: '2026-10-01T00:00:00Z',
        }
        await jobRepository.loadRemoteCatalog([previous])
        const posting = { title: 'Software Engineer', externalPath: '/job/Software-Engineer_R12345' }
        let boardCalls = 0
        const fetchFn: typeof fetch = async (_input, init) => {
          if (init?.method === 'POST') {
            boardCalls++
            if (scenario === 'first-page 429' && boardCalls === 1) {
              return new Response(null, { status: 429, headers: { 'Retry-After': '0' } })
            }
            return Response.json({
              total: 1,
              jobPostings: scenario === 'duplicate path' ? [posting, posting] : [posting],
            })
          }
          if (scenario === 'failed detail') return new Response(null, { status: 503 })
          return Response.json(scenario === 'incomplete detail' ? {} : {
            jobPostingInfo: { title: posting.title, jobDescription: 'Software engineering role.' },
          })
        }
        const connector = new WorkdayConnector({
          sourceInfo: source, employerName: 'TestCo', tenant: 'test', host: 'wd1',
          site: 'External', customFetch: fetchFn,
        })
        const engine = new DiscoveryEngine()
        engine.clearConnectors()
        engine.registerConnector(source.id, connector)
        const sync = engine.runSync()
        await vi.advanceTimersByTimeAsync(300)
        const report = await sync
        const clean = scenario === 'clean board'
        const throttled = scenario === 'first-page 429'
        expect(report.scans[0].outcome).toBe(throttled ? 'failed' : 'success')
        expect(report.validJobsIngested).toBe(throttled ? 0 : 1)
        expect(boardCalls).toBe(1)
        expect(report.jobsMarkedClosed).toBe(clean ? 1 : 0)
        const retained = await jobRepository.getJobById(previous.id)
        if (!clean) expect(retained).toEqual(previous)
        const observed = (await jobRepository.getJobs()).find(job => job.sourceJobId === 'R12345')
        expect(observed?.discoveryRecorded).toBe(throttled ? undefined : true)
        expect(observed?.lastVerifiedAt).toBe(clean ? report.scans[0].completedAt : undefined)
      } finally {
        vi.useRealTimers()
      }
    }
  )

  it('does not dispatch Workday requests queued past the engine deadline', async () => {
    vi.useFakeTimers()
    try {
      // Each scenario gets a fresh process-wide Workday queue and cooldown.
      vi.resetModules()
      const { WorkdayConnector } = await import('./workdayConnector')
      const { DiscoveryEngine } = await import('./discoveryEngineCore')
      const sourceId = 'src-workday-adobe'
      const fetchFn = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '300' } }))
        .mockImplementation(async () => Response.json({ total: 0, jobPostings: [] }))
      const connector = new WorkdayConnector({
        sourceInfo: { ...source, id: sourceId }, employerName: 'Fixture',
        tenant: 'fixture', host: 'wd1', site: 'jobs', customFetch: fetchFn,
      })
      const engine = new DiscoveryEngine()
      engine.clearConnectors()
      engine.registerConnector(sourceId, connector)
      await connector.fetchListings() // Establish host cooldown before the engine attempt.
      const diagnostics: WorkdayAttemptDiagnostic[] = []
      const sync = engine.runSync({ sourceId, onWorkdayAttempt: entry => diagnostics.push(entry) })
      await vi.advanceTimersByTimeAsync(241_000)
      const report = await sync
      expect(report.companyScans?.[0]?.outcome).toBe('failed')
      expect(report.jobsMarkedClosed).toBe(0)
      expect(diagnostics).toMatchObject([
        {
          sourceId, attempt: 1, attemptDurationMs: 120_000, timedOut: true,
          timeoutPhases: ['before_request'], retryCount: 0,
          requests: [{ kind: 'firstPage', retry: 0, queueWaitMs: 0, cooldownWaitMs: 120_000, httpDurationMs: null }],
        },
        {
          sourceId, attempt: 2, timedOut: true, timeoutPhases: ['before_request'],
          requests: [{ retry: 0, queueWaitMs: 0, cooldownWaitMs: 120_000, httpDurationMs: null }],
        },
      ])
      expect(fetchFn).toHaveBeenCalledTimes(1)
      expect(vi.getTimerCount()).toBe(0)
      await vi.advanceTimersByTimeAsync(61_000)
      expect(fetchFn).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('aborts an in-flight Workday request and lets the next attempt finish', async () => {
    vi.useFakeTimers()
    try {
      // Each scenario gets a fresh process-wide Workday queue and cooldown.
      vi.resetModules()
      const { WorkdayConnector } = await import('./workdayConnector')
      const { DiscoveryEngine } = await import('./discoveryEngineCore')
      const sourceId = 'src-workday-adobe'
      const signals: AbortSignal[] = []
      const fetchFn: typeof fetch = async (_input, init) => {
        const signal = init?.signal
        if (!signal) throw new Error('Expected an attempt signal')
        signals.push(signal)
        if (signals.length === 1) {
          return new Promise<Response>((_, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason), { once: true })
          })
        }
        return Response.json({ total: 0, jobPostings: [] })
      }
      const engine = new DiscoveryEngine()
      engine.clearConnectors()
      engine.registerConnector(sourceId, new WorkdayConnector({
        sourceInfo: { ...source, id: sourceId }, employerName: 'Fixture',
        tenant: 'fixture', host: 'wd1', site: 'jobs', customFetch: fetchFn,
      }))
      const diagnostics: WorkdayAttemptDiagnostic[] = []
      const sync = engine.runSync({ sourceId, onWorkdayAttempt: entry => diagnostics.push(entry) })
      await vi.advanceTimersByTimeAsync(121_000)
      expect((await sync).companyScans?.[0]?.outcome).toBe('success')
      expect(signals.map(signal => signal.aborted)).toEqual([true, false])
      expect(diagnostics).toMatchObject([
        {
          attempt: 1, timedOut: true, timeoutPhases: ['during_request'],
          paginationDurationMs: 120_000, requests: [{ httpDurationMs: 120_000, bodyDurationMs: null }],
        },
        {
          attempt: 2, timedOut: false, timeoutPhases: [], requests: [{ status: 200 }],
        },
      ])
    } finally {
      vi.useRealTimers()
    }
  })

  it('records pagination, detail timing and cooldown imposed by another Workday tenant', async () => {
    vi.useFakeTimers()
    const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    try {
      vi.resetModules()
      const { WorkdayConnector } = await import('./workdayConnector')
      const { DiscoveryEngine } = await import('./discoveryEngineCore')
      const engine = new DiscoveryEngine()
      engine.clearConnectors()
      const diagnostics: WorkdayAttemptDiagnostic[] = []
      const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
      const firstId = 'src-workday-adobe'
      const secondId = 'src-workday-redhat'
      const firstFetch = vi.fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '2' } }))
        .mockResolvedValueOnce(Response.json({ total: 0, jobPostings: [] }))
      const secondFetch = vi.fn<typeof fetch>()
        .mockImplementationOnce(async () => {
          await delay(20)
          return Response.json({
            total: 2,
            jobPostings: [{ title: 'Software Engineer', externalPath: '/job/Private-Fixture_R1' }],
          })
        })
        .mockResolvedValueOnce(Response.json({
          total: 2, jobPostings: [{ title: 'Accountant', externalPath: '/job/Fixture_R2' }],
        }))
        .mockImplementationOnce(async () => {
          await delay(40)
          return Response.json({ jobPostingInfo: { jobDescription: 'Private fixture description' } })
        })
      for (const [id, tenant, customFetch] of [
        [firstId, 'fixture-a', firstFetch],
        [secondId, 'fixture-b', secondFetch],
      ] as const) {
        engine.registerConnector(id, new WorkdayConnector({
          sourceInfo: { ...source, id }, employerName: 'Fixture', tenant, host: 'wd1',
          site: 'jobs', customFetch, requestMinIntervalMs: 250,
        }))
      }
      const sync = engine.runSync({ onWorkdayAttempt: entry => diagnostics.push(entry) })
      await vi.advanceTimersByTimeAsync(4_000)
      await sync
      const first = diagnostics.find(entry => entry.sourceId === firstId)
      const second = diagnostics.find(entry => entry.sourceId === secondId)
      expect(first).toMatchObject({
        retryCount: 0,
        requests: [{ status: 429, retryAfterMs: 2000 }],
      })
      expect(second).toMatchObject({
        paginationDurationMs: 2250,
        detailDurationsMs: [290],
        attemptDurationMs: 2540,
        requests: [
          { kind: 'firstPage', page: 1, cooldownWaitMs: 2000, queueWaitMs: 0, httpDurationMs: 20 },
          { kind: 'laterPage', page: 2, cooldownWaitMs: 0, queueWaitMs: 230 },
          { kind: 'detail', detail: 1, cooldownWaitMs: 0, queueWaitMs: 250, httpDurationMs: 40 },
        ],
      })
      expect(JSON.stringify(diagnostics)).not.toMatch(/Private-Fixture|fixture description|https?:|Retry-After/)
      expect(firstFetch).toHaveBeenCalledTimes(1)
      expect(secondFetch).toHaveBeenCalledTimes(3)
    } finally {
      random.mockRestore()
      vi.useRealTimers()
    }
  })

  it.each(['during_request', 'processing'] as const)('classifies a deadline during %s after response headers', async phase => {
    vi.useFakeTimers()
    const random = vi.spyOn(Math, 'random').mockReturnValue(0)
    try {
      vi.resetModules()
      const { WorkdayConnector } = await import('./workdayConnector')
      const { DiscoveryEngine } = await import('./discoveryEngineCore')
      const sourceId = 'src-workday-adobe'
      const diagnostics: WorkdayAttemptDiagnostic[] = []
      const stalledResponse: typeof fetch = async (_input, init) => {
        const signal = init?.signal
        if (!signal) throw new Error('Expected an attempt signal')
        const untilAbort = (callback: () => void) => signal.addEventListener('abort', callback, { once: true })
        if (phase === 'during_request') {
          return new Response(new ReadableStream({
            start(controller) {
              untilAbort(() => controller.error(signal.reason))
            },
          }))
        }
        return new Response(new ReadableStream({
          cancel: () => new Promise<void>(resolve => untilAbort(resolve)),
        }), { status: 429, headers: { 'Retry-After': '0' } })
      }
      const fetchFn = vi.fn<typeof fetch>()
      if (phase === 'processing') {
        // Reach later-page retry processing, where a 429 body still needs draining.
        fetchFn.mockImplementationOnce(async () => Response.json({
          total: 2, jobPostings: [{ title: 'Accountant', externalPath: '/job/accountant_R1' }],
        }))
      }
      fetchFn.mockImplementationOnce(stalledResponse)
        .mockImplementation(async () => Response.json({ total: 0, jobPostings: [] }))
      const engine = new DiscoveryEngine()
      engine.clearConnectors()
      engine.registerConnector(sourceId, new WorkdayConnector({
        sourceInfo: { ...source, id: sourceId }, employerName: 'Fixture', tenant: 'fixture',
        host: 'wd1', site: 'jobs', customFetch: fetchFn,
      }))
      const sync = engine.runSync({ sourceId, onWorkdayAttempt: entry => diagnostics.push(entry) })
      await vi.advanceTimersByTimeAsync(121_000)
      expect((await sync).jobsMarkedClosed).toBe(0)
      expect(diagnostics[0]).toMatchObject({
        attempt: 1, timedOut: true, timeoutPhases: [phase],
        requests: phase === 'during_request'
          ? [{ kind: 'firstPage', bodyDurationMs: 120_000 }]
          : [{ kind: 'firstPage', status: 200 }, { kind: 'laterPage', status: 429, bodyDurationMs: null }],
      })
      expect(diagnostics[1]).toMatchObject({ attempt: 2, timedOut: false })
      expect(fetchFn).toHaveBeenCalledTimes(phase === 'during_request' ? 2 : 3)
    } finally {
      random.mockRestore()
      vi.useRealTimers()
    }
  })


  it('scans both Workday and non-Workday sources when concurrency is one', async () => {
    const workdaySource = EMPLOYER_SOURCE_REGISTRY.find(def => def.verifiedWorking && def.platform === 'workday')
    const greenhouseSource = EMPLOYER_SOURCE_REGISTRY.find(def => def.verifiedWorking && def.platform === 'greenhouse')
    expect(workdaySource).toBeDefined()
    expect(greenhouseSource).toBeDefined()
    if (!workdaySource || !greenhouseSource) throw new Error('Expected verified Workday and Greenhouse fixture sources')

    const completed: string[] = []
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    for (const def of [workdaySource, greenhouseSource]) {
      engine.registerConnector(def.id, {
        sourceInfo: { ...source, id: def.id, name: def.companyName },
        checkHealth: async () => ({ healthy: true, message: 'ok' }),
        fetchListings: async () => {
          completed.push(def.id)
          return { sourceId: def.id, itemsProcessed: 0, validListings: [], errors: [], durationMs: 0 }
        },
        verifyListing: async () => ({ isOpen: true }),
      })
    }

    const report = await engine.runSync({ concurrency: 1 })
    expect(completed).toHaveLength(2)
    expect(report.totalSourcesChecked).toBe(2)
  })

  it('lets a non-Workday ATS source complete while all Workday orchestration slots are waiting', async () => {
    const workdaySources = EMPLOYER_SOURCE_REGISTRY
      .filter(def => def.verifiedWorking && def.platform === 'workday')
      .slice(0, 10)
    const greenhouseSource = EMPLOYER_SOURCE_REGISTRY.find(def => def.verifiedWorking && def.platform === 'greenhouse')
    expect(workdaySources).toHaveLength(10)
    expect(greenhouseSource).toBeDefined()
    if (!greenhouseSource) throw new Error('Expected a verified Greenhouse fixture source')

    let releaseWorkday!: () => void
    const workdayWait = new Promise<void>(resolve => { releaseWorkday = resolve })
    let waitingWorkdaySources = 0
    let greenhouseCompleted = false
    const engine = new DiscoveryEngine()
    engine.clearConnectors()

    for (const def of workdaySources) {
      const sourceInfo = { ...source, id: def.id, name: def.companyName }
      engine.registerConnector(def.id, {
        sourceInfo,
        checkHealth: async () => ({ healthy: true, message: 'ok' }),
        fetchListings: async () => {
          waitingWorkdaySources++
          await workdayWait // Represents a transport request held behind Workday cooldown.
          return {
            sourceId: def.id, itemsProcessed: 0, validListings: [], errors: [], durationMs: 0,
          }
        },
        verifyListing: async () => ({ isOpen: true }),
      })
    }

    const nonWorkdayInfo = { ...source, id: greenhouseSource.id, name: greenhouseSource.companyName }
    engine.registerConnector(greenhouseSource.id, {
      sourceInfo: nonWorkdayInfo,
      checkHealth: async () => ({ healthy: true, message: 'ok' }),
      fetchListings: async () => {
        greenhouseCompleted = true
        return {
          sourceId: greenhouseSource.id, itemsProcessed: 0, validListings: [], errors: [], durationMs: 0,
        }
      },
      verifyListing: async () => ({ isOpen: true }),
    })

    const sync = engine.runSync({ concurrency: 10 })
    try {
      await vi.waitFor(() => expect(greenhouseCompleted).toBe(true))
      expect(waitingWorkdaySources).toBeGreaterThan(0)
      expect(waitingWorkdaySources).toBeLessThanOrEqual(9)
    } finally {
      releaseWorkday()
      await sync
    }
  })


  it('keeps Greenhouse progressing while real Workday connectors wait in the production cooldown queue', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2030-01-01T00:00:00Z'))
    const workdaySources = EMPLOYER_SOURCE_REGISTRY
      .filter(def => def.verifiedWorking && def.platform === 'workday')
      .slice(0, 2)
      .map(def => ({
        ...def,
        workdayConfig: { ...def.workdayConfig!, host: 'worker-isolation-integration-test' },
      }))
    const greenhouseSource = EMPLOYER_SOURCE_REGISTRY.find(def => def.verifiedWorking && def.platform === 'greenhouse')
    expect(workdaySources).toHaveLength(2)
    expect(greenhouseSource).toBeDefined()
    if (!greenhouseSource) throw new Error('Expected a verified Greenhouse fixture source')

    const throttledFetch = vi.fn<typeof fetch>(async () => new Response(null, { status: 429 }))
    const setupConnector = createConnectorForSource(workdaySources[0], throttledFetch)
    await setupConnector.fetchListings()
    expect(throttledFetch).toHaveBeenCalledTimes(1) // Establish a real host cooldown.

    const waitingFetch = vi.fn<typeof fetch>(async () => new Response(null, { status: 429 }))
    const greenhouseFetch = vi.fn<typeof fetch>(async () => Response.json({ jobs: [] }))
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    for (const def of workdaySources) {
      engine.registerConnector(def.id, createConnectorForSource(def, waitingFetch))
    }
    engine.registerConnector(
      greenhouseSource.id,
      createConnectorForSource(greenhouseSource, greenhouseFetch)
    )

    const sync = engine.runSync({ concurrency: 3 })
    try {
      await vi.advanceTimersByTimeAsync(0)
      expect(greenhouseFetch).toHaveBeenCalledTimes(1)
      expect(waitingFetch).not.toHaveBeenCalled() // Both real Workday connectors are still queued behind cooldown.
      await vi.advanceTimersByTimeAsync(1500)
      await sync
      expect(waitingFetch).toHaveBeenCalledTimes(2)
    } finally {
      // Drain cooldown timers and finish queued connector work even if an assertion fails.
      await vi.advanceTimersByTimeAsync(1500)
      await sync
      vi.useRealTimers()
    }
  })

})
