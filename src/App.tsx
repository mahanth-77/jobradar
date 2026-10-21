import { useState, useEffect } from 'react'
import type { ActiveTab } from './components/Layout/Sidebar'
import { Sidebar } from './components/Layout/Sidebar'
import { TopNavbar } from './components/Layout/TopNavbar'
import { DiscoverView } from './components/Discover/DiscoverView'
import { SavedJobsView } from './components/SavedJobs/SavedJobsView'
import { TrackerView } from './components/Tracker/TrackerView'
import { SourcesView } from './components/Sources/SourcesView'
import { ScanHistoryView } from './components/ScanHistory/ScanHistoryView'
import { SettingsView } from './components/Settings/SettingsView'
import { DigestView } from './components/Digest/DigestView'
import { CompanyDirectoryView } from './components/CompanyDirectory/CompanyDirectoryView'
import { JobDetailDrawer } from './components/Discover/JobDetailDrawer'
import { jobRepository } from './services/storage/jobRepository'
import { getFeedUrl } from './utils/feedUrl'
import type { JobListing } from './types/job'
import type { JobApplication, ApplicationStage, CandidatePreferences } from './types/application'
import type { JobSource } from './types/source'
import type { ScanHistoryEntry } from './types/scan'

import { discoveryEngine } from './services/connectors/discoveryEngine'

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover')
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [discoverInitialQuery, setDiscoverInitialQuery] = useState('')

  // Data states
  const [jobs, setJobs] = useState<JobListing[]>([])
  const [savedJobIds, setSavedJobIds] = useState<string[]>([])
  const [applications, setApplications] = useState<JobApplication[]>([])
  const [sources, setSources] = useState<JobSource[]>([])
  const [scans, setScans] = useState<ScanHistoryEntry[]>([])
  const [preferences, setPreferences] = useState<CandidatePreferences>({
    targetGraduationYear: 2026,
    currentExperienceYears: 0,
    primaryRoles: ['Software Engineer', 'Java Backend Engineer', 'Full-Stack Developer'],
    preferredLocations: ['India', 'Remote Worldwide'],
    allowWorldwideRemote: true,
    highlightFreshersOnly: false,
  })

  // Selected job for universal modal/drawer
  const [selectedJobForDrawer, setSelectedJobForDrawer] = useState<JobListing | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Load state from repository on mount
  const refreshAllData = async () => {
    try {
      const [
        loadedJobs,
        loadedSavedIds,
        loadedApps,
        loadedSources,
        loadedScans,
        loadedPrefs,
      ] = await Promise.all([
        jobRepository.getJobs(),
        jobRepository.getSavedJobIds(),
        jobRepository.getApplications(),
        jobRepository.getSources(),
        jobRepository.getScanHistory(),
        jobRepository.getCandidatePreferences(),
      ])

      setJobs(loadedJobs)
      setSavedJobIds(loadedSavedIds)
      setApplications(loadedApps)
      setSources(loadedSources)
      setScans(loadedScans)
      setPreferences(loadedPrefs)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    // 1. Instant local render: load cached jobs from storage immediately without network blocking
    refreshAllData()

    // 2. Background feed hydration: reconcile published feed asynchronously
    const hydrateRemoteFeed = async () => {
      try {
        if (typeof window !== 'undefined' && typeof fetch !== 'undefined') {
          const res = await fetch(getFeedUrl('latest-jobs.json'))
          if (res.ok) {
            const remoteJobs = await res.json()
            let remoteDigest: unknown
            try {
              const dRes = await fetch(getFeedUrl('latest-digest.json'))
              if (dRes.ok) remoteDigest = await dRes.json()
            } catch {
              // Ignore digest parsing errors
            }
            await jobRepository.reconcileRemoteFeed(remoteJobs, remoteDigest)
            await refreshAllData()
            if (typeof document !== 'undefined') {
              document.body.setAttribute('data-feed-hydrated', 'true')
            }
          }
        }
      } catch {
        // Offline or test environment fallback
      }
    }

    hydrateRemoteFeed()
  }, [])

  // Action handlers
  const handleToggleSave = async (jobId: string) => {
    await jobRepository.toggleSaveJob(jobId)
    const updatedSaved = await jobRepository.getSavedJobIds()
    setSavedJobIds(updatedSaved)
  }

  const handleTrackApplication = async (jobId: string) => {
    const existing = await jobRepository.getApplicationByJobId(jobId)
    if (!existing) {
      await jobRepository.saveOrUpdateApplication({
        jobId,
        stage: 'applied',
        notes: 'Added from JobRadar Discover portal',
      })
    }
    const updatedApps = await jobRepository.getApplications()
    setApplications(updatedApps)
    setActiveTab('tracker')
  }

  const handleUpdateApplicationStage = async (
    applicationId: string,
    stage: ApplicationStage
  ) => {
    await jobRepository.updateApplicationStage(applicationId, stage)
    const updatedApps = await jobRepository.getApplications()
    setApplications(updatedApps)
  }

  const handleUpdateNotes = async (applicationId: string, notes: string) => {
    const app = applications.find(a => a.id === applicationId)
    if (app) {
      await jobRepository.saveOrUpdateApplication({
        ...app,
        notes,
      })
      const updatedApps = await jobRepository.getApplications()
      setApplications(updatedApps)
    }
  }

  const handleDeleteApplication = async (applicationId: string) => {
    await jobRepository.deleteApplication(applicationId)
    const updatedApps = await jobRepository.getApplications()
    setApplications(updatedApps)
  }

  const handleManualScan = async () => {
    const report = await discoveryEngine.runSync({ isManual: true })
    await refreshAllData()
    return {
      newJobsAdded: report.newJobsAdded,
      validJobsIngested: report.validJobsIngested,
      outcome: report.outcome,
      errors: report.errors,
    }
  }

  const handleSyncSource = async (sourceId: string) => {
    await discoveryEngine.runSync({ isManual: true, sourceId })
    await refreshAllData()
  }

  const handleResetData = async () => {
    if (window.confirm('Reset all saved bookmarks and restore default demonstration data?')) {
      await jobRepository.resetDemoData()
      await refreshAllData()
    }
  }

  const handleUpdatePreferences = async (newPrefs: Partial<CandidatePreferences>) => {
    const updated = await jobRepository.updateCandidatePreferences(newPrefs)
    setPreferences(updated)
  }

  const savedJobsList = jobs.filter(j => savedJobIds.includes(j.id))

  if (isLoading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg-app)', color: 'var(--accent-cyan)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '32px', height: '32px', border: '3px solid rgba(56, 189, 248, 0.2)', borderTopColor: 'var(--accent-cyan)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          <span style={{ fontSize: '13px', fontFamily: 'var(--font-mono)' }}>Initializing JobRadar...</span>
        </div>
      </div>
    )
  }

  return (
    <div className="app-container">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        savedCount={savedJobIds.length}
        trackedCount={applications.length}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <main className="app-main">
        <TopNavbar
          activeTab={activeTab}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          onTriggerManualScan={handleManualScan}
        />

        {activeTab === 'discover' && (
          <DiscoverView
            jobs={jobs}
            savedJobIds={savedJobIds}
            initialSearchQuery={discoverInitialQuery}
            onToggleSave={handleToggleSave}
            onTrackApplication={handleTrackApplication}
          />
        )}

        {activeTab === 'digest' && (
          <DigestView
            savedJobIds={savedJobIds}
            onToggleSaveJob={handleToggleSave}
            onTrackApplication={handleTrackApplication}
          />
        )}

        {activeTab === 'saved' && (
          <SavedJobsView
            savedJobs={savedJobsList}
            onRemoveSaved={handleToggleSave}
            onTrackApplication={handleTrackApplication}
            onSelectJob={setSelectedJobForDrawer}
          />
        )}

        {activeTab === 'tracker' && (
          <TrackerView
            applications={applications}
            onUpdateStage={handleUpdateApplicationStage}
            onUpdateNotes={handleUpdateNotes}
            onDeleteApplication={handleDeleteApplication}
            onSelectJob={setSelectedJobForDrawer}
          />
        )}

        {activeTab === 'companies' && (
          <CompanyDirectoryView
            jobs={jobs}
            onSelectCompanyJobs={companyName => {
              setDiscoverInitialQuery(companyName)
              setActiveTab('discover')
            }}
          />
        )}

        {activeTab === 'sources' && (
          <SourcesView
            sources={sources}
            jobs={jobs}
            onSyncSource={handleSyncSource}
            onTriggerFullScan={handleManualScan}
          />
        )}

        {activeTab === 'scans' && <ScanHistoryView scans={scans} />}

        {activeTab === 'settings' && (
          <SettingsView
            preferences={preferences}
            onUpdatePreferences={handleUpdatePreferences}
            onResetData={handleResetData}
          />
        )}
      </main>

      {/* Universal Drawer for detailed provenance inspection */}
      <JobDetailDrawer
        job={selectedJobForDrawer}
        isOpen={selectedJobForDrawer !== null}
        isSaved={selectedJobForDrawer ? savedJobIds.includes(selectedJobForDrawer.id) : false}
        onClose={() => setSelectedJobForDrawer(null)}
        onToggleSave={handleToggleSave}
        onTrackApplication={jobId => {
          handleTrackApplication(jobId)
          setSelectedJobForDrawer(null)
        }}
      />
    </div>
  )
}

export default App
