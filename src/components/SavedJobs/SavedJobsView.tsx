import React from 'react'
import {
  Bookmark,
  Trash2,
  ExternalLink,
  PlusCircle,
  Download,
  Calendar,
  DollarSign,
  GraduationCap,
} from 'lucide-react'
import type { JobListing } from '../../types/job'

interface SavedJobsViewProps {
  savedJobs: JobListing[]
  onRemoveSaved: (jobId: string) => void
  onTrackApplication: (jobId: string) => void
  onSelectJob: (job: JobListing) => void
}

export const SavedJobsView: React.FC<SavedJobsViewProps> = ({
  savedJobs,
  onRemoveSaved,
  onTrackApplication,
  onSelectJob,
}) => {
  const exportSavedAsJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(savedJobs, null, 2))
    const downloadAnchor = document.createElement('a')
    downloadAnchor.setAttribute('href', dataStr)
    downloadAnchor.setAttribute('download', `jobradar-saved-${new Date().toISOString().split('T')[0]}.json`)
    document.body.appendChild(downloadAnchor)
    downloadAnchor.click()
    downloadAnchor.remove()
  }

  return (
    <div className="view-content-area">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Bookmarked Opportunities ({savedJobs.length})
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Listings you have flagged for preparation and application. Stored persistently in local storage.
          </p>
        </div>

        {savedJobs.length > 0 && (
          <button className="btn-secondary" onClick={exportSavedAsJson}>
            <Download size={14} />
            <span>Export JSON</span>
          </button>
        )}
      </div>

      {savedJobs.length === 0 ? (
        <div
          style={{
            padding: '60px 24px',
            textAlign: 'center',
            background: 'var(--bg-surface)',
            borderRadius: 'var(--radius-lg)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <Bookmark size={40} color="var(--text-muted)" />
          <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)' }}>
            No saved opportunities yet
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '420px' }}>
            Click the bookmark icon on any job in the Discover section to save it here for later review.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {savedJobs.map(job => (
            <div
              key={job.id}
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-lg)',
                padding: '16px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                cursor: 'pointer',
              }}
              onClick={() => onSelectJob(job)}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="job-employer-name">{job.employer}</span>
                  <span className="job-pill" style={{ fontSize: '11px' }}>
                    {job.location}
                  </span>
                </div>
                <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {job.title}
                </h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <GraduationCap size={13} color="var(--accent-cyan)" />
                    <span>{job.experienceLabel}</span>
                  </span>
                  {job.salary && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <DollarSign size={13} color="var(--accent-emerald)" />
                      <span className="font-mono">{job.salary.rawText}</span>
                    </span>
                  )}
                  {job.deadline && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Calendar size={13} color="var(--accent-amber)" />
                      <span>Deadline: {new Date(job.deadline).toLocaleDateString()}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                onClick={e => e.stopPropagation()}
              >
                <button
                  className="btn-primary"
                  onClick={() => onTrackApplication(job.id)}
                  title="Move to Application Tracker pipeline"
                >
                  <PlusCircle size={14} />
                  <span>Track Application</span>
                </button>

                {(() => {
                  const isClosed = job.verificationStatus === 'Closed'
                  if (isClosed) {
                    return (
                      <button
                        className="btn-secondary"
                        disabled
                        style={{ opacity: 0.6, cursor: 'not-allowed', color: 'var(--accent-rose)' }}
                        title="Posting closed on employer portal"
                      >
                        <span>Closed</span>
                      </button>
                    )
                  }
                  const label =
                    job.destinationType === 'careers_homepage'
                      ? 'Visit Careers'
                      : job.destinationType === 'search_results_page'
                      ? 'Search Portal'
                      : 'Apply'
                  return (
                    <a
                      href={job.employerApplyUrl || job.originalSourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary"
                      title={job.destinationType === 'careers_homepage' ? 'Opens company careers homepage' : 'Apply on official career page'}
                    >
                      <span>{label}</span>
                      <ExternalLink size={13} />
                    </a>
                  )
                })()}

                <button
                  className="btn-ghost"
                  style={{ color: 'var(--accent-rose)' }}
                  onClick={() => onRemoveSaved(job.id)}
                  title="Remove from saved"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
