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

export interface IJobRepository {
  getJobs(filters?: Partial<JobFilterState>): Promise<JobListing[]>
  getJobById(id: string): Promise<JobListing | null>
  getSavedJobIds(): Promise<string[]>
  toggleSaveJob(jobId: string): Promise<boolean> // returns true if now saved, false if removed
  
  getApplications(): Promise<JobApplication[]>
  getApplicationByJobId(jobId: string): Promise<JobApplication | null>
  saveOrUpdateApplication(app: Partial<JobApplication> & { jobId: string }): Promise<JobApplication>
  deleteApplication(applicationId: string): Promise<void>
  updateApplicationStage(applicationId: string, stage: ApplicationStage): Promise<JobApplication>
  
  getSources(): Promise<JobSource[]>
  getScanHistory(): Promise<ScanHistoryEntry[]>
  recordScan(entry: ScanHistoryEntry): Promise<void>
  
  getCandidatePreferences(): Promise<CandidatePreferences>
  updateCandidatePreferences(prefs: Partial<CandidatePreferences>): Promise<CandidatePreferences>
  resetDemoData(): Promise<void>
}

export class LocalJobRepository implements IJobRepository {
  private hasInitialized = false

  private initDefaults() {
    if (this.hasInitialized) return
    if (typeof window === 'undefined') return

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

  async getScanHistory(): Promise<ScanHistoryEntry[]> {
    this.initDefaults()
    const raw = localStorage.getItem(STORAGE_KEYS.SCANS)
    return raw ? JSON.parse(raw) : DEMO_SCANS
  }

  async recordScan(entry: ScanHistoryEntry): Promise<void> {
    const scans = await this.getScanHistory()
    scans.unshift(entry)
    localStorage.setItem(STORAGE_KEYS.SCANS, JSON.stringify(scans))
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
