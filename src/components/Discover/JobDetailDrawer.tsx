import React, { useState } from 'react'
import {
  X,
  ExternalLink,
  ShieldCheck,
  Bookmark,
  BookmarkCheck,
  PlusCircle,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  AlertOctagon,
  Calendar,
  DollarSign,
  Code2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import type { JobListing } from '../../types/job'

interface JobDetailDrawerProps {
  job: JobListing | null
  isOpen: boolean
  isSaved: boolean
  onClose: () => void
  onToggleSave: (jobId: string) => void
  onTrackApplication: (jobId: string) => void
}

export const JobDetailDrawer: React.FC<JobDetailDrawerProps> = ({
  job,
  isOpen,
  isSaved,
  onClose,
  onToggleSave,
  onTrackApplication,
}) => {
  const [showRawJson, setShowRawJson] = useState(false)

  if (!isOpen || !job) return null

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer-panel"
        onClick={e => e.stopPropagation()}
        aria-label="Job details panel"
      >
        <div className="drawer-header">
          <div>
            <div className="job-employer-name">{job.employer}</div>
            <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
              {job.title}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
              <span className="job-pill font-mono" style={{ fontSize: '11px' }}>
                ID: {job.sourceJobId}
              </span>
              <span className="job-pill" style={{ fontSize: '11px' }}>
                {job.location}
              </span>
            </div>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Close details">
            <X size={20} />
          </button>
        </div>

        <div className="drawer-content">
          {/* Action Row */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <a
              href={job.employerApplyUrl || job.originalSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
              style={{ textDecoration: 'none' }}
            >
              <span>Apply on Employer Portal</span>
              <ExternalLink size={14} />
            </a>

            <button
              className="btn-secondary"
              onClick={() => onToggleSave(job.id)}
            >
              {isSaved ? <BookmarkCheck size={14} color="var(--accent-cyan)" /> : <Bookmark size={14} />}
              <span>{isSaved ? 'Saved in JobRadar' : 'Save Opportunity'}</span>
            </button>

            <button
              className="btn-secondary"
              onClick={() => onTrackApplication(job.id)}
            >
              <PlusCircle size={14} />
              <span>Track in Pipeline</span>
            </button>
          </div>

          {/* Verification Status & Provenance Alert */}
          <div
            style={{
              padding: '14px',
              borderRadius: 'var(--radius-md)',
              background:
                job.verificationStatus === 'Verified'
                  ? 'rgba(16, 185, 129, 0.08)'
                  : job.verificationStatus === 'Closed'
                  ? 'rgba(244, 63, 94, 0.08)'
                  : 'rgba(245, 158, 11, 0.08)',
              border: `1px solid ${
                job.verificationStatus === 'Verified'
                  ? 'rgba(16, 185, 129, 0.3)'
                  : job.verificationStatus === 'Closed'
                  ? 'rgba(244, 63, 94, 0.3)'
                  : 'rgba(245, 158, 11, 0.3)'
              }`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px' }}>
              {job.verificationStatus === 'Verified' && <CheckCircle2 size={16} color="var(--accent-emerald)" />}
              {job.verificationStatus === 'Closed' && <XCircle size={16} color="var(--accent-rose)" />}
              {job.verificationStatus === 'Needs recheck' && <AlertTriangle size={16} color="var(--accent-amber)" />}
              {job.verificationStatus === 'Source error' && <AlertOctagon size={16} color="var(--accent-rose)" />}
              <span>Verification Status: {job.verificationStatus}</span>
            </div>
            <div style={{ marginTop: '6px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
              {job.lastVerificationResult}
            </div>
            {job.closureEvidence && (
              <div style={{ marginTop: '6px', fontSize: '12.5px', color: 'var(--accent-rose)', fontWeight: 500 }}>
                Closure Evidence: {job.closureEvidence}
              </div>
            )}
          </div>

          {/* Strict Experience & Eligibility Evidence */}
          <div className="evidence-callout">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--text-primary)' }}>
              <ShieldCheck size={16} color="var(--accent-cyan)" />
              <span>Eligibility & Evidence Verification</span>
            </div>

            {job.isExperienceUnspecified ? (
              <div style={{ marginTop: '8px', color: 'var(--accent-amber)', fontSize: '12.5px', lineHeight: '1.4' }}>
                <strong style={{ display: 'block', textTransform: 'uppercase' }}>Warning: Experience not specified</strong>
                This listing does not explicitly cite minimum or maximum experience requirements in the employer posting. JobRadar does not silently assume qualification. Review the career page directly before applying.
              </div>
            ) : (
              <div style={{ marginTop: '8px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                {job.eligibility.summary}
              </div>
            )}

            {job.eligibility.sourceQuote && (
              <div className="evidence-quote">
                "{job.eligibility.sourceQuote}"
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
              <span className="job-pill" style={{ color: job.eligibility.accepts2026Grads ? 'var(--accent-emerald)' : 'var(--text-muted)' }}>
                {job.eligibility.accepts2026Grads ? '✓ Accepts 2026 Batch' : '✗ 2026 Batch Unconfirmed'}
              </span>
              <span className="job-pill" style={{ color: job.eligibility.acceptsFreshers ? 'var(--accent-emerald)' : 'var(--text-muted)' }}>
                {job.eligibility.acceptsFreshers ? '✓ Freshers Eligible' : '✗ Freshers Unconfirmed'}
              </span>
              {job.eligibility.maxExperienceYearsRequired !== undefined && (
                <span className="job-pill">
                  Max Required: {job.eligibility.maxExperienceYearsRequired} Years
                </span>
              )}
            </div>
          </div>

          {/* Remote & Geographic Restrictions */}
          <div>
            <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Geographic & Remote Restrictions
            </h3>
            <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div>Work Arrangement: <strong style={{ color: 'var(--text-primary)' }}>{job.workArrangement.toUpperCase()}</strong></div>
              <div>Remote Eligibility: <strong style={{ color: 'var(--text-primary)' }}>{job.remoteEligibility}</strong></div>
              <div>Eligible Countries: <strong style={{ color: 'var(--text-primary)' }}>{job.allowedCountries.join(', ')}</strong></div>
            </div>
          </div>

          {/* Salary & Deadline details */}
          {(job.salary || job.deadline) && (
            <div>
              <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
                Compensation & Timelines
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
                {job.salary && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <DollarSign size={14} color="var(--accent-emerald)" />
                    <span>Evidence-Backed Salary: <strong className="font-mono">{job.salary.rawText}</strong></span>
                  </div>
                )}
                {job.deadline && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Calendar size={14} color="var(--accent-amber)" />
                    <span>Application Deadline: <strong className="font-mono">{new Date(job.deadline).toLocaleDateString()}</strong></span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Description */}
          <div>
            <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Role Overview
            </h3>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.6', whiteSpace: 'pre-line' }}>
              {job.description}
            </div>
          </div>

          {/* Provenance Audit Details */}
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Provenance & Source Integrity
            </h3>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div>Source Name: {job.sourceName}</div>
              <div>First Discovered: {new Date(job.firstDiscoveredAt).toLocaleString()}</div>
              <div>Last Verified Check: {new Date(job.lastCheckedAt).toLocaleString()}</div>
              <div>Canonical Link: <a href={job.originalSourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-cyan)' }}>{job.originalSourceUrl}</a></div>
            </div>
          </div>

          {/* Raw JSON toggle for auditability */}
          <div>
            <button
              className="btn-ghost"
              style={{ width: '100%', justifyContent: 'space-between' }}
              onClick={() => setShowRawJson(!showRawJson)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Code2 size={14} />
                <span>Raw Record Metadata</span>
              </div>
              {showRawJson ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showRawJson && (
              <pre
                className="font-mono"
                style={{
                  marginTop: '8px',
                  padding: '12px',
                  background: 'var(--bg-app)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '11px',
                  overflowX: 'auto',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {JSON.stringify(job, null, 2)}
              </pre>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
