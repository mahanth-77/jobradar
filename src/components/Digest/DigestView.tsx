import React, { useEffect, useState } from 'react'
import { AlertTriangle, ArrowUpRight, Bookmark, CheckCircle2, Clock3, Info, Plus, RefreshCw, RadioTower, Sparkles, XCircle } from 'lucide-react'
import type { DailyDigest, JobDigestItem } from '../../types/digest'
import { jobRepository } from '../../services/storage/jobRepository'
import { getFeedUrl } from '../../utils/feedUrl'
import { isPublishedCatalog } from '../../utils/publishedCatalog'

interface DigestViewProps {
  initialDigest?: DailyDigest
  onToggleSaveJob: (jobId: string) => void
  onTrackApplication: (jobId: string) => void
  savedJobIds: string[]
}
type DigestSection = 'freshers' | 'india' | 'new' | 'changed' | 'closed' | 'unspecified' | 'sources'
const sections: { id: DigestSection; label: string }[] = [
  { id: 'new', label: 'Newly discovered' }, { id: 'changed', label: 'Changed' },
  { id: 'india', label: 'India eligible' }, { id: 'freshers', label: '2026 graduate / fresher' },
  { id: 'unspecified', label: 'Experience unspecified' }, { id: 'closed', label: 'Closed' },
  { id: 'sources', label: 'Source report' },
]
const formatDate = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString()
}
const isDigestStale = (value: DailyDigest) => {
  const generatedAt = new Date(value.generatedAt).getTime()
  return !Number.isFinite(generatedAt) || Date.now() - generatedAt > 28 * 3600 * 1000
}
const outcomeLabel = (outcome: DailyDigest['overallOutcome']) =>
  outcome === 'success' ? 'Complete' : outcome === 'partial_failure' ? 'Partial' : 'Failed'

