import React, { useState, useEffect } from 'react'
import {
  Sparkles,
  MapPin,
  ExternalLink,
  GraduationCap,
  RefreshCw,
  Bookmark,
  PlusCircle,
  Info,
} from 'lucide-react'
import type { DailyDigest, JobDigestItem } from '../../types/digest'
import { jobRepository } from '../../services/storage/jobRepository'
import { getFeedUrl } from '../../utils/feedUrl'

interface DigestViewProps {
  initialDigest?: DailyDigest
  onToggleSaveJob: (jobId: string) => void
  onTrackApplication: (jobId: string) => void
  savedJobIds: string[]
}

type DigestSection =
  | 'freshers'
  | 'india'
  | 'new'
  | 'changed'
  | 'closed'
  | 'unspecified'
  | 'sources'

export const DigestView: React.FC<DigestViewProps> = ({
  initialDigest,
  onToggleSaveJob,
  onTrackApplication,
  savedJobIds,
}) => {
  const [digest, setDigest] = useState<DailyDigest | null>(initialDigest || null)
  const [isFeedStale, setIsFeedStale] = useState(false)
  const [isLoading, setIsLoading] = useState(!initialDigest)
  const [isSyncingFeed, setIsSyncingFeed] = useState(false)
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null)
  const [activeSection, setActiveSection] = useState<DigestSection>('freshers')

  const evaluateStaleness = (d: DailyDigest) => {
    const ageMs = Date.now() - new Date(d.generatedAt).getTime()
    setIsFeedStale(ageMs > 28 * 3600 * 1000)
  }

  const loadDigest = async () => {
    setIsLoading(true)
    try {
      // 1. First attempt to load persisted digest from public/data/latest-digest.json
      const res = await fetch(getFeedUrl('latest-digest.json'))
      if (res.ok) {
        const data = (await res.json()) as DailyDigest
        setDigest(data)
        evaluateStaleness(data)
        await jobRepository.getLatestRemoteDigest()
        return
      }
    } catch {
      // Fallback to storage
    }

    try {
      const stored = await jobRepository.getLatestRemoteDigest<DailyDigest>()
      if (stored) {
        setDigest(stored)
        evaluateStaleness(stored)
      }
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    if (!initialDigest) {
      loadDigest()
    }
  }, [initialDigest])

  const handleSyncRemoteFeed = async () => {
    setIsSyncingFeed(true)
    setSyncStatusMsg('Fetching latest remote scan feed...')
    try {
      const [jobsRes, digestRes] = await Promise.all([
        fetch(getFeedUrl('latest-jobs.json')),
        fetch(getFeedUrl('latest-digest.json')),
      ])

      if (!jobsRes.ok) {
        throw new Error(`Remote jobs feed returned HTTP ${jobsRes.status}`)
      }

      const remoteJobs = await jobsRes.json()
      let remoteDigest: DailyDigest | undefined
      if (digestRes.ok) {
        remoteDigest = (await digestRes.json()) as DailyDigest
        if (remoteDigest) {
          setDigest(remoteDigest)
        }
      }

      const outcome = await jobRepository.reconcileRemoteFeed(remoteJobs, remoteDigest)
      setSyncStatusMsg(`Successfully reconciled remote feed: ${outcome.inserted} new, ${outcome.updated} updated`)
      setTimeout(() => setSyncStatusMsg(null), 5000)
    } catch (err: unknown) {
      setSyncStatusMsg(`Remote sync notice: ${err instanceof Error ? err.message : String(err)}`)
      setTimeout(() => setSyncStatusMsg(null), 5000)
    } finally {
      setIsSyncingFeed(false)
    }
  }

  if (isLoading) {
    return (
      <div className="empty-state">
        <RefreshCw className="spin" size={32} />
        <p>Loading latest daily opportunity digest...</p>
      </div>
    )
  }

  if (!digest) {
    return (
      <div className="empty-state">
        <Sparkles size={48} className="empty-icon" />
        <h3>No Daily Digest Generated Yet</h3>
        <p>
          Run a daily background scan with <code>npm run scan</code> or wait for the scheduled GitHub Actions workflow.
        </p>
        <button className="primary-btn" onClick={handleSyncRemoteFeed} disabled={isSyncingFeed}>
          <RefreshCw size={16} className={isSyncingFeed ? 'spin' : ''} />
          Check Remote Feed
        </button>
      </div>
    )
  }

  const renderJobList = (items: JobDigestItem[], emptyNotice: string) => {
    if (items.length === 0) {
      return (
        <div className="empty-state" style={{ padding: '32px 16px' }}>
          <Info size={32} />
          <p>{emptyNotice}</p>
        </div>
      )
    }

    return (
      <div className="digest-job-grid" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {items.map(item => {
          const isSaved = savedJobIds.includes(item.id)
          return (
            <div
              key={item.id}
              className="job-card"
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '8px',
                padding: '16px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{item.employer}</span>
                    <span className="source-tag" style={{ fontSize: '11px', padding: '2px 6px', background: 'var(--color-bg)', borderRadius: '4px' }}>
                      {item.sourceName}
                    </span>
                    {item.accepts2026Grads && (
                      <span className="badge badge-success" style={{ fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <GraduationCap size={12} /> 2026 Eligible
                      </span>
                    )}
                  </div>
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '16px', fontWeight: 600 }}>{item.title}</h3>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    className={`btn-icon ${isSaved ? 'active' : ''}`}
                    onClick={() => onToggleSaveJob(item.id)}
                    title={isSaved ? 'Remove from Saved' : 'Save Job'}
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: isSaved ? 'var(--color-accent)' : 'inherit' }}
                  >
                    <Bookmark size={18} fill={isSaved ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    className="btn-icon"
                    onClick={() => onTrackApplication(item.id)}
                    title="Track in Kanban"
                    style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
                  >
                    <PlusCircle size={18} />
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '12px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <MapPin size={14} /> {item.location} ({item.workArrangement})
                </span>
                <span>•</span>
                <span>Experience: {item.experienceLabel}</span>
              </div>

              {item.changeSummary && (
                <div style={{ padding: '8px 12px', background: 'rgba(234, 179, 8, 0.1)', borderLeft: '3px solid #eab308', fontSize: '12px', marginBottom: '12px' }}>
                  <strong>Changes:</strong> {item.changeSummary}
                </div>
              )}

              {item.closureEvidence && (
                <div style={{ padding: '8px 12px', background: 'rgba(239, 68, 68, 0.1)', borderLeft: '3px solid #ef4444', fontSize: '12px', marginBottom: '12px' }}>
                  <strong>Closure Evidence:</strong> {item.closureEvidence}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '8px', borderTop: '1px solid var(--color-border)' }}>
                <a
                  href={item.applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="primary-btn"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '13px',
                    padding: '6px 12px',
                    textDecoration: 'none',
                  }}
                >
                  Apply Directly <ExternalLink size={14} />
                </a>
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="digest-view" style={{ maxWidth: '1000px', margin: '0 auto', padding: '20px' }}>
      {/* Header bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles size={24} style={{ color: 'var(--color-accent)' }} />
            Daily Opportunity Digest
          </h1>
          <p style={{ margin: '4px 0 0 0', color: 'var(--color-text-muted)', fontSize: '13px' }}>
            Automated scan report generated <strong>{new Date(digest.generatedAt).toLocaleString()}</strong> (Scan ID: <code>{digest.scanId}</code>)
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            className="secondary-btn"
            onClick={handleSyncRemoteFeed}
            disabled={isSyncingFeed}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} className={isSyncingFeed ? 'spin' : ''} />
            Reconcile Remote Feed
          </button>
        </div>
      </div>

      {syncStatusMsg && (
        <div style={{ padding: '10px 16px', background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '6px', marginBottom: '20px', fontSize: '13px' }}>
          {syncStatusMsg}
        </div>
      )}

      {isFeedStale && (
        <div style={{ padding: '10px 16px', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '6px', marginBottom: '20px', fontSize: '13px', color: 'var(--color-text)' }}>
          <strong>Notice:</strong> This feed was generated over 24 hours ago ({digest ? new Date(digest.generatedAt).toLocaleDateString() : ''}). The next scheduled background scan may be pending. You can click <strong>Reconcile Remote Feed</strong> or run <code>npm run scan</code>.
        </div>
      )}

      {/* Metric KPI cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: '12px',
          marginBottom: '24px',
        }}
      >
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '14px' }}>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Active Verified</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--color-text)' }}>{digest.summaryCounts.totalActiveJobs}</div>
        </div>
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '14px' }}>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Newly Discovered</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#10b981' }}>+{digest.summaryCounts.newlyDiscoveredCount}</div>
        </div>
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '14px' }}>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>2026 Freshers</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#6366f1' }}>{digest.summaryCounts.eligible2026FreshersCount}</div>
        </div>
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '14px' }}>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>India-Eligible</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#06b6d4' }}>{digest.summaryCounts.indiaEligibleCount}</div>
        </div>
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '14px' }}>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Unspecified Exp</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--color-text-muted)' }}>{digest.summaryCounts.unspecifiedExperienceCount}</div>
        </div>
        <div style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: '8px', padding: '14px' }}>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Confirmed Closed</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#ef4444' }}>{digest.summaryCounts.confirmedClosedCount}</div>
        </div>
      </div>

      {/* Navigation tabs for categories */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--color-border)', paddingBottom: '12px', marginBottom: '20px', overflowX: 'auto' }}>
        <button
          className={`filter-btn ${activeSection === 'freshers' ? 'active' : ''}`}
          onClick={() => setActiveSection('freshers')}
          style={{ padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer' }}
        >
          🎓 2026 Freshers ({digest.eligible2026Freshers.length})
        </button>
        <button
          className={`filter-btn ${activeSection === 'india' ? 'active' : ''}`}
          onClick={() => setActiveSection('india')}
          style={{ padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer' }}
        >
          🇮🇳 India-Eligible ({digest.indiaEligibleRoles.length})
        </button>
        <button
          className={`filter-btn ${activeSection === 'new' ? 'active' : ''}`}
          onClick={() => setActiveSection('new')}
          style={{ padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer' }}
        >
          ✨ Newly Discovered ({digest.newlyDiscoveredJobs.length})
        </button>
        <button
          className={`filter-btn ${activeSection === 'changed' ? 'active' : ''}`}
          onClick={() => setActiveSection('changed')}
          style={{ padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer' }}
        >
          📝 Changed ({digest.materiallyChangedJobs.length})
        </button>
        <button
          className={`filter-btn ${activeSection === 'closed' ? 'active' : ''}`}
          onClick={() => setActiveSection('closed')}
          style={{ padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer' }}
        >
          🔒 Closed ({digest.confirmedClosedJobs.length})
        </button>
        <button
          className={`filter-btn ${activeSection === 'unspecified' ? 'active' : ''}`}
          onClick={() => setActiveSection('unspecified')}
          style={{ padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer' }}
        >
          ❓ Unspecified Exp ({digest.unspecifiedExperienceRoles.length})
        </button>
        <button
          className={`filter-btn ${activeSection === 'sources' ? 'active' : ''}`}
          onClick={() => setActiveSection('sources')}
          style={{ padding: '6px 14px', borderRadius: '20px', fontSize: '13px', cursor: 'pointer' }}
        >
          📡 Sources ({digest.sourcesAudited.length})
        </button>
      </div>

      {/* Tab content display */}
      {activeSection === 'freshers' &&
        renderJobList(
          digest.eligible2026Freshers,
          'No opportunities currently marked with explicit 2026 fresher eligibility.'
        )}

      {activeSection === 'india' &&
        renderJobList(
          digest.indiaEligibleRoles,
          'No active listings currently matched India residency or worldwide remote scope.'
        )}

      {activeSection === 'new' &&
        renderJobList(
          digest.newlyDiscoveredJobs,
          'No newly discovered jobs in this scan cycle. Catalog is fully up to date.'
        )}

      {activeSection === 'changed' &&
        renderJobList(
          digest.materiallyChangedJobs,
          'No material job title, description, or eligibility changes detected in this cycle.'
        )}

      {activeSection === 'closed' &&
        renderJobList(
          digest.confirmedClosedJobs,
          'No requisitions confirmed closed in this cycle.'
        )}

      {activeSection === 'unspecified' &&
        renderJobList(
          digest.unspecifiedExperienceRoles,
          'No roles with unspecified experience criteria.'
        )}

      {activeSection === 'sources' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {digest.sourcesAudited.map(source => (
            <div
              key={source.sourceId}
              style={{
                background: 'var(--color-surface)',
                border: '1px solid var(--color-border)',
                borderRadius: '8px',
                padding: '16px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '15px' }}>{source.sourceName}</h3>
                <span
                  style={{
                    padding: '3px 8px',
                    borderRadius: '4px',
                    fontSize: '12px',
                    fontWeight: 600,
                    background: source.outcome === 'success' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    color: source.outcome === 'success' ? '#10b981' : '#ef4444',
                  }}
                >
                  {source.outcome.toUpperCase()}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: 'var(--color-text-muted)' }}>
                <span>Fetched: <strong>{source.itemsFetched}</strong></span>
                <span>Ingested: <strong>{source.validJobsIngested}</strong></span>
                <span>New: <strong>+{source.newJobsAdded}</strong></span>
                <span>Closed: <strong>{source.jobsMarkedClosed}</strong></span>
              </div>
              {source.errors.length > 0 && (
                <div style={{ marginTop: '8px', fontSize: '12px', color: '#ef4444' }}>
                  {source.errors.join('; ')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
