import { describe, it, expect, beforeEach } from 'vitest'
import { LocalJobRepository } from './jobRepository'

describe('LocalJobRepository', () => {
  let repo: LocalJobRepository

  beforeEach(() => {
    // Reset localStorage before each test
    localStorage.clear()
    repo = new LocalJobRepository()
  })

  it('initializes with demo jobs and seeds default saved/applied entries', async () => {
    const jobs = await repo.getJobs()
    expect(jobs.length).toBeGreaterThan(0)
    
    const savedIds = await repo.getSavedJobIds()
    expect(savedIds.length).toBeGreaterThan(0)

    const apps = await repo.getApplications()
    expect(apps.length).toBeGreaterThan(0)
  })

  it('filters jobs by search query and category correctly', async () => {
    const javaJobs = await repo.getJobs({ searchQuery: 'Java' })
    expect(javaJobs.every(j => 
      j.title.toLowerCase().includes('java') || 
      j.tags.some(t => t.toLowerCase().includes('java')) ||
      j.description.toLowerCase().includes('java')
    )).toBe(true)

    const backendJobs = await repo.getJobs({ categories: ['java_backend'] })
    expect(backendJobs.every(j => j.category === 'java_backend')).toBe(true)
  })

  it('strictly filters jobs accepting 2026 graduates or freshers', async () => {
    const entryJobs = await repo.getJobs({ only2026OrFresher: true })
    expect(entryJobs.every(j => 
      j.experienceLevel === '2026_graduate' || 
      j.experienceLevel === 'fresher_0_yoe' || 
      j.eligibility.accepts2026Grads || 
      j.eligibility.acceptsFreshers
    )).toBe(true)
  })

  it('filters by exact job pages only', async () => {
    const exactJobs = await repo.getJobs({ onlyExactJobPages: true })
    expect(exactJobs.length).toBeGreaterThan(0)
    expect(exactJobs.every(j => j.destinationType === 'exact_job_page')).toBe(true)
  })

  it('toggles saved status correctly and persists in storage', async () => {
    const testJobId = 'job-demo-zepto-01'
    const initialSaved = await repo.getSavedJobIds()
    const wasSavedInitially = initialSaved.includes(testJobId)

    const isNowSaved = await repo.toggleSaveJob(testJobId)
    expect(isNowSaved).toBe(!wasSavedInitially)

    const savedAfter = await repo.getSavedJobIds()
    expect(savedAfter.includes(testJobId)).toBe(!wasSavedInitially)
  })

  it('updates application pipeline stages accurately', async () => {
    const apps = await repo.getApplications()
    const targetApp = apps[0]
    expect(targetApp).toBeDefined()

    const updated = await repo.updateApplicationStage(targetApp.id, 'offer')
    expect(updated.stage).toBe('offer')

    const reloaded = await repo.getApplicationByJobId(targetApp.jobId)
    expect(reloaded?.stage).toBe('offer')
  })

  const listing = (id: string, sourceJobId: string) => ({
    id,
    sourceJobId,
    title: 'Software Engineer',
    employer: 'CapCo',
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
    sourceName: 'CapCo',
    sourceId: 'src-cap',
    isSampleData: false,
    firstDiscoveredAt: '2026-11-01T00:00:00.000Z',
    lastCheckedAt: '2026-11-01T00:00:00.000Z',
    lastChangedAt: '2026-11-01T00:00:00.000Z',
    verificationStatus: 'Verified' as const,
    lastVerificationResult: 'active',
    tags: ['Software'],
  })

  it('preserves a failed source job when a healthy source inserts and updates in one batch', async () => {
    const failedSourceJob = { ...listing('job-failed', 'failed'), sourceId: 'src-failed' }
    const existing = listing('job-existing', 'existing')
    await repo.loadRemoteCatalog([failedSourceJob, existing])

    const newJob = listing('job-new', 'new')
    const update = { ...existing, title: 'Senior Software Engineer' }
    const result = await repo.upsertJobs([newJob, update], { sourceId: existing.sourceId, isFullSourceSync: true })

    const jobs = await repo.getJobs()
    expect(jobs.map(job => job.id)).toEqual([newJob.id, failedSourceJob.id, existing.id])
    expect(jobs[1]).toEqual(failedSourceJob)
    expect(jobs[2]).toMatchObject({ id: existing.id, title: update.title, verificationStatus: 'Verified' })
    expect(result).toEqual({ inserted: 1, updated: 1, unchanged: 0, closed: 0 })
  })

  it('matches an earlier insert by source key after another insert and keeps new jobs first', async () => {
    const existing = listing('job-existing', 'existing')
    await repo.loadRemoteCatalog([existing])

    const first = listing('job-first', 'first')
    const second = listing('job-second', 'second')
    const update = { ...first, id: 'job-first-updated', title: 'Staff Software Engineer' }
    const result = await repo.upsertJobs([first, second, update])

    const jobs = await repo.getJobs()
    expect(jobs.map(job => job.id)).toEqual([second.id, update.id, existing.id])
    expect(jobs[1].title).toBe(update.title)
    expect(result).toEqual({ inserted: 2, updated: 1, unchanged: 0, closed: 0 })
  })

  it('rejects a conflicting ID from another source without replacing the stored job', async () => {
    const previous = listing('shared-id', 'previous-requisition')
    await repo.loadRemoteCatalog([previous])
    const incoming = { ...listing(previous.id, 'different-requisition'), sourceId: 'another-source' }

    await expect(repo.upsertJobs([incoming])).rejects.toThrow('Conflicting job identity')
    expect(await repo.getJobs()).toEqual([previous])
  })

  it('does not close jobs absent from an incomplete scan', async () => {
    await repo.upsertJobs([listing('job-a', 'a'), listing('job-b', 'b')], { sourceId: 'src-cap', isFullSourceSync: true })
    const partial = await repo.upsertJobs([listing('job-a', 'a')], { sourceId: 'src-cap', isFullSourceSync: false })
    expect(partial.closed).toBe(0)
    const jobs = await repo.getJobs()
    expect(jobs.find(job => job.sourceJobId === 'b')?.verificationStatus).toBe('Verified')
  })

  it('closes genuinely missing jobs after a complete source scan', async () => {
    await repo.upsertJobs([listing('job-a', 'a'), listing('job-b', 'b')], { sourceId: 'src-cap', isFullSourceSync: true })
    const complete = await repo.upsertJobs([listing('job-a', 'a')], { sourceId: 'src-cap', isFullSourceSync: true })
    expect(complete.closed).toBe(1)
    const jobs = await repo.getJobs()
    expect(jobs.find(job => job.sourceJobId === 'b')?.verificationStatus).toBe('Closed')
  })

  it('does not close existing jobs on a genuine complete zero-result scan', async () => {
    await repo.upsertJobs([listing('job-a', 'a')], { sourceId: 'src-cap', isFullSourceSync: true })
    const zero = await repo.upsertJobs([], { sourceId: 'src-cap', isFullSourceSync: false })
    expect(zero.closed).toBe(0)
    const jobs = await repo.getJobs()
    expect(jobs.find(job => job.sourceJobId === 'a')?.verificationStatus).toBe('Verified')
  })
})
