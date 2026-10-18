import React from 'react'
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  AlertOctagon,
  Globe,
  MapPin,
  Calendar,
  DollarSign,
  ExternalLink,
  ShieldCheck,
  GraduationCap,
} from 'lucide-react'
import type { JobListing, VerificationStatus, RemoteEligibility } from '../../types/job'

interface JobCardProps {
  job: JobListing
  isSaved: boolean
  onToggleSave: (jobId: string) => void
  onSelectJob: (job: JobListing) => void
}

export const JobCard: React.FC<JobCardProps> = ({
  job,
  isSaved,
  onToggleSave,
  onSelectJob,
}) => {
  const renderVerificationBadge = (status: VerificationStatus) => {
    switch (status) {
      case 'Verified':
        return (
          <span className="badge-status badge-verified" title="Job verified open with authentic application link">
            <CheckCircle2 size={12} />
            <span>Verified</span>
          </span>
        )
      case 'Needs recheck':
        return (
          <span className="badge-status badge-recheck" title="Listing requires review or missing qualification details">
            <AlertTriangle size={12} />
            <span>Needs recheck</span>
          </span>
        )
      case 'Closed':
        return (
          <span className="badge-status badge-closed" title="Authoritatively closed on source portal">
            <XCircle size={12} />
            <span>Closed</span>
          </span>
        )
      case 'Source error':
        return (
          <span className="badge-status badge-error" title="Source endpoint returned error during last check">
            <AlertOctagon size={12} />
            <span>Source error</span>
          </span>
        )
    }
  }

  const renderRemoteBadge = (remote: RemoteEligibility) => {
    switch (remote) {
      case 'open_worldwide':
        return (
          <span className="job-pill" style={{ color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.3)' }}>
            <Globe size={11} />
            <span>Remote (Worldwide Eligible)</span>
          </span>
        )
      case 'india_only':
        return (
          <span className="job-pill" style={{ color: '#34d399', borderColor: 'rgba(52, 211, 153, 0.3)' }}>
            <MapPin size={11} />
            <span>Remote (India Only)</span>
          </span>
        )
      case 'restricted_regions':
        return (
          <span className="job-pill" style={{ color: '#fbbf24', borderColor: 'rgba(251, 191, 36, 0.3)' }}>
            <Globe size={11} />
            <span>Remote (Country/TZ Restricted)</span>
          </span>
        )
      case 'not_remote':
        return (
          <span className="job-pill">
            <MapPin size={11} />
            <span>{job.workArrangement === 'hybrid' ? 'Hybrid' : 'On-Site'}</span>
          </span>
        )
    }
  }

  const formattedDeadline = job.deadline
    ? new Date(job.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null

  const isClosed = job.verificationStatus === 'Closed'

  return (
    <div
      className={`job-card ${job.isExperienceUnspecified ? 'unspecified-warning' : ''} ${isClosed ? 'closed-card' : ''}`}
      onClick={() => onSelectJob(job)}
    >
      <div className="job-card-header">
        <div className="job-employer-title-group">
          <div className="job-employer-name">{job.employer}</div>
          <h2 className="job-title-text">{job.title}</h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {renderVerificationBadge(job.verificationStatus)}
          <button
            className="btn-ghost"
            style={{ padding: '4px' }}
            title={isSaved ? 'Remove from saved' : 'Save job'}
            onClick={e => {
              e.stopPropagation()
              onToggleSave(job.id)
            }}
          >
            {isSaved ? (
              <BookmarkCheck size={18} color="var(--accent-cyan)" />
            ) : (
              <Bookmark size={18} />
            )}
          </button>
        </div>
      </div>

      {/* Pill Row: Experience, Location, Type */}
      <div className="job-pill-row">
        {job.isExperienceUnspecified ? (
          <span className="pill-unspecified-warning" title="Experience requirement is missing or unclear in original posting. Never assume qualification.">
            Experience not specified
          </span>
        ) : (
          <span className="job-pill" style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
            <GraduationCap size={12} color="var(--accent-cyan)" />
            <span>{job.experienceLabel}</span>
          </span>
        )}

        {renderRemoteBadge(job.remoteEligibility)}

        <span className="job-pill">
          {job.location}
        </span>

        {job.employmentType === 'internship' && (
          <span className="job-pill" style={{ color: '#c084fc', borderColor: 'rgba(192, 132, 252, 0.3)' }}>
            Internship
          </span>
        )}
      </div>

      {/* Description Excerpt */}
      <p className="job-description-excerpt">{job.description}</p>

      {/* Salary & Deadline if evidence backed */}
      {(job.salary || formattedDeadline) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', fontSize: '12px', color: 'var(--text-secondary)' }}>
          {job.salary && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title="Verified salary from posting">
              <DollarSign size={13} color="var(--accent-emerald)" />
              <span className="font-mono">{job.salary.rawText}</span>
            </div>
          )}
          {formattedDeadline && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title="Application deadline">
              <Calendar size={13} color="var(--accent-amber)" />
              <span>Deadline: <strong className="font-mono">{formattedDeadline}</strong></span>
            </div>
          )}
        </div>
      )}

      {/* Provenance Footer */}
      <div className="job-card-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }} title="Provenance source name">
          <ShieldCheck size={13} color="var(--text-muted)" />
          <span>Source: <strong>{job.sourceName}</strong></span>
        </div>

        <a
          href={job.originalSourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="provenance-link"
          onClick={e => e.stopPropagation()}
          title="Direct link to official posting (preserves provenance)"
        >
          <span>Official Link</span>
          <ExternalLink size={12} />
        </a>
      </div>
    </div>
  )
}
