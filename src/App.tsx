import { useState, useEffect, useRef } from 'react'
import type { ActiveTab } from './components/Layout/Sidebar'
import { WorkflowNavigation } from './components/Layout/WorkflowNavigation'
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
import { isPublishedCatalog, type PublishedCatalogState } from './utils/publishedCatalog'
import type { JobListing } from './types/job'
import type { JobApplication, ApplicationStage, CandidatePreferences } from './types/application'
import type { JobSource } from './types/source'
import type { ScanHistoryEntry } from './types/scan'

import { discoveryEngine } from './services/connectors/discoveryEngine'

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover')
  const [wideReader, setWideReader] = useState(false)
  useEffect(() => {
    if (!window.matchMedia) return
    const desktop = window.matchMedia('(min-width: 1000px)')
    const update = () => setWideReader(desktop.matches)
    update()
    desktop.addEventListener('change', update)
    return () => desktop.removeEventListener('change', update)
  }, [])
  const [discoverInitialQuery, setDiscoverInitialQuery] = useState('')
  const [personalDataResetCount, setPersonalDataResetCount] = useState(0)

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
  const [catalogState, setCatalogState] = useState<PublishedCatalogState>('uninitialized')
  const pendingCatalog = useRef<Promise<void> | null>(null)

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

  const hydrateRemoteFeed = () => {
    if (pendingCatalog.current) return pendingCatalog.current
    setCatalogState('loading')

    const request = (async () => {
      try {
        const response = await fetch(getFeedUrl('latest-jobs.json'), {
          cache: 'no-cache',
          signal: AbortSignal.timeout(30_000),
        })
        if (!response.ok) throw new Error('Published catalog request failed')
        const remoteJobs: unknown = await response.json()
        if (!isPublishedCatalog(remoteJobs)) throw new Error('Invalid published catalog')

        // A genuinely empty shared catalog does not replace this browser's jobs.
        if (remoteJobs.length > 0) {
          let remoteDigest: unknown
          try {
            const digestResponse = await fetch(getFeedUrl('latest-digest.json'), {
              signal: AbortSignal.timeout(5_000),
            })
            if (digestResponse.ok) remoteDigest = await digestResponse.json()
          } catch {
            // The optional digest does not determine the catalog state.
          }
          await jobRepository.reconcileRemoteFeed(remoteJobs, remoteDigest)
          await refreshAllData()
        }
        document.body.setAttribute('data-feed-hydrated', 'true')
        setCatalogState(remoteJobs.length ? 'loaded' : 'empty')
      } catch {
        setCatalogState('failed')
      }
    })().finally(() => {
      pendingCatalog.current = null
    })
    pendingCatalog.current = request
    return request
  }

  useEffect(() => {
    void refreshAllData()
      .catch(error => console.warn('[JobRadar] Could not read local data:', error))
      .then(hydrateRemoteFeed)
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

  const handleResetPersonalData = async () => {
    if (!window.confirm('Permanently delete bookmarks, application tracking records, notes, and custom preferences stored in this browser?')) return

    await pendingCatalog.current
    await jobRepository.resetPersonalData()
    setSelectedJobForDrawer(null)
    document.body.removeAttribute('data-feed-hydrated')
    await refreshAllData()
    setPersonalDataResetCount(count => count + 1)
    await hydrateRemoteFeed()
  }

  const handleUpdatePreferences = async (newPrefs: Partial<CandidatePreferences>) => {
    const updated = await jobRepository.updateCandidatePreferences(newPrefs)
    setPreferences(updated)
  }

  const savedJobsList = jobs.filter(j => savedJobIds.includes(j.id))

  if (isLoading) {
    return (
      <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg-app)', color: 'var(--accent-cyan)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '32px', height: '32px', border: '3px solid rgba(56, 189, 248, 0.2)', borderTopColor: 'var(--accent-cyan)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          <span style={{ fontSize: '13px', fontFamily: 'var(--font-mono)' }}>Initializing JobRadar...</span>
        </div>
      </div>
    )
  }

  const inlineReader = wideReader && ['discover', 'saved', 'tracker'].includes(activeTab)
  const reader = inlineReader && !selectedJobForDrawer
    ? <div className="reader-start"><h2>Read a role</h2><p>Select a job to review the employer posting, eligibility, and verification details.</p></div>
    : <JobDetailDrawer
    job={selectedJobForDrawer}
    isOpen={selectedJobForDrawer !== null}
    isSaved={selectedJobForDrawer ? savedJobIds.includes(selectedJobForDrawer.id) : false}
    inline={inlineReader}
    onClose={() => setSelectedJobForDrawer(null)}
    onToggleSave={handleToggleSave}
    onTrackApplication={jobId => {
      handleTrackApplication(jobId)
      setSelectedJobForDrawer(null)
    }}
  />

  return (
    <div className="workflow-shell">
      <WorkflowNavigation active={activeTab} onNavigate={tab => {
        setSelectedJobForDrawer(null)
        setActiveTab(tab)
      }} />
      <main className="workflow-main">
        {activeTab === 'discover' && (
          <DiscoverView
            jobs={jobs}
            catalogState={catalogState}
            onRetryCatalog={hydrateRemoteFeed}
            savedJobIds={savedJobIds}
            initialSearchQuery={discoverInitialQuery}
            onSelectJob={setSelectedJobForDrawer}
            reader={inlineReader ? reader : undefined}
            selectedJobId={selectedJobForDrawer?.id}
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
            reader={inlineReader ? reader : undefined}
            onRemoveSaved={handleToggleSave}
            onTrackApplication={handleTrackApplication}
            onSelectJob={setSelectedJobForDrawer}
          />
        )}

        {activeTab === 'tracker' && (
          <TrackerView
            applications={applications}
            reader={inlineReader && selectedJobForDrawer ? reader : undefined}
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
            key={personalDataResetCount}
            preferences={preferences}
            onUpdatePreferences={handleUpdatePreferences}
            onResetPersonalData={handleResetPersonalData}
          />
        )}
      </main>

      {!inlineReader && reader}
    </div>
  )
}

export default App
