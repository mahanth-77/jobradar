import type { JobListing, JobFilterState } from '../../types/job'
import type { JobApplication, ApplicationStage, CandidatePreferences } from '../../types/application'
import type { JobSource } from '../../types/source'
import type { ScanHistoryEntry } from '../../types/scan'
import { DEMO_JOBS } from '../../data/mockJobs'
import { DEMO_SOURCES } from '../../data/mockSources'
import { DEMO_SCANS } from '../../data/mockScans'

const STORAGE_KEYS = {
  JOBS: 'jobradar_listings_v2',
  SAVED_JOB_IDS: 'jobradar_saved_ids_v2',
  APPLICATIONS: 'jobradar_applications_v2',
  SOURCES: 'jobradar_sources_v2',
  SCANS: 'jobradar_scans_v2',
  PREFERENCES: 'jobradar_user_preferences_v2',
} as const

export interface UpsertJobsOptions {
  sourceId?: string
  isFullSourceSync?: boolean
}

export interface UpsertJobsResult {
  inserted: number
  updated: number
  unchanged: number
  closed: number
}

export interface IJobRepository {
  getJobs(filters?: Partial<JobFilterState>): Promise<JobListing[]>
  getJobById(id: string): Promise<JobListing | null>
  upsertJobs(
    incoming: JobListing[],
    options?: UpsertJobsOptions
  ): Promise<UpsertJobsResult>
  getSavedJobIds(): Promise<string[]>
  toggleSaveJob(jobId: string): Promise<boolean> // returns true if now saved, false if removed
  
  getApplications(): Promise<JobApplication[]>
  getApplicationByJobId(jobId: string): Promise<JobApplication | null>
  saveOrUpdateApplication(app: Partial<JobApplication> & { jobId: string }): Promise<JobApplication>
  deleteApplication(applicationId: string): Promise<void>
  updateApplicationStage(applicationId: string, stage: ApplicationStage): Promise<JobApplication>
  
  getSources(): Promise<JobSource[]>
  updateSourceStats(sourceId: string, stats: Partial<JobSource>): Promise<void>
  getScanHistory(): Promise<ScanHistoryEntry[]>
  recordScan(entry: ScanHistoryEntry): Promise<void>
  
  getCandidatePreferences(): Promise<CandidatePreferences>
  updateCandidatePreferences(prefs: Partial<CandidatePreferences>): Promise<CandidatePreferences>
  resetDemoData(): Promise<void>
}

class MemoryStorageShim {
  private store = new Map<string, string>()
  getItem(key: string): string | null {
    return this.store.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value))
  }
  removeItem(key: string): void {
    this.store.delete(key)
  }
  clear(): void {
    this.store.clear()
  }
}

const memoryStore = new MemoryStorageShim()

if (typeof localStorage === 'undefined') {
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      value: memoryStore,
      writable: true,
      configurable: true,
    })
  } catch {
    // ignore
  }
}

export class LocalJobRepository implements IJobRepository {
  private hasInitialized = false

