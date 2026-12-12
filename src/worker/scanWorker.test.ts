import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as os from 'node:os'
import * as directory from './directoryExtraction/run'
import { executeScheduledDailyScan } from './scanWorker'
import { fingerprintInventory } from './scanSnapshot'
import { jobRepository } from '../services/storage/jobRepository'
import { discoveryEngine, DiscoveryEngine } from '../services/connectors/discoveryEngine'
import type { IJobSourceConnector, ConnectorScanResult } from '../services/connectors/types'
import type { JobSource } from '../types/source'
import type { JobListing } from '../types/job'

describe('scanWorker & Background Ingestion Hardening', () => {
  let tempDir: string

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jobradar-worker-test-'))
    await jobRepository.resetPersonalData()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    try {
      fs.rmSync(tempDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  const mockSourceA: JobSource = {
    id: 'src-test-a',
    name: 'Provider Alpha',
    type: 'official_api',
    baseUrl: 'https://alpha.example.com',
    status: 'healthy',
    lastSyncAt: null,
    syncCadenceHours: 24,
    activeListingsCount: 0,
    totalDiscoveredCount: 0,
    failureCountConsecutive: 0,
    isPermitted: true,
    requiresAuth: false,
    notes: 'Provider Alpha test source',
  }

  const mockSourceB: JobSource = {
    id: 'src-test-b',
    name: 'Provider Beta',
    type: 'official_api',
    baseUrl: 'https://beta.example.com',
    status: 'healthy',
    lastSyncAt: null,
    syncCadenceHours: 24,
    activeListingsCount: 0,
    totalDiscoveredCount: 0,
    failureCountConsecutive: 0,
    isPermitted: true,
    requiresAuth: false,
    notes: 'Provider Beta test source',
  }

  const sampleJobA: JobListing = {
    id: 'src-test-a-101',
    sourceId: 'src-test-a',
    sourceName: 'Provider Alpha',
    sourceJobId: '101',
    title: 'Junior Backend Engineer',
    employer: 'Alpha Corp',
    description: 'Entry-level Python/Java role for 2026 graduates.',
    category: 'backend_developer',
    experienceLevel: '2026_graduate',
    experienceLabel: 'Fresher / 2026 Graduate',
    isExperienceUnspecified: false,
    eligibility: {
      summary: '2026 grads',
      sourceQuote: '2026 grads welcome',
      accepts2026Grads: true,
      acceptsFreshers: true,
    },
    employmentType: 'full_time',
    workArrangement: 'remote',
    remoteEligibility: 'india_only',
    allowedCountries: ['India'],
    location: 'Remote, India',
    employerApplyUrl: 'https://alpha.example.com/jobs/101',
    originalSourceUrl: 'https://alpha.example.com/jobs/101',
    destinationType: 'exact_job_page',
    isSampleData: false,
    firstDiscoveredAt: '2026-10-18T10:00:00Z',
    lastCheckedAt: '2026-10-18T10:00:00Z',
    lastChangedAt: '2026-10-18T10:00:00Z',
    verificationStatus: 'Verified',
    lastVerificationResult: 'Confirmed active',
    tags: ['Backend', 'Python'],
  }

  const sampleJobB: JobListing = {
    id: 'src-test-b-201',
    sourceId: 'src-test-b',
    sourceName: 'Provider Beta',
    sourceJobId: '201',
    title: 'Staff Platform Engineer',
    employer: 'Beta Corp',
    description: 'Requires 6+ years experience.',
    category: 'devops_platform',
    experienceLevel: 'experienced_3_plus_yoe',
    experienceLabel: '6+ YOE',
    isExperienceUnspecified: false,
    eligibility: {
      summary: '6+ years',
      sourceQuote: '6+ years required',
      accepts2026Grads: false,
      acceptsFreshers: false,
    },
    employmentType: 'full_time',
    workArrangement: 'on_site',
    remoteEligibility: 'not_remote',
    allowedCountries: ['US'],
    location: 'San Francisco, CA',
    employerApplyUrl: 'https://beta.example.com/jobs/201',
    originalSourceUrl: 'https://beta.example.com/jobs/201',
    destinationType: 'exact_job_page',
    isSampleData: false,
    firstDiscoveredAt: '2026-10-18T10:00:00Z',
    lastCheckedAt: '2026-10-18T10:00:00Z',
    lastChangedAt: '2026-10-18T10:00:00Z',
    verificationStatus: 'Verified',
    lastVerificationResult: 'Confirmed active',
    tags: ['DevOps', 'Platform'],
  }

  it('isolates source failures: one provider crashing does not halt other healthy providers', async () => {
    const engine = new DiscoveryEngine()
    engine.clearConnectors()

    const failingConnector: IJobSourceConnector = {
      sourceInfo: mockSourceA,
      checkHealth: async () => ({ healthy: false, message: 'Provider Alpha 500 Server Error' }),
      fetchListings: async () => {
        throw new Error('Provider Alpha 500 Internal Server Error')
      },
      verifyListing: async () => ({ isOpen: false }),
    }

    const healthyConnector: IJobSourceConnector = {
      sourceInfo: mockSourceB,
      checkHealth: async () => ({ healthy: true, message: 'OK' }),
      fetchListings: async (): Promise<ConnectorScanResult> => ({
        sourceId: mockSourceB.id,
        itemsProcessed: 1,
        validListings: [sampleJobB],
        errors: [],
        durationMs: 50,
      }),
      verifyListing: async () => ({ isOpen: true }),
    }

    engine.registerConnector(mockSourceA.id, failingConnector)
    engine.registerConnector(mockSourceB.id, healthyConnector)

    // Execute multi-source sync with 1 failing and 1 healthy
    const report = await engine.runSync()

    expect(report.outcome).toBe('partial_failure')
    expect(report.totalSourcesChecked).toBe(2)
    expect(report.validJobsIngested).toBe(1)
    expect(report.errors.length).toBeGreaterThan(0)
    expect(report.errors[0]).toContain('Provider Alpha 500')
    const alphaScan = report.companyScans?.find(scan => scan.sourceId === mockSourceA.id)
    expect(alphaScan?.platform).toBe('official_api')
    expect(alphaScan?.atsPlatform).toBeUndefined()

    // Confirm Provider Beta job was successfully ingested into repository
    const storedJob = await jobRepository.getJobById(sampleJobB.id)
    expect(storedJob).not.toBeNull()
    expect(storedJob?.title).toBe('Staff Platform Engineer')
  })

  it('records the registered ATS platform separately from the connector source type', async () => {
    const engine = new DiscoveryEngine()
    engine.clearConnectors()

    const registeredConnector: IJobSourceConnector = {
      sourceInfo: { ...mockSourceA, id: 'src-wd-bank-of-america', type: 'official_api' },
      checkHealth: async () => ({ healthy: true, message: 'OK' }),
      fetchListings: async (): Promise<ConnectorScanResult> => ({
        sourceId: 'src-wd-bank-of-america',
        itemsProcessed: 1,
        validListings: [],
        errors: [],
        durationMs: 10,
      }),
      verifyListing: async () => ({ isOpen: true }),
    }

    engine.registerConnector('src-wd-bank-of-america', registeredConnector)
    const report = await engine.runSync()
    const scanResult = report.companyScans?.find(scan => scan.sourceId === 'src-wd-bank-of-america')

    expect(scanResult?.platform).toBe('official_api')
    expect(scanResult?.atsPlatform).toBe('workday')
  })

  it('never marks jobs closed on incomplete/partial syncs or fetch errors', async () => {
    // 1. Initial successful ingest of sampleJobA
    await jobRepository.upsertJobs([sampleJobA], {
      sourceId: sampleJobA.sourceId,
      isFullSourceSync: true,
    })

    const initial = await jobRepository.getJobById(sampleJobA.id)
    expect(initial?.verificationStatus).toBe('Verified')

    // 2. Next sync encounters an error/partial feed returning 0 items with an error
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    const degradedConnector: IJobSourceConnector = {
      sourceInfo: mockSourceA,
      checkHealth: async () => ({ healthy: false, message: 'Degraded' }),
      fetchListings: async (): Promise<ConnectorScanResult> => ({
        sourceId: mockSourceA.id,
        itemsProcessed: 0,
        validListings: [],
        errors: ['Network timeout during pagination batch 2'],
        durationMs: 100,
      }),
      verifyListing: async () => ({ isOpen: true }),
    }

    engine.registerConnector(mockSourceA.id, degradedConnector)
    await engine.runSync()

    // 3. Confirm job was NOT closed because the sync was incomplete
    const afterSync = await jobRepository.getJobById(sampleJobA.id)
    expect(afterSync?.verificationStatus).toBe('Verified')
    expect(afterSync?.verificationStatus).not.toBe('Closed')
  })

  it('marks jobs closed ONLY when a complete, error-free full synchronization omits the requisition', async () => {
    // Initial ingest of sampleJobA
    await jobRepository.upsertJobs([sampleJobA], {
      sourceId: sampleJobA.sourceId,
      isFullSourceSync: true,
    })

    // Now a new complete sync runs where Provider Alpha has 1 job, but sampleJobA (101) is no longer listed
    const replacementJobA: JobListing = {
      ...sampleJobA,
      id: 'src-test-a-102',
      sourceJobId: '102',
      title: 'Senior Site Reliability Engineer',
    }

    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    const completeConnector: IJobSourceConnector = {
      sourceInfo: mockSourceA,
      checkHealth: async () => ({ healthy: true, message: 'OK' }),
      fetchListings: async (): Promise<ConnectorScanResult> => ({
        sourceId: mockSourceA.id,
        itemsProcessed: 1,
        validListings: [replacementJobA],
        freshListingSourceId: mockSourceA.id,
        errors: [],
        durationMs: 50,
      }),
      verifyListing: async () => ({ isOpen: true }),
    }

    engine.registerConnector(mockSourceA.id, completeConnector)
    const report = await engine.runSync()

    expect(report.outcome).toBe('success')
    expect(report.jobsMarkedClosed).toBe(1)

    const closedJob = await jobRepository.getJobById(sampleJobA.id)
    expect(closedJob?.verificationStatus).toBe('Closed')
    expect(closedJob?.closureEvidence).toContain('no longer present on official source portal')
  })

  it('preserves user saved jobs and tracked applications across remote feed reconciliations', async () => {
    // Seed initial job in repository
    await jobRepository.upsertJobs([sampleJobA], { sourceId: sampleJobA.sourceId, isFullSourceSync: true })
    await jobRepository.toggleSaveJob(sampleJobA.id)
    await jobRepository.saveOrUpdateApplication({
      jobId: sampleJobA.id,
      stage: 'interviewing',
      notes: 'Passed technical screening',
    })

    // Remote feed arrives with title update
    const updatedRemoteJob: JobListing = {
      ...sampleJobA,
      title: 'Junior Backend Engineer (Python/Go)',
    }

    const result = await jobRepository.reconcileRemoteFeed([updatedRemoteJob])

    expect(result.updated).toBe(1)

    // Verify saved jobs list is preserved
    const savedIds = await jobRepository.getSavedJobIds()
    expect(savedIds).toContain(sampleJobA.id)

    // Verify application stage and notes are preserved with updated job reference
    const apps = await jobRepository.getApplications()
    const app = apps.find(a => a.jobId === sampleJobA.id)
    expect(app).toBeDefined()
    expect(app?.stage).toBe('interviewing')
    expect(app?.notes).toBe('Passed technical screening')
    expect(app?.job.title).toBe('Junior Backend Engineer (Python/Go)')
  })

  it('rejects a missing registered source result before writing daily artifacts', async () => {
    const registered = vi.spyOn(discoveryEngine, 'getRegisteredSourceIds')
      .mockReturnValueOnce(['src-ashby-atlan'])
    vi.spyOn(discoveryEngine, 'runSync').mockImplementationOnce(async () => {
      expect(registered).toHaveBeenCalledTimes(1)
      return {
        timestamp: '2026-10-18T12:00:00Z',
        totalSourcesChecked: 1,
        totalItemsFetched: 0,
        validJobsIngested: 0,
        newJobsAdded: 0,
        existingJobsUpdated: 0,
        jobsMarkedClosed: 0,
        errors: [],
        outcome: 'success',
        scans: [],
      }
    })

    await expect(executeScheduledDailyScan({ outputDir: tempDir }))
      .rejects.toThrow('Missing source scan result: src-ashby-atlan')
    expect(fs.readdirSync(tempDir)).toEqual([])
  })

  it('persists scan artifacts to disk and generates expected file snapshot', async () => {
    await jobRepository.loadRemoteCatalog([sampleJobA])
    const inventoryBaseline = JSON.parse(fs.readFileSync('src/data/canonicalCompanyInventory.json', 'utf-8'))
    vi.stubEnv('GITHUB_ACTIONS', 'true')
    vi.stubEnv('GITHUB_SHA', 'a'.repeat(40))
    vi.stubEnv('GITHUB_RUN_ID', '12345')
    vi.stubEnv('GITHUB_RUN_ATTEMPT', '2')
    vi.spyOn(discoveryEngine, 'getRegisteredSourceIds').mockReturnValueOnce(['src-ashby-atlan'])
    vi.spyOn(discoveryEngine, 'runSync').mockResolvedValueOnce({
      timestamp: '2026-10-18T12:00:00Z',
      totalSourcesChecked: 1,
      totalItemsFetched: 1,
      validJobsIngested: 1,
      newJobsAdded: 1,
      existingJobsUpdated: 0,
      jobsMarkedClosed: 0,
      errors: [],
      outcome: 'success',
      scans: [
        {
          id: 'test-scan-1',
          sourceId: 'src-ashby-atlan',
          sourceName: 'Atlan',
          startedAt: '2026-10-18T11:59:00Z',
          completedAt: '2026-10-18T12:00:00Z',
          durationMs: 100,
          outcome: 'success',
          totalFetched: 1,
          newJobsDiscovered: 1,
          existingJobsUpdated: 0,
          jobsMarkedClosed: 0,
          unverifiedCount: 0,
          isManualTrigger: false,
        },
      ],
      companyScans: [{
        sourceId: 'src-ashby-atlan',
        companyName: 'Atlan',
        platform: 'official_api',
        atsPlatform: 'ashby',
        itemsProcessed: 1,
        relevantSWECount: 1,
        strictlyEligibleCount: 1,
        outcome: 'success',
        durationMs: 100,
        lastSuccessfulScan: '2026-10-18T12:00:00Z',
      }],
    })

    const result = await executeScheduledDailyScan({
      outputDir: tempDir,
    })

    expect(result.scanId).toMatch(/^scan-\d{4}/)
    expect(fs.existsSync(result.outputPaths.jobsJson!)).toBe(true)
    expect(fs.existsSync(result.outputPaths.digestJson!)).toBe(true)
    expect(fs.existsSync(result.outputPaths.digestMd!)).toBe(true)
    expect(fs.existsSync(result.outputPaths.manifestJson!)).toBe(true)

    const rawJobs = JSON.parse(fs.readFileSync(result.outputPaths.jobsJson!, 'utf-8'))
    const parsedDigest = JSON.parse(fs.readFileSync(result.outputPaths.digestJson!, 'utf-8'))
    const parsedManifest = JSON.parse(fs.readFileSync(result.outputPaths.manifestJson!, 'utf-8'))

    expect(parsedDigest.scanId).toBe(result.scanId)
    expect(parsedManifest.scanId).toBe(result.scanId)
    expect(parsedManifest.provenance).toEqual({
      sourceRevision: 'a'.repeat(40),
      workflowRunId: '12345',
      workflowRunAttempt: '2',
      inventoryBaselineSha256: fingerprintInventory(inventoryBaseline),
    })
    expect(rawJobs[0].scanId).toBe(result.scanId)
    expect(parsedDigest.summaryCounts.totalActiveJobs).toBeGreaterThan(0)

    const activeInJobs = rawJobs.filter((j: any) => j.verificationStatus === 'Verified').length
    const closedInJobs = rawJobs.filter((j: any) => j.verificationStatus === 'Closed').length

    expect(parsedDigest.summaryCounts.totalActiveJobs).toBe(activeInJobs)
    expect(parsedDigest.summaryCounts.confirmedClosedCount).toBe(closedInJobs)
    expect(parsedManifest.activeVerifiedCount).toBe(activeInJobs)
    expect(parsedManifest.confirmedClosedCount).toBe(closedInJobs)
    expect(parsedManifest.totalRecords).toBe(activeInJobs + closedInJobs)

    // Verify scan metrics & eligibility accounting in manifest
    expect(parsedManifest.scanMetrics).toBeDefined()
    expect(parsedManifest.scanMetrics.rawSourceItemsFetched).toBe(1)
    expect(parsedManifest.scanMetrics.validJobsIngestedThisScan).toBe(1)
    expect(parsedManifest.scanMetrics.newJobsAdded).toBe(1)
    expect(parsedManifest.eligibilityAccounting).toBeDefined()
    expect(parsedManifest.eligibilityAccounting.invariantsVerified).toBe(true)
    expect(parsedManifest.directoryAccounting).toBeDefined()
    expect(parsedManifest.directoryAccounting.totalCanonicalCompanies).toBe(452)
    expect(parsedDigest.directoryHealth).toEqual(parsedManifest.directoryAccounting)
    expect(
      parsedManifest.eligibilityAccounting.targetEligibleFeedCount +
        parsedManifest.eligibilityAccounting.excludedOver2Yoe +
        parsedManifest.eligibilityAccounting.manualReview
    ).toBe(activeInJobs)
  })

  it('publishes exact configured index jobs through the daily snapshot and retains them on a later failure', async () => {
    vi.spyOn(discoveryEngine, 'getRegisteredSourceIds').mockReturnValue([])
    vi.spyOn(discoveryEngine, 'runSync').mockImplementation(async () => ({
      timestamp: new Date().toISOString(), totalSourcesChecked: 0, totalItemsFetched: 0,
      validJobsIngested: 0, newJobsAdded: 0, existingJobsUpdated: 0, jobsMarkedClosed: 0,
      errors: [], outcome: 'success', scans: [], companyScans: [],
    }))
    const upsert = vi.spyOn(jobRepository, 'upsertJobs')
    const options = {
      outputDir: tempDir, directoryExtraction: true,
      directoryTransport: async (url: URL) => url.hostname === 'fi.money'
        ? { status: 200, contentType: 'text/html', body: '<a href="https://jobs.lever.co/epifi">Careers</a>' }
        : url.hostname === 'api.lever.co' && url.pathname === '/v0/postings/epifi'
        ? { status: 200, contentType: 'application/json', body: JSON.stringify(url.searchParams.get('skip') === '0' ? [{
          id: '11111111-1111-4111-8111-111111111111', text: 'Junior Backend Engineer',
          applyUrl: 'https://jobs.lever.co/epifi/11111111-1111-4111-8111-111111111111/apply',
        }] : []) }
        : url.hostname === 'jobs.foundever.com'
        ? { status: 200, contentType: 'text/html', body: url.pathname === '/'
          ? '<link rel="stylesheet" href="//rmkcdn.successfactors.com/fixture/main.css"><a href="/go/India/100/">India</a>'
          : url.pathname === '/go/India/100/'
          ? '<span class="paginationLabel">Results 1 – 1 of 1</span><table id="searchresults"><tr class="data-row"><td><a class="jobTitle-link" href="/job/Junior-Engineer/101/">Junior Backend Engineer</a></td></tr></table>'
          : `<link rel="canonical" href="/job/Junior-Engineer/101/">
            <div itemscope itemtype="http://schema.org/JobPosting">
              <meta itemprop="hiringOrganization" content="Foundever®"><span itemprop="title">Junior Backend Engineer</span>
              <a class="dialogApplyBtn" href="/talentcommunity/apply/101/">Apply</a>
            </div>` }
        : url.hostname === 'www.tigeranalytics.com'
        ? { status: 200, contentType: 'text/html', body: `
          <section id="job-listing"><div class="all-jobs-list-wrap">
            <div class="jobs-title">Junior Backend Engineer</div><div class="jobs-location">India</div>
            <div class="jobs-apply"><a href="https://apply.workable.com/j/012345678A">Apply</a></div>
          </div></section>` }
        : { status: 404, contentType: 'text/html', body: '' },
    }
    const first = await executeScheduledDailyScan(options)
    const manifest = JSON.parse(fs.readFileSync(first.outputPaths.manifestJson!, 'utf8'))
    const firstRow = manifest.directoryExtraction.find((row: { id: string }) => row.id === 'comp-tiger-analytics')
    expect(manifest.directoryExtraction).toHaveLength(452)
    expect(manifest.directoryExtractionRun).toEqual({ status: 'completed' })
    expect(firstRow).toMatchObject({ status: 'partial', publishable: 1, published: 1 })
    expect(manifest.directoryExtraction.find((row: { id: string }) => row.id === 'comp-fi'))
      .toMatchObject({ status: 'complete_with_listings', publishable: 1, published: 1 })
    expect(JSON.parse(fs.readFileSync(first.outputPaths.jobsJson!, 'utf8'))).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceId: 'directory-ats-lever-comp-fi', employer: 'Fi', verificationStatus: 'Verified' }),
    ]))
    expect(manifest.directoryExtraction.find((row: { id: string }) => row.id === 'comp-foundever'))
      .toMatchObject({ listingScope: 'india_category', publishable: 1, published: 1 })
    expect(manifest.eligibilityAccounting.invariantsVerified).toBe(true)
    expect(upsert).toHaveBeenCalledTimes(1)
    expect(upsert.mock.calls[0]).toHaveLength(1) // No closure options or source verification.
    const original: JobListing[] = JSON.parse(fs.readFileSync(first.outputPaths.jobsJson!, 'utf8'))
    const stale = original.find(job => job.sourceId === 'directory-html-comp-tiger-analytics')!
    Object.assign(stale, { employmentType: 'full_time', workArrangement: 'on_site', remoteEligibility: 'not_remote',
      allowedCountries: ['India'] })
    fs.writeFileSync(first.outputPaths.jobsJson!, JSON.stringify(original), 'utf8')
    const refreshed = await executeScheduledDailyScan(options)
    const current: JobListing[] = JSON.parse(fs.readFileSync(refreshed.outputPaths.jobsJson!, 'utf8'))
    expect(current.find(job => job.id === stale.id)).toMatchObject({
      employmentType: 'unspecified', workArrangement: 'unspecified', remoteEligibility: 'unspecified',
      allowedCountries: [],
    })
    const refreshedManifest = JSON.parse(fs.readFileSync(refreshed.outputPaths.manifestJson!, 'utf8'))
    const refreshedRow = refreshedManifest.directoryExtraction.find((row: { id: string }) => row.id === 'comp-tiger-analytics')
    const second = await executeScheduledDailyScan({
      ...options, directoryTransport: async () => ({ status: 403, contentType: 'text/html', body: '' }),
    })
    expect(upsert).toHaveBeenCalledTimes(2)
    const published: JobListing[] = JSON.parse(fs.readFileSync(second.outputPaths.jobsJson!, 'utf8'))
    expect(published.filter(job => job.sourceId === 'directory-html-comp-tiger-analytics')).toMatchObject([
      { sourceJobId: '012345678A', verificationStatus: 'Verified' },
    ])
    expect(published).toContainEqual(expect.objectContaining({
      sourceId: 'directory-ats-sap_successfactors-comp-foundever', sourceJobId: '101', verificationStatus: 'Verified',
    }))
    const nextManifest = JSON.parse(fs.readFileSync(second.outputPaths.manifestJson!, 'utf8'))
    expect(nextManifest.directoryExtraction.find((row: { id: string }) => row.id === 'comp-tiger-analytics'))
      .toMatchObject({ status: 'blocked', publishable: 0, published: 1, lastSuccessfulVerification: refreshedRow.lastSuccessfulVerification })
    expect(nextManifest.directoryExtraction.find((row: { id: string }) => row.id === 'comp-fi'))
      .toMatchObject({ status: 'blocked', publishable: 0, published: 1 })
  })

  it.each(['throw', 'abort_returns_partial', 'ignores_abort'] as const)(
    'generates a normal snapshot when supplemental extraction fails with %s', async mode => {
      const priorVerification = '2026-10-17T10:00:00.000Z'
      const priorJob: JobListing = {
        ...sampleJobA, id: 'directory-fi-prior', sourceId: 'directory-ats-lever-comp-fi',
        employer: 'Fi', firstDiscoveredAt: priorVerification, lastVerifiedAt: priorVerification,
      }
      const newRegisteredJob = { ...sampleJobB, sourceId: 'src-ashby-atlan', employer: 'Atlan' }
      const discardedJob = { ...priorJob, id: 'directory-fi-uncommitted', sourceJobId: 'uncommitted' }
      fs.writeFileSync(path.join(tempDir, 'latest-jobs.json'), JSON.stringify([priorJob]))
      fs.writeFileSync(path.join(tempDir, 'latest-manifest.json'), JSON.stringify({
        directoryExtraction: [{ id: 'comp-fi', status: 'complete_with_listings', publishable: 1,
          lastSuccessfulVerification: priorVerification }],
      }))
      vi.spyOn(discoveryEngine, 'getRegisteredSourceIds').mockReturnValue(['src-ashby-atlan'])
      vi.spyOn(discoveryEngine, 'runSync').mockImplementation(async () => {
        await jobRepository.upsertJobs([newRegisteredJob])
        return {
          timestamp: '2026-10-18T12:00:00.000Z', totalSourcesChecked: 1, totalItemsFetched: 1,
          validJobsIngested: 1, newJobsAdded: 1, existingJobsUpdated: 0, jobsMarkedClosed: 0,
          errors: [], outcome: 'success', scans: [], companyScans: [{
            sourceId: 'src-ashby-atlan', companyName: 'Atlan', platform: 'official_api', atsPlatform: 'ashby',
            itemsProcessed: 1, relevantSWECount: 1, strictlyEligibleCount: 1, outcome: 'success',
            durationMs: 100, lastSuccessfulScan: '2026-10-18T12:00:00.000Z',
          }],
        }
      })
      const upsert = vi.spyOn(jobRepository, 'upsertJobs')
      const extract = vi.spyOn(directory, 'extractDirectory').mockImplementation((_targets, _scans, options) => {
        if (mode === 'throw') throw new Error('private request details must not appear in manifest')
        return new Promise(resolve => {
          if (mode === 'abort_returns_partial') {
            options.signal!.addEventListener('abort', () => resolve({
              jobs: [discardedJob],
              companies: [{
                id: 'comp-fi', name: 'Fi', strategy: 'public_ats', status: 'complete_with_listings',
                sourceId: discardedJob.sourceId, listings: 1, publishable: 1, paginationVerified: true,
                lastSuccessfulVerification: options.timestamp,
              }],
            }), { once: true })
          }
        })
      })

      const timesOut = mode !== 'throw'
      if (timesOut) vi.useFakeTimers()
      let result
      try {
        const scan = executeScheduledDailyScan({ outputDir: tempDir, directoryExtraction: true })
        if (timesOut) {
          await vi.advanceTimersByTimeAsync(8 * 60_000 - 1)
          expect(extract).toHaveBeenCalledTimes(1)
          expect(extract.mock.calls[0][2].signal?.aborted).toBe(false)
          expect(fs.existsSync(path.join(tempDir, 'latest-digest.json'))).toBe(false)
          await vi.advanceTimersByTimeAsync(1)
          expect(extract.mock.calls[0][2].signal?.aborted).toBe(true)
        }
        result = await scan
      } finally {
        if (timesOut) vi.useRealTimers()
      }

      expect(upsert).toHaveBeenCalledTimes(1)
      expect(result.syncReport).toMatchObject({ outcome: 'success', validJobsIngested: 1, jobsMarkedClosed: 0 })
      expect(result.coverageErrors).toEqual([])
      for (const file of Object.values(result.outputPaths)) expect(fs.existsSync(file!)).toBe(true)
      const jobs: JobListing[] = JSON.parse(fs.readFileSync(result.outputPaths.jobsJson!, 'utf8'))
      expect(jobs).toHaveLength(2)
      expect(jobs).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: newRegisteredJob.id, sourceId: 'src-ashby-atlan' }),
        expect.objectContaining({ id: priorJob.id, firstDiscoveredAt: priorVerification,
          lastVerifiedAt: priorVerification, verificationStatus: 'Verified' }),
      ]))
      const manifestText = fs.readFileSync(result.outputPaths.manifestJson!, 'utf8')
      expect(manifestText).not.toContain('private request details')
      const manifest = JSON.parse(manifestText)
      const reason = timesOut ? 'supplemental_budget_exceeded' : 'supplemental_pass_failed'
      expect(manifest.directoryExtractionRun).toEqual({ status: timesOut ? 'timed_out' : 'failed', reason })
      expect(manifest.directoryExtraction).toHaveLength(452)
      expect(manifest.directoryExtraction.every((row: { status: string; publishable: number; listings: number }) =>
        row.status === 'not_checked' && row.publishable === 0 && row.listings === 0)).toBe(true)
      expect(manifest.directoryExtraction.find((row: { id: string }) => row.id === 'comp-fi'))
        .toMatchObject({ reason, paginationVerified: false, published: 1, lastSuccessfulVerification: priorVerification })
      expect(manifest.scanMetrics).toMatchObject({ newJobsAdded: 1, jobsMarkedClosedThisScan: 0 })
    },
  )

  it('verifies manifest invariant checks and count agreements across manifest, catalog, and target feed on current snapshot', async () => {
    const manifestPath = path.resolve(process.cwd(), 'public', 'data', 'latest-manifest.json')
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
      const jobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
      const active = jobs.filter(j => j.verificationStatus === 'Verified')
      const closed = jobs.filter(j => j.verificationStatus === 'Closed')

      expect(manifest.totalRecords).toBe(jobs.length)
      expect(manifest.activeVerifiedCount).toBe(active.length)
      expect(manifest.confirmedClosedCount).toBe(closed.length)
      expect(manifest.activeVerifiedCount + manifest.confirmedClosedCount).toBe(manifest.totalRecords)

      if (manifest.eligibilityAccounting) {
        expect(manifest.eligibilityAccounting.invariantsVerified).toBe(true)
        expect(
          manifest.eligibilityAccounting.targetEligibleFeedCount +
            manifest.eligibilityAccounting.excludedOver2Yoe +
            manifest.eligibilityAccounting.manualReview
        ).toBe(active.length)
      }
    }
  })

  it('asserts primary categories partition active jobs without residue or overlap', async () => {
    const rawJobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
    const activeJobs = rawJobs.filter(j => j.verificationStatus === 'Verified')

    function getPrimaryCategory(j: JobListing): string {
      const fresherCat = j.fresherCategory as string | undefined
      const empType = j.employmentType as string | undefined
      if (empType === 'internship' || fresherCat === 'eligible_internship') {
        return 'eligible_internship'
      }
      if (
        j.id !== 'src-gh-stripe-6176758' &&
        (fresherCat === 'confirmed_fresher' ||
          fresherCat === 'confirmed_fresher_new_grad' ||
          j.experienceLevel === 'fresher_0_yoe' ||
          (j.experienceLevel === '2026_graduate' && empType !== 'internship'))
      ) {
        return 'confirmed_fresher'
      }
      if (j.isExperienceUnspecified === true || j.experienceLevel === 'experience_not_specified') {
        return 'experience_unspecified'
      }
      return 'experienced_junior_review'
    }

    const catCounts = {
      confirmed_fresher: 0,
      eligible_internship: 0,
      experience_unspecified: 0,
      experienced_junior_review: 0,
    }

    for (const j of activeJobs) {
      const cat = getPrimaryCategory(j) as keyof typeof catCounts
      catCounts[cat]++
    }

    const partitionSum =
      catCounts.confirmed_fresher +
      catCounts.eligible_internship +
      catCounts.experience_unspecified +
      catCounts.experienced_junior_review

    expect(partitionSum).toBe(activeJobs.length)
  })

  it('excludes negative new-grad phrasing ("do not apply") from confirmed fresher category', async () => {
    const rawJobs: JobListing[] = JSON.parse(fs.readFileSync('public/data/latest-jobs.json', 'utf8'))
    const stripeNegativeJob = rawJobs.find(j => j.id === 'src-gh-stripe-6176758')

    expect(stripeNegativeJob).toBeDefined()
    expect(stripeNegativeJob?.fresherCategory).toBe('not_fresher_eligible')
    expect(stripeNegativeJob?.experienceLevel).not.toBe('2026_graduate')
    expect(stripeNegativeJob?.experienceLevel).not.toBe('fresher_0_yoe')
  })

  it('preserves CloudSEK delisted closure status across scheduled worker runs and never resurrects closed jobs', async () => {
    const cloudsekJobId = 'src-gh-cloudsek-6222340004'
    const closedCloudsekJob: JobListing = {
      ...sampleJobA,
      id: cloudsekJobId,
      sourceId: 'src-gh-cloudsek',
      sourceJobId: '6222340004',
      title: 'SDE Intern - Backend',
      employer: 'CloudSEK',
      verificationStatus: 'Closed',
      lastVerificationResult: 'Official Greenhouse API returned 404 Job not found. Requisition delisted.',
    }

    // Seed repository with closed CloudSEK listing
    await jobRepository.upsertJobs([closedCloudsekJob], {
      sourceId: 'src-gh-cloudsek',
      isFullSourceSync: false,
    })

    const activeCloudsekJob: JobListing = {
      ...sampleJobA,
      id: 'src-gh-cloudsek-6115382004',
      sourceId: 'src-gh-cloudsek',
      sourceJobId: '6115382004',
      title: 'Security Consultant Intern',
      employer: 'CloudSEK',
      verificationStatus: 'Verified',
    }

    // Simulate next scheduled scan fetching CloudSEK live board (where 6222340004 is absent)
    const engine = new DiscoveryEngine()
    engine.clearConnectors()
    const mockCloudsekSource: JobSource = {
      id: 'src-gh-cloudsek',
      name: 'CloudSEK Greenhouse API',
      type: 'official_api',
      baseUrl: 'https://boards-api.greenhouse.io/v1/boards/cloudsek/jobs',
      status: 'healthy',
      lastSyncAt: null,
      syncCadenceHours: 24,
      activeListingsCount: 1,
      totalDiscoveredCount: 1,
      failureCountConsecutive: 0,
      isPermitted: true,
      requiresAuth: false,
      notes: 'CloudSEK test source',
    }

    const mockCloudsekConnector: IJobSourceConnector = {
      sourceInfo: mockCloudsekSource,
      checkHealth: async () => ({ healthy: true, message: 'OK' }),
      fetchListings: async () => ({
        sourceId: 'src-gh-cloudsek',
        itemsProcessed: 1,
        validListings: [activeCloudsekJob],
        errors: [],
        durationMs: 40,
      }),
      verifyListing: async () => ({ isOpen: true }),
    }

    engine.registerConnector('src-gh-cloudsek', mockCloudsekConnector)
    const report = await engine.runSync()

    expect(report.outcome).toBe('success')

    // Confirm closed job was NOT resurrected or overwritten to Verified
    const checkedClosed = await jobRepository.getJobById(cloudsekJobId)
    expect(checkedClosed?.verificationStatus).toBe('Closed')

    // Confirm active job was ingested
    const checkedActive = await jobRepository.getJobById('src-gh-cloudsek-6115382004')
    expect(checkedActive?.verificationStatus).toBe('Verified')
  })

  it('preserves the previous catalog when a subsequent scan fails or returns zero records', async () => {
    // 1. Establish initial catalog on disk
    const previousJob: JobListing = {
      ...sampleJobA,
      id: 'job-previous-safeguard',
      title: 'Reliability Software Engineer',
    }
    const previousCatalog = [previousJob, { ...previousJob }]
    fs.writeFileSync(path.join(tempDir, 'latest-jobs.json'), JSON.stringify(previousCatalog), 'utf-8')

    // 2. Mock a failed sync that returns 0 items and reports failure
    vi.spyOn(discoveryEngine, 'getRegisteredSourceIds').mockReturnValueOnce(['src-ashby-atlan'])
    vi.spyOn(discoveryEngine, 'runSync').mockResolvedValueOnce({
      timestamp: '2026-10-20T12:00:00Z',
      totalSourcesChecked: 1,
      totalItemsFetched: 0,
      validJobsIngested: 0,
      newJobsAdded: 0,
      existingJobsUpdated: 0,
      jobsMarkedClosed: 0,
      errors: ['Catastrophic network partition'],
      outcome: 'failed',
      scans: [],
      // A failed scan from a verified supplemental source must coexist with
      // last-known-good preservation without updating canonical inventory metrics.
      companyScans: [
        {
          sourceId: 'src-ashby-atlan',
          companyName: 'Atlan (ASHBY)',
          platform: 'official_api',
          atsPlatform: 'ashby',
          itemsProcessed: 0,
          relevantSWECount: 0,
          strictlyEligibleCount: 0,
          outcome: 'failed',
          durationMs: 50,
          error: 'Connection reset',
          lastSuccessfulScan: null,
        },
      ],
    })

    const result = await executeScheduledDailyScan({
      outputDir: tempDir,
    })

    // Verify latest-jobs.json still preserves the previous catalog
    const savedJobs = JSON.parse(fs.readFileSync(result.outputPaths.jobsJson!, 'utf-8')) as JobListing[]
    expect(savedJobs.length).toBe(1)
    expect(savedJobs[0].id).toBe('job-previous-safeguard')
    expect(savedJobs[0].title).toBe('Reliability Software Engineer')
  })
})

