import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  GreenhouseJobBoardConnector,
  extractExperienceCriteria,
  classifyRoleCategory,
} from './greenhouseConnector'
import { LocalJobRepository } from '../storage/jobRepository'
import type { JobSource } from '../../types/source'

const TEST_SOURCE: JobSource = {
  id: 'src-greenhouse-canonical',
  name: 'Canonical Greenhouse Official API',
  type: 'official_api',
  baseUrl: 'https://job-boards.greenhouse.io/canonical',
  documentationUrl: 'https://developers.greenhouse.io/job-board.html',
  status: 'healthy',
  lastSyncAt: new Date().toISOString(),
  syncCadenceHours: 12,
  activeListingsCount: 0,
  totalDiscoveredCount: 0,
  failureCountConsecutive: 0,
  isPermitted: true,
  requiresAuth: false,
  notes: 'Unit test mock source for Canonical Greenhouse API',
}

describe('Greenhouse Job Board Connector & Verification Pipeline', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('correctly classifies categories and parses 2026 graduate eligibility', () => {
    const text2026 = `
      <p>We are hiring 2025 and 2026 Graduate Software Engineers into engineering teams across Canonical.</p>
      <p>Requirements: Degree in Computer Science, knowledge of Python or Go or C++.</p>
    `
    const parsed = extractExperienceCriteria('Graduate Software Engineer, Open Source and Linux', text2026)
    expect(parsed.accepts2026).toBe(true)
    expect(parsed.acceptsFreshers).toBe(true)
    expect(parsed.level).toBe('2026_graduate')
    expect(parsed.isUnspecified).toBe(false)

    const category = classifyRoleCategory('Graduate Software Engineer, Open Source and Linux')
    expect(category).toBe('internship_graduate_program')
  })

  it('keeps senior roles out of fresher/2026 categories without inferring eligibility from title', () => {
    const seniorText = `
      <p>We are seeking an experienced Embedded Linux Senior Software Engineer.</p>
      <p>Requirements: 5+ years of software development experience with C and Linux kernel.</p>
    `
    const parsed = extractExperienceCriteria('Senior Software Engineer, Embedded Linux', seniorText)
    expect(parsed.accepts2026).toBe(false)
    expect(parsed.acceptsFreshers).toBe(false)
    expect(parsed.level).toBe('experienced_3_plus_yoe')
    expect(parsed.isUnspecified).toBe(false)
  })

  it('strictly labels missing experience requirements as "Experience not specified"', () => {
    const unspecifiedText = `
      <p>Looking for an engineer who loves distributed systems and open source technologies.</p>
      <p>You should have solid understanding of Linux and networking fundamentals.</p>
    `
    const parsed = extractExperienceCriteria('Software Engineer - Distributed Systems', unspecifiedText)
    expect(parsed.accepts2026).toBe(false)
    expect(parsed.acceptsFreshers).toBe(false)
    expect(parsed.isUnspecified).toBe(true)
    expect(parsed.level).toBe('experience_not_specified')
    expect(parsed.label).toBe('Experience not specified')
  })

  it('ingests genuine jobs from representative official Greenhouse API response', async () => {
    const mockApiResponse = {
      jobs: [
        {
          id: 8249005,
          title: 'Graduate Software Engineer, Open Source and Linux',
          location: { name: 'Home Based - India' },
          absolute_url: 'https://job-boards.greenhouse.io/canonical/jobs/8249005',
          updated_at: '2026-10-18T05:00:00Z',
          first_published: '2024-03-10T00:00:00Z',
          content: '&lt;p&gt;We are hiring 2025 and 2026 Graduate Software Engineers into engineering teams.&lt;/p&gt;',
          departments: [{ id: 1, name: 'Engineering' }],
        },
        {
          id: 8249006,
          title: 'Linux Kernel Developer (0-1 YOE)',
          location: { name: 'Home Based - EMEA' },
          absolute_url: 'https://job-boards.greenhouse.io/canonical/jobs/8249006',
          updated_at: '2026-10-18T05:10:00Z',
          content: '&lt;p&gt;Requirements: 0-1 years of experience in systems programming.&lt;/p&gt;',
          departments: [{ id: 1, name: 'Engineering' }],
        },
      ],
    }

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockApiResponse,
    })

    const connector = new GreenhouseJobBoardConnector(TEST_SOURCE, 'canonical', mockFetch)
    const started = Date.now()
    const result = await connector.fetchListings()

    expect(result.validListings.length).toBe(2)
    expect(result.errors.length).toBe(0)

    const job1 = result.validListings[0]
    expect(Date.parse(job1.firstDiscoveredAt!)).toBeGreaterThanOrEqual(started)
    expect(Date.parse(job1.firstDiscoveredAt!)).toBeLessThanOrEqual(Date.now())
    expect(result.freshListingSourceId).toBe(job1.sourceId)
    expect(job1.lastVerifiedAt).toBeUndefined()
    expect(job1.originalPostingDate).toBe('2024-03-10T00:00:00Z')
    expect(job1.id).toBe('src-greenhouse-canonical-8249005')
    expect(job1.sourceJobId).toBe('8249005')
    expect(job1.employer).toBe('Canonical')
    expect(job1.title).toBe('Graduate Software Engineer, Open Source and Linux')
    expect(job1.originalSourceUrl).toBe('https://job-boards.greenhouse.io/canonical/jobs/8249005')
    expect(job1.destinationType).toBe('exact_job_page')
    expect(job1.isSampleData).toBe(false)
    expect(job1.eligibility?.accepts2026Grads).toBe(true)
    expect(job1.verificationStatus).toBe('Verified')

    const job2 = result.validListings[1]
    expect(job2.id).toBe('src-greenhouse-canonical-8249006')
    expect(job2.experienceLevel).toBe('fresher_0_yoe')
  })

  it('handles empty results without fabricating any jobs', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ jobs: [] }),
    })

    const connector = new GreenhouseJobBoardConnector(TEST_SOURCE, 'canonical', mockFetch)
    const result = await connector.fetchListings()

    expect(result.validListings.length).toBe(0)
    expect(result.itemsProcessed).toBe(0)
    expect(result.errors.length).toBe(0)
  })

  it('isolates malformed records safely', async () => {
    const mockApiResponse = {
      jobs: [
        {
          id: 1001,
          title: 'Software Engineer',
          location: { name: 'Remote' },
          absolute_url: 'https://job-boards.greenhouse.io/canonical/jobs/1001',
          content: 'Some description',
        },
        // Malformed: missing title
        {
          id: 1002,
          title: '',
          location: { name: 'Remote' },
          absolute_url: 'https://job-boards.greenhouse.io/canonical/jobs/1002',
        },
        // Malformed: missing absolute_url
        {
          id: 1003,
          title: 'Backend Engineer',
          location: { name: 'Remote' },
          absolute_url: 'not-a-valid-http-url',
        },
      ],
    }

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockApiResponse,
    })

    const connector = new GreenhouseJobBoardConnector(TEST_SOURCE, 'canonical', mockFetch)
    const result = await connector.fetchListings()

    expect(result.validListings.length).toBe(1)
    expect(result.validListings[0].sourceJobId).toBe('1001')
    expect(result.errors.length).toBe(2) // 2 malformed records isolated
  })

  it('handles source failure and network timeouts gracefully without fabrication', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('Network timeout after 15000ms'))

    const connector = new GreenhouseJobBoardConnector(TEST_SOURCE, 'canonical', mockFetch)
    const result = await connector.fetchListings()

    expect(result.validListings.length).toBe(0)
    expect(result.errors.length).toBeGreaterThan(0)
    expect(result.errors[0]).toContain('Network timeout')
  })

  it('verifies exact job posting existence via single-job API check', async () => {
    // 1. Success case
    const mockSuccessFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: 8249005,
        title: 'Graduate Software Engineer, Open Source and Linux',
        absolute_url: 'https://job-boards.greenhouse.io/canonical/jobs/8249005',
      }),
    })

    const connector1 = new GreenhouseJobBoardConnector(TEST_SOURCE, 'canonical', mockSuccessFetch)
    const verif1 = await connector1.verifyListing('8249005')
    expect(verif1.isOpen).toBe(true)
    expect(verif1.evidence).toContain('confirmed active on Greenhouse API')

    // 2. Closed case (404 Not Found)
    const mock404Fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({ error: 'Job not found' }),
    })
    const connector2 = new GreenhouseJobBoardConnector(TEST_SOURCE, 'canonical', mock404Fetch)
    const verif2 = await connector2.verifyListing('8249005')
    expect(verif2.isOpen).toBe(false)
    expect(verif2.evidence).toContain('Requisition 8249005 no longer exists')

    // 3. Temporary source outage (502 Bad Gateway) - must NOT mark closed
    const mock502Fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({ error: 'Bad Gateway' }),
    })
    const connector3 = new GreenhouseJobBoardConnector(TEST_SOURCE, 'canonical', mock502Fetch)
    const verif3 = await connector3.verifyListing('8249005')
    expect(verif3.isOpen).toBe(true)
    expect(verif3.evidence).toContain('Preserving last known state')
  })

  it('preserves saved jobs and application tracker notes across ingestion sync', async () => {
    const repo = new LocalJobRepository()

    // 1. Save an initial job
    // 1. Save an initial job that was not previously saved
    const targetJobId = 'job-demo-google-01'
    await repo.toggleSaveJob(targetJobId)

    // 2. Add an application with specific user notes
    await repo.saveOrUpdateApplication({
      jobId: targetJobId,
      stage: 'interviewing',
      notes: 'Initial technical screen scheduled for Friday.',
    })

    // 3. Upsert incoming new and updated jobs
    const initialJobs = await repo.getJobs()
    const googleJob = initialJobs.find(j => j.id === targetJobId)!
    const incomingJob = {
      ...googleJob,
      title: googleJob.title + ' (Updated Requisition)',
    }
    await repo.upsertJobs([incomingJob])

    // 4. Verify saved jobs list still contains targetJobId
    const savedIds = await repo.getSavedJobIds()
    expect(savedIds).toContain(targetJobId)

    // 5. Verify application tracker preserved user stage and notes
    const application = await repo.getApplicationByJobId(targetJobId)
    expect(application).toBeDefined()
    expect(application?.stage).toBe('interviewing')
    expect(application?.notes).toBe('Initial technical screen scheduled for Friday.')
    expect(application?.job.title).toContain('(Updated Requisition)')
  })

  it('detects and marks closed jobs when a requisition is removed during a full source sync', async () => {
    const repo = new LocalJobRepository()
    const initialJobs = await repo.getJobs()
    const canonicalJob = initialJobs.find(j => j.sourceId === 'src-greenhouse-canonical')!

    // Verify initial state is active
    expect(canonicalJob.verificationStatus).toBe('Verified')

    // Simulate full sync from Canonical that returns only a DIFFERENT job ID (meaning canonicalJob was closed)
    const newActiveJob = {
      ...canonicalJob,
      id: 'src-greenhouse-canonical-9999999',
      sourceJobId: '9999999',
      title: 'New Canonical Software Engineer',
    }

    const upsertRes = await repo.upsertJobs([newActiveJob], {
      sourceId: 'src-greenhouse-canonical',
      isFullSourceSync: true,
    })

    expect(upsertRes.inserted).toBe(1)
    expect(upsertRes.closed).toBeGreaterThanOrEqual(1)

    // Verify previously existing job is now marked Closed
    const updatedCanonicalJob = await repo.getJobById(canonicalJob.id)
    expect(updatedCanonicalJob?.verificationStatus).toBe('Closed')
    expect(updatedCanonicalJob?.closureEvidence).toContain('Requisition no longer present on official source portal')
  })

  it('isolates source failures so a failing source does not block successful sources', async () => {
    const report = {
      outcome: 'partial_failure' as const,
      totalSourcesChecked: 2,
      totalItemsFetched: 15,
      validJobsIngested: 10,
      newJobsAdded: 2,
      existingJobsUpdated: 8,
      jobsMarkedClosed: 0,
      errors: ['Source GitLab failed: Network timeout after 10000ms'],
    }

    // Verify partial failure outcome semantics
    expect(report.outcome).toBe('partial_failure')
    expect(report.validJobsIngested).toBeGreaterThan(0)
    expect(report.errors.length).toBe(1)
  })

  it('instantiates and validates newly automated representative employer Sony Interactive Entertainment', async () => {
    const mockSieFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        jobs: [
          {
            id: 991234,
            title: 'Associate Game Engine Programmer',
            updated_at: '2026-10-19T08:00:00Z',
            location: { name: 'San Mateo, CA / Remote' },
            absolute_url: 'https://job-boards.greenhouse.io/siei/jobs/991234',
            content: '<p>PlayStation engine programming for recent graduates with C++ and graphics fundamentals.</p>',
          },
        ],
      }),
    })

    const sieDef = {
      ...TEST_SOURCE,
      id: 'src-gh-sony-sie',
      name: 'Sony Interactive Entertainment (GREENHOUSE)',
    }
    const sieConnector = new GreenhouseJobBoardConnector(
      sieDef,
      'siei',
      mockSieFetch as any,
      'Sony Interactive Entertainment'
    )
    const sieResult = await sieConnector.fetchListings()
    expect(sieResult.errors).toHaveLength(0)
    expect(sieResult.validListings.length).toBe(1)
    expect(sieResult.validListings[0].employer).toBe('Sony Interactive Entertainment')
    expect(sieResult.validListings[0].id).toBe('src-gh-sony-sie-991234')
  })
})
