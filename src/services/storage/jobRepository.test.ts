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
})
