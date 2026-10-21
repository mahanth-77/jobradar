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
  Clock,
  Compass,
} from 'lucide-react'
import type { JobListing, VerificationStatus, RemoteEligibility } from '../../types/job'
import { getLinkActionDescriptor } from '../../services/verification/urlVerifier'
import { getStrictEligibilityLabel, isIndiaEligible } from '../../services/verification/eligibilityClassifier'
import { getJobPostingDateInfo } from '../../services/verification/dateHelper'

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
  const linkDescriptor = getLinkActionDescriptor(
    job.destinationType,
    job.verificationStatus,
    job.isSampleData
  )

  const postingDateInfo = getJobPostingDateInfo(job)

  const renderVerificationBadge = (status: VerificationStatus) => {
    switch (status) {
      case 'Verified':
        return (
          <span className="badge-status badge-verified" title="Official source listing confirmed; direct job URL verified reachable. Application intake subject to employer capacity.">
            <CheckCircle2 size={12} />
            <span>Verified Listing</span>
          </span>
        )
      case 'Needs recheck':
        return (
          <span className="badge-status badge-recheck" title={job.lastVerificationResult}>
            <AlertTriangle size={12} />
            <span>Needs recheck</span>
          </span>
        )
      case 'Closed':
        return (
          <span className="badge-status badge-closed" title={job.closureEvidence || 'Job is closed on source'}>
            <XCircle size={12} />
            <span>Closed</span>
          </span>
        )
      case 'Source error':
        return (
          <span className="badge-status badge-error" title={job.lastVerificationResult}>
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

  const renderDestinationBadge = () => {
    switch (job.destinationType) {
      case 'exact_job_page':
        return (
          <span className="job-pill" style={{ color: 'var(--accent-emerald)', borderColor: 'rgba(16, 185, 129, 0.3)' }} title="Application page verified: Link opens specific requisition on employer platform">
            <Compass size={11} />
            <span>Application page verified</span>
          </span>
        )
      case 'careers_homepage':
        return (
          <span className="job-pill" style={{ color: 'var(--accent-amber)', borderColor: 'rgba(245, 158, 11, 0.3)' }} title="Careers page only: Direct requisition link unavailable; opens company careers homepage">
            <Compass size={11} />
            <span>Careers page only</span>
          </span>
        )
      case 'search_results_page':
        return (
          <span className="job-pill" style={{ color: 'var(--accent-cyan)', borderColor: 'rgba(56, 189, 248, 0.3)' }} title="Opens search results page on employer portal">
            <Compass size={11} />
            <span>Search page only</span>
          </span>
        )
      case 'unreachable':
        return (
          <span className="job-pill" style={{ color: 'var(--accent-rose)', borderColor: 'rgba(244, 63, 94, 0.3)' }} title="External domain is not reachable">
            <AlertOctagon size={11} />
            <span>Inaccessible URL</span>
          </span>
        )
      default:
        return null
    }
  }

  const formattedDeadline = job.deadline
    ? new Date(job.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null

  const formattedLastChecked = new Date(job.lastCheckedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })

  const isClosed = job.verificationStatus === 'Closed'

  return (
    <div
      className={`job-card ${job.isExperienceUnspecified ? 'unspecified-warning' : ''} ${isClosed ? 'closed-card' : ''}`}
      onClick={() => onSelectJob(job)}
    >
      <div className="job-card-header">
        <div className="job-employer-title-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="job-employer-name">{job.employer}</span>
            {job.isSampleData ? (
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  padding: '1px 5px',
                  borderRadius: '3px',
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: 'var(--accent-amber)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                }}
              >
                Sample Data
              </span>
            ) : (
              <span
                style={{
                  fontSize: '9.5px',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  padding: '1px 5px',
                  borderRadius: '3px',
                  background: 'rgba(56, 189, 248, 0.15)',
                  color: 'var(--accent-cyan)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                }}
                title="Ingested live from official public API"
              >
                Live API Record
              </span>
            )}
          </div>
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

      {/* Pill Row: Experience, Location, Type, Destination */}
      <div className="job-pill-row">
        {(() => {
          const strictLabel = getStrictEligibilityLabel(job)
          if (strictLabel === 'Closed/unavailable') {
            return (
              <span className="job-pill" style={{ color: 'var(--accent-rose)', borderColor: 'rgba(244, 63, 94, 0.4)', background: 'rgba(244, 63, 94, 0.08)', fontWeight: 600 }}>
                Closed/unavailable
              </span>
            )
          }
          if (strictLabel === 'Internship — enrollment required') {
            return (
              <span className="job-pill" style={{ color: '#c084fc', borderColor: 'rgba(192, 132, 252, 0.4)', background: 'rgba(192, 132, 252, 0.08)', fontWeight: 600 }}>
                🎓 Internship — enrollment required
              </span>
            )
          }
          if (strictLabel === 'Confirmed fresher/new-grad') {
            return (
              <span className="job-pill" style={{ color: 'var(--accent-cyan)', borderColor: 'rgba(56, 189, 248, 0.4)', background: 'rgba(56, 189, 248, 0.08)', fontWeight: 600 }}>
                <GraduationCap size={12} color="var(--accent-cyan)" />
                <span>Confirmed fresher/new-grad</span>
              </span>
            )
          }
          if (strictLabel === 'Early-career — experience required') {
            return (
              <span className="job-pill" style={{ color: 'var(--accent-emerald)', borderColor: 'rgba(16, 185, 129, 0.4)', background: 'rgba(16, 185, 129, 0.08)', fontWeight: 500 }}>
                <span>Early-career — experience required</span>
              </span>
            )
          }
          if (strictLabel === 'Manual review') {
            return (
              <span className="job-pill" style={{ color: 'var(--accent-amber)', borderColor: 'rgba(245, 158, 11, 0.4)', background: 'rgba(245, 158, 11, 0.08)', fontWeight: 500 }}>
                Manual review
              </span>
            )
          }
          return (
            <span className="pill-unspecified-warning" title="Experience requirement is missing or unclear in original posting. Never assume qualification.">
              <span>Experience not specified</span>
              <span style={{ opacity: 0.85, fontWeight: 400 }}> — fresher eligibility unconfirmed</span>
            </span>
          )
        })()}

        {renderRemoteBadge(job.remoteEligibility)}
        {renderDestinationBadge()}

        <span className="job-pill">
          {job.location}
        </span>

        {(job.category === 'java_backend' || job.tags.includes('Java / Spring') || /(?:java|spring\s*boot)/i.test(job.title)) && (
          <span className="job-pill" style={{ color: '#fb923c', borderColor: 'rgba(251, 146, 60, 0.4)', background: 'rgba(251, 146, 60, 0.1)' }}>
            ☕ Java / Spring
          </span>
        )}

        {(job.eligibility?.accepts2026Grads || job.experienceLevel === '2026_graduate') && (
          <span className="job-pill" style={{ color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)', background: 'rgba(56, 189, 248, 0.1)', fontWeight: 600 }}>
            🎓 2026 Batch
          </span>
        )}

        {isIndiaEligible(job) && (
          <span className="job-pill" style={{ color: '#34d399', borderColor: 'rgba(52, 211, 153, 0.35)', background: 'rgba(52, 211, 153, 0.08)' }}>
            🇮🇳 India Eligible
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

      {/* Provenance & Verified Link Footer */}
      <div className="job-card-footer">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title="Provenance source name">
            <ShieldCheck size={13} color="var(--text-muted)" />
            <span>{job.sourceName}</span>
          </div>
          {postingDateInfo.isKnown ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--accent-cyan)' }} title={`Original posting date: ${postingDateInfo.postingDate}`}>
              <Calendar size={11} />
              <span>{postingDateInfo.displayLabel}</span>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-muted)' }} title="Original posting date was not provided in public ATS API">
              <Calendar size={11} />
              <span>Date: Unspecified</span>
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-muted)' }} title={`Crawler verified: ${new Date(job.lastCheckedAt).toLocaleString()}`}>
            <Clock size={11} />
            <span>Verified: {formattedLastChecked}</span>
          </div>
        </div>

        {linkDescriptor.isEnabled ? (
          <a
            href={job.originalSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="provenance-link"
            onClick={e => e.stopPropagation()}
            title={linkDescriptor.badgeText || 'Open link'}
          >
            <span>{linkDescriptor.label}</span>
            <ExternalLink size={12} />
          </a>
        ) : (
          <span
            style={{ fontSize: '11.5px', color: 'var(--accent-rose)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            title={linkDescriptor.disabledReason}
          >
            <XCircle size={12} />
            <span>{linkDescriptor.label}</span>
          </span>
        )}
      </div>
    </div>
  )
}