  private initDefaults() {
    if (this.hasInitialized) return

    // Populate demo jobs if not present
    if (!localStorage.getItem(STORAGE_KEYS.JOBS)) {
      localStorage.setItem(STORAGE_KEYS.JOBS, JSON.stringify(DEMO_JOBS))
    }
    // Populate demo sources
    if (!localStorage.getItem(STORAGE_KEYS.SOURCES)) {
      localStorage.setItem(STORAGE_KEYS.SOURCES, JSON.stringify(DEMO_SOURCES))
    }
    // Populate demo scan history
    if (!localStorage.getItem(STORAGE_KEYS.SCANS)) {
      localStorage.setItem(STORAGE_KEYS.SCANS, JSON.stringify(DEMO_SCANS))
    }
    // Populate default candidate preferences (2026 Grad seeking 0-2 YOE)
    if (!localStorage.getItem(STORAGE_KEYS.PREFERENCES)) {
      const defaultPrefs: CandidatePreferences = {
        targetGraduationYear: 2026,
        currentExperienceYears: 0,
        primaryRoles: ['Software Engineer', 'Java Backend Engineer', 'Full-Stack Developer'],
        preferredLocations: ['India', 'Remote Worldwide'],
        allowWorldwideRemote: true,
        highlightFreshersOnly: false,
      }
      localStorage.setItem(STORAGE_KEYS.PREFERENCES, JSON.stringify(defaultPrefs))
    }
    
    // Seed verified jobs in saved and application tracker
    if (!localStorage.getItem(STORAGE_KEYS.SAVED_JOB_IDS)) {
      const initialSaved = ['job-canonical-01', 'job-gitlab-01']
      localStorage.setItem(STORAGE_KEYS.SAVED_JOB_IDS, JSON.stringify(initialSaved))
    }

    if (!localStorage.getItem(STORAGE_KEYS.APPLICATIONS)) {
      const initialApps: JobApplication[] = [
        {
          id: 'app-seed-01',
          jobId: 'job-canonical-01',
          job: DEMO_JOBS[0],
          stage: 'applied',
          savedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
          appliedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
          notes: 'Applied via Canonical official Greenhouse board. Verified 2026 graduate opening.',
          nextFollowUpDate: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'app-seed-02',
          jobId: 'job-gitlab-01',
          job: DEMO_JOBS[1],
          stage: 'interviewing',
          savedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
          appliedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
          interviewDates: [new Date(Date.now() + 2 * 86400000).toISOString()],
          notes: 'Technical screen scheduled. Verified active GitLab India backend opening.',
          nextFollowUpDate: new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0],
          updatedAt: new Date().toISOString(),
        },
      ]
      localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(initialApps))
    }

    this.hasInitialized = true
  }

  async getJobs(filters?: Partial<JobFilterState>): Promise<JobListing[]> {
    this.initDefaults()
    const raw = localStorage.getItem(STORAGE_KEYS.JOBS)
    let jobs: JobListing[] = raw ? JSON.parse(raw) : DEMO_JOBS

    if (!filters) return jobs

    if (filters.searchQuery?.trim()) {
      const q = filters.searchQuery.toLowerCase()
      jobs = jobs.filter(
        j =>
          j.title.toLowerCase().includes(q) ||
          j.employer.toLowerCase().includes(q) ||
          j.tags.some(t => t.toLowerCase().includes(q)) ||
          j.location.toLowerCase().includes(q)
      )
    }

    if (filters.categories && filters.categories.length > 0) {
      jobs = jobs.filter(j => filters.categories!.includes(j.category))
    }

    if (filters.experienceLevels && filters.experienceLevels.length > 0) {
      jobs = jobs.filter(j => filters.experienceLevels!.includes(j.experienceLevel))
    }

    if (filters.employmentTypes && filters.employmentTypes.length > 0) {
      jobs = jobs.filter(j => filters.employmentTypes!.includes(j.employmentType))
    }

    if (filters.workArrangements && filters.workArrangements.length > 0) {
      jobs = jobs.filter(j => filters.workArrangements!.includes(j.workArrangement))
    }

    if (filters.remoteEligibilities && filters.remoteEligibilities.length > 0) {
      jobs = jobs.filter(j => filters.remoteEligibilities!.includes(j.remoteEligibility))
    }

    if (filters.verificationStatuses && filters.verificationStatuses.length > 0) {
      jobs = jobs.filter(j => filters.verificationStatuses!.includes(j.verificationStatus))
    }

    if (filters.onlyIndiaEligible) {
      jobs = jobs.filter(
        j =>
          j.allowedCountries.includes('India') ||
          j.remoteEligibility === 'open_worldwide' ||
          j.remoteEligibility === 'india_only'
      )
    }

    if (filters.only2026OrFresher) {
      jobs = jobs.filter(
        j =>
          j.experienceLevel === '2026_graduate' ||
          j.experienceLevel === 'fresher_0_yoe' ||
          j.eligibility.accepts2026Grads ||
          j.eligibility.acceptsFreshers
      )
    }

    if (filters.onlyExactJobPages) {
      jobs = jobs.filter(j => j.destinationType === 'exact_job_page')
    }

    if (filters.sortBy) {
      jobs = [...jobs].sort((a, b) => {
        if (filters.sortBy === 'discovered_desc') {
          return new Date(b.firstDiscoveredAt).getTime() - new Date(a.firstDiscoveredAt).getTime()
        }
        if (filters.sortBy === 'discovered_asc') {
          return new Date(a.firstDiscoveredAt).getTime() - new Date(b.firstDiscoveredAt).getTime()
        }
        if (filters.sortBy === 'deadline_asc') {
          if (!a.deadline) return 1
          if (!b.deadline) return -1
          return new Date(a.deadline).getTime() - new Date(b.deadline).getTime()
        }
        if (filters.sortBy === 'employer_asc') {
          return a.employer.localeCompare(b.employer)
        }
        return 0
      })
    }

    return jobs
  }

  async getJobById(id: string): Promise<JobListing | null> {
    const jobs = await this.getJobs()
    return jobs.find(j => j.id === id) || null
  }

  async upsertJobs(
    incoming: JobListing[],
    options?: UpsertJobsOptions
  ): Promise<UpsertJobsResult> {
    this.initDefaults()
    const raw = localStorage.getItem(STORAGE_KEYS.JOBS)
    const jobs: JobListing[] = raw ? JSON.parse(raw) : [...DEMO_JOBS]

    let inserted = 0
    let updated = 0
    let unchanged = 0
    let closed = 0

    // Load applications to preserve tracked references
    const rawApps = localStorage.getItem(STORAGE_KEYS.APPLICATIONS)
    const apps: JobApplication[] = rawApps ? JSON.parse(rawApps) : []
    let appsModified = false

    const incomingSourceJobIds = new Set<string>()

    for (const newJob of incoming) {
      if (newJob.sourceJobId) {
        incomingSourceJobIds.add(newJob.sourceJobId)
      }

      const existingIndex = jobs.findIndex(
        j => j.id === newJob.id || (j.sourceJobId === newJob.sourceJobId && j.sourceId === newJob.sourceId)
      )

      if (existingIndex >= 0) {
        const existing = jobs[existingIndex]
        const hasMeaningfulChange =
          existing.title !== newJob.title ||
          existing.description !== newJob.description ||
          existing.verificationStatus !== newJob.verificationStatus ||
          existing.location !== newJob.location ||
          existing.originalSourceUrl !== newJob.originalSourceUrl

        if (hasMeaningfulChange) {
          jobs[existingIndex] = {
            ...existing,
            ...newJob,
            lastChangedAt: new Date().toISOString(),
          }
          updated++

          // Update app reference if tracked
          const appIndex = apps.findIndex(a => a.jobId === existing.id)
          if (appIndex >= 0) {
            apps[appIndex].job = jobs[existingIndex]
            appsModified = true
          }
        } else {
          // Update last checked time without marking as updated count
          jobs[existingIndex] = {
            ...existing,
            lastCheckedAt: newJob.lastCheckedAt,
          }
          unchanged++
        }
      } else {
        // Prepend new job to top
        jobs.unshift(newJob)
        inserted++
      }
    }

    // Closed job detection: if fullSourceSync succeeded, mark absent jobs as Closed
    if (options?.isFullSourceSync && options?.sourceId) {
      for (let i = 0; i < jobs.length; i++) {
        const j = jobs[i]
        if (
          j.sourceId === options.sourceId &&
          j.verificationStatus !== 'Closed' &&
          !incomingSourceJobIds.has(j.sourceJobId)
        ) {
          jobs[i] = {
            ...j,
            verificationStatus: 'Closed',
            closureEvidence: 'Requisition no longer present on official source portal during full synchronization.',
            lastCheckedAt: new Date().toISOString(),
            lastChangedAt: new Date().toISOString(),
          }
          closed++

          const appIndex = apps.findIndex(a => a.jobId === j.id)
          if (appIndex >= 0) {
            apps[appIndex].job = jobs[i]
            appsModified = true
          }
        }
      }
    }

    localStorage.setItem(STORAGE_KEYS.JOBS, JSON.stringify(jobs))
    if (appsModified) {
      localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(apps))
    }

    return { inserted, updated, unchanged, closed }
  }

  async getSavedJobIds(): Promise<string[]> {
    this.initDefaults()
    const raw = localStorage.getItem(STORAGE_KEYS.SAVED_JOB_IDS)
    return raw ? JSON.parse(raw) : []
  }

  async toggleSaveJob(jobId: string): Promise<boolean> {
    const saved = await this.getSavedJobIds()
    let updated: string[]
    let isNowSaved: boolean

    if (saved.includes(jobId)) {
      updated = saved.filter(id => id !== jobId)
      isNowSaved = false
    } else {
      updated = [...saved, jobId]
      isNowSaved = true
    }

    localStorage.setItem(STORAGE_KEYS.SAVED_JOB_IDS, JSON.stringify(updated))
    return isNowSaved
  }

  async getApplications(): Promise<JobApplication[]> {
    this.initDefaults()
    const raw = localStorage.getItem(STORAGE_KEYS.APPLICATIONS)
    return raw ? JSON.parse(raw) : []
  }

  async getApplicationByJobId(jobId: string): Promise<JobApplication | null> {
    const apps = await this.getApplications()
    return apps.find(a => a.jobId === jobId) || null
  }

  async saveOrUpdateApplication(
    appData: Partial<JobApplication> & { jobId: string }
  ): Promise<JobApplication> {
    const apps = await this.getApplications()
    const existingIndex = apps.findIndex(a => a.jobId === appData.jobId)
    const job = await this.getJobById(appData.jobId)
    if (!job) {
      throw new Error(`Job with id ${appData.jobId} not found`)
    }

    let updatedApp: JobApplication

    if (existingIndex >= 0) {
      updatedApp = {
        ...apps[existingIndex],
        ...appData,
        job,
        updatedAt: new Date().toISOString(),
      }
      apps[existingIndex] = updatedApp
    } else {
      updatedApp = {
        id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        job,
        stage: appData.stage || 'saved',
        savedAt: new Date().toISOString(),
        notes: appData.notes || '',
        updatedAt: new Date().toISOString(),
        ...appData,
      }
      apps.push(updatedApp)
    }

    localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(apps))
    return updatedApp
  }

  async deleteApplication(applicationId: string): Promise<void> {
    const apps = await this.getApplications()
    const filtered = apps.filter(a => a.id !== applicationId)
    localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(filtered))
  }

  async updateApplicationStage(
    applicationId: string,
    stage: ApplicationStage
  ): Promise<JobApplication> {
    const apps = await this.getApplications()
    const app = apps.find(a => a.id === applicationId)
    if (!app) {
      throw new Error(`Application ${applicationId} not found`)
    }

    app.stage = stage
    app.updatedAt = new Date().toISOString()
    if (stage === 'applied' && !app.appliedAt) {
      app.appliedAt = new Date().toISOString()
    }

    localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(apps))
    return app
  }

  async getSources(): Promise<JobSource[]> {
    this.initDefaults()
    const raw = localStorage.getItem(STORAGE_KEYS.SOURCES)
    return raw ? JSON.parse(raw) : DEMO_SOURCES
  }

  async updateSourceStats(sourceId: string, stats: Partial<JobSource>): Promise<void> {
    this.initDefaults()
    const sources = await this.getSources()
    const idx = sources.findIndex(s => s.id === sourceId)
    if (idx >= 0) {
      sources[idx] = { ...sources[idx], ...stats }
      localStorage.setItem(STORAGE_KEYS.SOURCES, JSON.stringify(sources))
    }
  }

  async getScanHistory(): Promise<ScanHistoryEntry[]> {
    this.initDefaults()
    const raw = localStorage.getItem(STORAGE_KEYS.SCANS)
    return raw ? JSON.parse(raw) : DEMO_SCANS
  }

  async recordScan(entry: ScanHistoryEntry): Promise<void> {
    const scans = await this.getScanHistory()
    scans.unshift(entry)
    localStorage.setItem(STORAGE_KEYS.SCANS, JSON.stringify(scans))

    // Automatically update source telemetry in registry
    const sources = await this.getSources()
    const sourceIdx = sources.findIndex(s => s.id === entry.sourceId)
    if (sourceIdx >= 0) {
      const s = sources[sourceIdx]
      s.lastAttemptedAt = entry.completedAt
      s.lastOutcome = entry.outcome
      s.lastJobsFetched = entry.totalFetched
      s.lastJobsAccepted = entry.newJobsDiscovered
      s.lastJobsUpdated = entry.existingJobsUpdated
      s.lastJobsMarkedClosed = entry.jobsMarkedClosed
      if (entry.errorDetails) {
        s.lastErrorDetails = entry.errorDetails
      }

      if (entry.outcome === 'success') {
        s.lastSyncAt = entry.completedAt
        s.status = 'healthy'
        s.failureCountConsecutive = 0
        s.lastErrorDetails = undefined
      } else if (entry.outcome === 'partial_failure') {
        s.lastSyncAt = entry.completedAt
        s.status = 'degraded'
      } else {
        s.status = 'failing'
        s.failureCountConsecutive = (s.failureCountConsecutive || 0) + 1
      }
      localStorage.setItem(STORAGE_KEYS.SOURCES, JSON.stringify(sources))
    }
  }

  async getCandidatePreferences(): Promise<CandidatePreferences> {
    this.initDefaults()
    const raw = localStorage.getItem(STORAGE_KEYS.PREFERENCES)
    return raw ? JSON.parse(raw) : {
      targetGraduationYear: 2026,
      currentExperienceYears: 0,
      primaryRoles: ['Software Engineer', 'Java Backend Engineer', 'Full-Stack Developer'],
      preferredLocations: ['India', 'Remote Worldwide'],
      allowWorldwideRemote: true,
      highlightFreshersOnly: false,
    }
  }

  async updateCandidatePreferences(
    prefs: Partial<CandidatePreferences>
  ): Promise<CandidatePreferences> {
    const current = await this.getCandidatePreferences()
    const updated = { ...current, ...prefs }
    localStorage.setItem(STORAGE_KEYS.PREFERENCES, JSON.stringify(updated))
    return updated
  }

  async loadRemoteCatalog(remoteJobs: JobListing[]): Promise<void> {
    if (!remoteJobs || remoteJobs.length === 0) return
    this.initDefaults()
    localStorage.setItem(STORAGE_KEYS.JOBS, JSON.stringify(remoteJobs))
  }

  async reconcileRemoteFeed(
    remoteJobs: JobListing[],
    remoteDigest?: unknown
  ): Promise<{ inserted: number; updated: number; closed: number }> {
    this.initDefaults()
    const rawLocal = localStorage.getItem(STORAGE_KEYS.JOBS)
    const localJobs: JobListing[] = rawLocal ? JSON.parse(rawLocal) : []
    const localJobMap = new Map(localJobs.map(j => [j.id, j]))

    let inserted = 0
    let updated = 0
    let closed = 0

    // Applications are tracked to guarantee they are never lost
    const rawApps = localStorage.getItem(STORAGE_KEYS.APPLICATIONS)
    const apps: JobApplication[] = rawApps ? JSON.parse(rawApps) : []
    let appsModified = false

    for (const rJob of remoteJobs) {
      const existing = localJobMap.get(rJob.id)
      if (existing) {
        const hasChange =
          existing.title !== rJob.title ||
          existing.verificationStatus !== rJob.verificationStatus ||
          existing.location !== rJob.location ||
          existing.experienceLevel !== rJob.experienceLevel

        if (hasChange) {
          localJobMap.set(rJob.id, {
            ...existing,
            ...rJob,
            lastChangedAt: new Date().toISOString(),
          })
          updated++
          if (rJob.verificationStatus === 'Closed' && existing.verificationStatus !== 'Closed') {
            closed++
          }
          const appIdx = apps.findIndex(a => a.jobId === rJob.id)
          if (appIdx >= 0) {
            apps[appIdx].job = localJobMap.get(rJob.id)!
            appsModified = true
          }
        }
      } else {
        localJobMap.set(rJob.id, rJob)
        inserted++
      }
    }

    const merged = Array.from(localJobMap.values())
    localStorage.setItem(STORAGE_KEYS.JOBS, JSON.stringify(merged))

    if (appsModified) {
      localStorage.setItem(STORAGE_KEYS.APPLICATIONS, JSON.stringify(apps))
    }

    if (remoteDigest) {
      localStorage.setItem('jobradar_latest_remote_digest', JSON.stringify(remoteDigest))
    }

    return { inserted, updated, closed }
  }

  async getLatestRemoteDigest<T = unknown>(): Promise<T | null> {
    const raw = localStorage.getItem('jobradar_latest_remote_digest')
    return raw ? JSON.parse(raw) as T : null
  }

  async resetDemoData(): Promise<void> {
    localStorage.removeItem(STORAGE_KEYS.JOBS)
    localStorage.removeItem(STORAGE_KEYS.SAVED_JOB_IDS)
    localStorage.removeItem(STORAGE_KEYS.APPLICATIONS)
    localStorage.removeItem(STORAGE_KEYS.SOURCES)
    localStorage.removeItem(STORAGE_KEYS.SCANS)
    localStorage.removeItem(STORAGE_KEYS.PREFERENCES)
    this.hasInitialized = false
    this.initDefaults()
  }
}

export const jobRepository = new LocalJobRepository()