export const DigestView: React.FC<DigestViewProps> = ({ initialDigest, onToggleSaveJob, onTrackApplication, savedJobIds }) => {
  const [digest, setDigest] = useState<DailyDigest | null>(initialDigest || null)
  const [isFeedStale, setIsFeedStale] = useState(false)
  const [isLoading, setIsLoading] = useState(!initialDigest)
  const [isSyncingFeed, setIsSyncingFeed] = useState(false)
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null)
  const [activeSection, setActiveSection] = useState<DigestSection>('freshers')

  useEffect(() => {
    if (initialDigest) {
      setDigest(initialDigest)
      setIsFeedStale(isDigestStale(initialDigest))
      setIsLoading(false)
      return
    }
    let cancelled = false
    const loadDigest = async () => {
      setIsLoading(true)
      try {
        const response = await fetch(getFeedUrl('latest-digest.json'), { cache: 'no-cache' })
        if (response.ok) {
          const data = (await response.json()) as DailyDigest
          if (!cancelled) {
            setDigest(data)
            setIsFeedStale(isDigestStale(data))
          }
          await jobRepository.getLatestRemoteDigest()
          return
        }
      } catch {
        // Use the last digest reconciled into local storage when the published feed is unavailable.
      }
      try {
        const stored = await jobRepository.getLatestRemoteDigest<DailyDigest>()
        if (!cancelled && stored) {
          setDigest(stored)
          setIsFeedStale(isDigestStale(stored))
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void loadDigest().finally(() => { if (!cancelled) setIsLoading(false) })
    return () => { cancelled = true }
  }, [initialDigest])

  const handleSyncRemoteFeed = async () => {
    setIsSyncingFeed(true)
    setSyncStatusMsg('Checking the published feed…')
    try {
      const responses = await Promise.all([
        fetch(getFeedUrl('latest-jobs.json'), { cache: 'no-cache' }),
        fetch(getFeedUrl('latest-digest.json'), { cache: 'no-cache' }),
      ])
      if (!responses[0].ok) throw new Error('Jobs feed returned HTTP ' + responses[0].status)
      const remoteJobs: unknown = await responses[0].json()
      if (!isPublishedCatalog(remoteJobs)) throw new Error('Published jobs feed has an invalid shape')
      let remoteDigest: DailyDigest | undefined
      if (responses[1].ok) {
        remoteDigest = (await responses[1].json()) as DailyDigest
        setDigest(remoteDigest)
        setIsFeedStale(isDigestStale(remoteDigest))
      }
      const result = await jobRepository.reconcileRemoteFeed(remoteJobs, remoteDigest)
      setSyncStatusMsg('Feed reconciled: ' + result.inserted + ' new and ' + result.updated + ' updated records.')
    } catch (error) {
      setSyncStatusMsg('Feed check failed: ' + (error instanceof Error ? error.message : String(error)))
    } finally {
      setIsSyncingFeed(false)
    }
  }

  const renderJobList = (items: JobDigestItem[], emptyNotice: string) => {
    if (!items.length) return <div className="digest-empty" role="status"><Info size={20} aria-hidden="true" /><p>{emptyNotice}</p></div>
    return <ol className="digest-record-list">{items.map((item, index) => {
      const isSaved = savedJobIds.includes(item.id)
      return <li className="digest-record" key={item.id}>
        <span className="digest-record-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
        <div className="digest-record-main">
          <div className="digest-record-meta"><span className="digest-employer">{item.employer}</span><span>{item.sourceName}</span>{item.accepts2026Grads && <span className="digest-evidence-tag">2026 eligible</span>}</div>
          <h3>{item.title}</h3>
          <p className="digest-record-facts"><span>{item.location}</span><span>{item.workArrangement.replaceAll('_', ' ')}</span><span>{item.experienceLabel}</span></p>
          {item.changeSummary && <p className="digest-change-note"><strong>Change recorded:</strong> {item.changeSummary}</p>}
          {item.closureEvidence && <p className="digest-closure-note"><strong>Closure evidence:</strong> {item.closureEvidence}</p>}
          <p className="digest-record-source">Source record · {item.sourceJobId}</p>
        </div>
        <div className="digest-record-actions">
          <button type="button" className="digest-icon-action" onClick={() => onToggleSaveJob(item.id)} aria-label={isSaved ? 'Remove ' + item.title + ' from saved jobs' : 'Save ' + item.title} title={isSaved ? 'Remove saved job' : 'Save job'}><Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} aria-hidden="true" /></button>
          <button type="button" className="digest-icon-action" onClick={() => onTrackApplication(item.id)} aria-label={'Track ' + item.title} title="Track application"><Plus size={17} aria-hidden="true" /></button>
          <a className="digest-apply-link" href={item.applyUrl} target="_blank" rel="noopener noreferrer">Employer posting <ArrowUpRight size={14} aria-hidden="true" /></a>
        </div>
      </li>
    })}</ol>
  }

  if (isLoading) return <div className="digest-state" role="status"><RefreshCw className="spin" size={20} /><p>Loading the latest digest…</p></div>
  if (!digest) return <section className="digest-page">
    <header className="index-page-intro"><div><h1>Daily Digest</h1><p>A source-backed summary of the latest published discovery run.</p></div></header>
    <div className="digest-state digest-no-data"><Sparkles size={24} aria-hidden="true" /><h2>No digest has been published</h2><p>Check the published feed for the latest report.</p><button type="button" className="btn-secondary" onClick={handleSyncRemoteFeed} disabled={isSyncingFeed}><RefreshCw size={15} className={isSyncingFeed ? 'spin' : ''} /> Check published feed</button></div>
  </section>

  const sectionItems: Record<DigestSection, JobDigestItem[]> = {
    freshers: digest.eligible2026Freshers, india: digest.indiaEligibleRoles, new: digest.newlyDiscoveredJobs,
    changed: digest.materiallyChangedJobs, closed: digest.confirmedClosedJobs, unspecified: digest.unspecifiedExperienceRoles, sources: [],
  }
  const activeItems = sectionItems[activeSection]
  return <section className="digest-page">
    <header className="index-page-intro digest-intro">
      <div><p className="digest-edition-date">{formatDate(digest.generatedAt)}</p><h1>Daily Digest</h1><p>What the latest published discovery run found, changed, and could not verify.</p></div>
      <div className="digest-run-stamp"><span>SCAN RECORD</span><strong>{digest.scanId}</strong><small>Generated {formatDate(digest.generatedAt)}</small></div>
    </header>
    <div className="digest-run-status">
      <span className={'digest-outcome digest-outcome-' + digest.overallOutcome}>
        {digest.overallOutcome === 'success' ? <CheckCircle2 size={14} /> : digest.overallOutcome === 'partial_failure' ? <AlertTriangle size={14} /> : <XCircle size={14} />}
        {outcomeLabel(digest.overallOutcome)} run
      </span>
      <span><Clock3 size={13} /> {formatDate(digest.scanPeriodStart)} — {formatDate(digest.scanPeriodEnd)}</span>
      <button type="button" className="btn-secondary" onClick={handleSyncRemoteFeed} disabled={isSyncingFeed}><RefreshCw size={14} className={isSyncingFeed ? 'spin' : ''} /> {isSyncingFeed ? 'Checking…' : 'Reconcile feed'}</button>
    </div>
    {isFeedStale && <div className="digest-notice" role="status"><AlertTriangle size={16} /> This digest is more than 28 hours old or has an invalid generation date. It may not reflect the current published feed.</div>}
    {syncStatusMsg && <div className="digest-sync-message" role="status">{syncStatusMsg}</div>}
    <div className="digest-edition"><div className="digest-findings">
    <div className="digest-section-heading"><div><p className="index-eyebrow">OPPORTUNITY & SOURCE RECORDS</p><h2>Run findings</h2></div><span>{activeSection === 'sources' ? digest.sourcesAudited.length + ' sources' : activeItems.length + ' records'}</span></div>
    <nav className="digest-section-nav" aria-label="Digest sections">
      {sections.map(section => {
        const count = section.id === 'sources' ? digest.sourcesAudited.length : sectionItems[section.id].length
        return <button key={section.id} type="button" role="tab" aria-selected={activeSection === section.id} className={activeSection === section.id ? 'active' : ''} onClick={() => setActiveSection(section.id)}>{section.label}<span>{count}</span></button>
      })}
    </nav>
    {activeSection !== 'sources' && renderJobList(activeItems, 'No records were reported in this section for this scan.')}
    {activeSection === 'sources' && (digest.sourcesAudited.length === 0
      ? <div className="digest-empty" role="status"><RadioTower size={20} /><p>No source audit records were included in this digest.</p></div>
      : <ol className="digest-source-list">{digest.sourcesAudited.map(source => <li key={source.sourceId}>
        <div className="digest-source-heading"><strong>{source.sourceName}</strong><span className={'digest-outcome digest-outcome-' + source.outcome}>{source.outcome}</span></div>
        <div className="digest-source-metrics"><span>Fetched <strong>{source.itemsFetched}</strong></span><span>Ingested <strong>{source.validJobsIngested}</strong></span><span>New <strong>{source.newJobsAdded}</strong></span><span>Updated <strong>{source.existingJobsUpdated}</strong></span><span>Closed <strong>{source.jobsMarkedClosed}</strong></span></div>
        {source.errors.length > 0 && <p className="digest-source-errors">{source.errors.join('; ')}</p>}
      </li>)}</ol>)}
    </div>
    <aside className="digest-edition-notes" aria-label="Discovery run summary">
      <h2>Run totals</h2>
      <div className="digest-edition-totals">
<div><span>Active Verified</span><strong>{digest.summaryCounts.totalActiveJobs}</strong></div>
      <div><span>Newly discovered</span><strong>{digest.summaryCounts.newlyDiscoveredCount}</strong></div>
      <div><span>Material changes</span><strong>{digest.summaryCounts.materiallyChangedCount}</strong></div>
      <div><span>Confirmed Closed</span><strong>{digest.summaryCounts.confirmedClosedCount}</strong></div>
      <div><span>India eligible</span><strong>{digest.summaryCounts.indiaEligibleCount}</strong></div>
      <div><span>Experience unknown</span><strong>{digest.summaryCounts.unspecifiedExperienceCount}</strong></div>
      </div>
    {digest.sourceFailures.length > 0 && <section className="digest-failures"><h2><AlertTriangle size={16} /> Source failures recorded</h2><ul>{digest.sourceFailures.map(failure => <li key={failure.sourceId + ':' + failure.error}><strong>{failure.sourceName}</strong><span>{failure.error}</span></li>)}</ul></section>}
    </aside>
    </div>
  </section>
}
