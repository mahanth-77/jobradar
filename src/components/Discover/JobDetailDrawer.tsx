import React, { useEffect, useRef, useState } from 'react'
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
  Info,
  GraduationCap,
} from 'lucide-react'
import type { JobListing } from '../../types/job'
import { getLinkActionDescriptor } from '../../services/verification/urlVerifier'
import {
  getStrictEligibilityLabel,
  isIndiaEligible,
  evaluateIndiaEligibility,
} from '../../services/verification/eligibilityClassifier'
import { JobFreshness } from './JobFreshness'

interface JobDetailDrawerProps {
  job: JobListing | null
  isOpen: boolean
  inline?: boolean
  isSaved: boolean
  onClose: () => void
  onToggleSave: (jobId: string) => void
  onTrackApplication: (jobId: string) => void
}

export const JobDetailDrawer: React.FC<JobDetailDrawerProps> = ({
  job,
  isOpen,
  inline = false,
  isSaved,
  onClose,
  onToggleSave,
  onTrackApplication,
}) => {
  const [showRawJson, setShowRawJson] = useState(false)
  const panelRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen || !job?.id) return

    const previousActiveElement = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    const panel = panelRef.current
    panel?.querySelector<HTMLButtonElement>('[aria-label="Close details"]')?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onCloseRef.current()
        return
      }
      if (inline || event.key !== 'Tab' || !panel) return

      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter(element => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true')
      if (focusable.length === 0) {
        event.preventDefault()
        panel.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousActiveElement?.focus()
    }
  }, [isOpen, job?.id, inline])

  if (!isOpen || !job) return null

  const linkDescriptor = getLinkActionDescriptor(
    job.destinationType,
    job.verificationStatus,
    job.isSampleData
  )

  const isClosed = job.verificationStatus === 'Closed'
  const hasDistinctApplyUrl =
    Boolean(job.employerApplyUrl) &&
    job.employerApplyUrl !== job.originalSourceUrl &&
    job.applyDestinationType !== 'unreachable'

  const strictLabel = getStrictEligibilityLabel(job)
  const indiaEligible = isIndiaEligible(job)
  const indiaEval = evaluateIndiaEligibility(job)
  const verificationCheckedAt = job.verificationRecord?.checkedAt && Number.isFinite(Date.parse(job.verificationRecord.checkedAt))
    ? new Date(job.verificationRecord.checkedAt).toLocaleString()
    : undefined
  const hasIndependentUrlCheck = Boolean(
    job.verificationRecord &&
    !job.verificationRecord.isSampleData &&
    job.verificationRecord.originalUrl === job.originalSourceUrl
  )

  return (
    <div className={inline ? "job-reader-inline" : "drawer-backdrop job-detail-backdrop"} onClick={inline ? undefined : onClose}>
      <aside
        className="drawer-panel job-detail-panel"
        ref={panelRef}
        tabIndex={-1}
        onClick={e => e.stopPropagation()}
        role={inline ? "region" : "dialog"}
        aria-modal={inline ? undefined : true}
        aria-labelledby="job-detail-title"
      >
        <div className="drawer-header job-detail-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="job-employer-name">{job.employer}</span>
              {job.isSampleData && (
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    background: 'rgba(245, 158, 11, 0.15)',
                    color: 'var(--accent-amber)',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                  }}
                >
                  Demonstration Record
                </span>
              )}
            </div>
            <h2 id="job-detail-title" className="job-detail-title" style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', marginTop: '4px' }}>
              {job.title}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
              <span className="job-pill font-mono" style={{ fontSize: '11px' }}>
                ID: {job.sourceJobId}
              </span>
              <span className="job-pill" style={{ fontSize: '11px' }}>
                {job.location}
              </span>
              <span
                className="job-pill"
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color:
                    strictLabel === 'Confirmed fresher/new-grad'
                      ? 'var(--accent-cyan)'
                      : strictLabel === 'Early-career — experience required'
                      ? 'var(--accent-emerald)'
                      : strictLabel === 'Internship — enrollment required'
                      ? '#c084fc'
                      : strictLabel === 'Closed/unavailable'
                      ? 'var(--accent-rose)'
                      : 'var(--accent-amber)',
                }}
              >
                {strictLabel === 'Experience not specified' ? (
                  <span>
                    <span>Experience not specified</span>
                    <span style={{ opacity: 0.85, fontWeight: 400 }}> — fresher eligibility unconfirmed</span>
                  </span>
                ) : (
                  strictLabel
                )}
              </span>
            </div>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Close details">
            <X size={20} />
          </button>
        </div>

        <div className="drawer-content job-detail-content">
          {/* 2026 Batch Graduate Notice */}
          {(job.eligibility?.accepts2026Grads || job.experienceLevel === '2026_graduate') && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(56, 189, 248, 0.12)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: 'var(--accent-cyan)',
                fontSize: '12.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <GraduationCap size={16} style={{ flexShrink: 0 }} />
              <span>
                <strong>2026 Batch Eligible:</strong> Open to candidates graduating in the class of 2026 or fresh engineering graduates.
              </span>
            </div>
          )}

          {/* Internship Enrollment Notice (Visible Before Applying) */}
          {(strictLabel === 'Internship — enrollment required' || job.employmentType === 'internship') && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(192, 132, 252, 0.12)',
                border: '1px solid rgba(192, 132, 252, 0.35)',
                color: '#c084fc',
                fontSize: '12.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Info size={16} style={{ flexShrink: 0 }} />
              <span>
                <strong>Internship — enrollment required:</strong> Active university student enrollment is required. Candidates must currently be pursuing a degree and returning to school following completion.
              </span>
            </div>
          )}

          {/* Sample Data Notice if applicable */}
          {job.isSampleData && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '12px',
                color: 'var(--accent-amber)',
              }}
            >
              <Info size={16} style={{ flexShrink: 0 }} />
              <span>
                <strong>Sample Demo Record:</strong> This entry demonstrates pipeline capabilities and eligibility classification. The destination URL leads to the employer's official search or careers homepage, not a guaranteed live posting.
              </span>
            </div>
          )}

          {/* Action Row: Distinct apply & view buttons */}
          <div className="job-detail-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {/* Primary Action Button */}
            {linkDescriptor.isEnabled ? (
              <a
                href={job.employerApplyUrl || job.originalSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary"
                style={{ textDecoration: 'none' }}
                title={linkDescriptor.badgeText}
              >
                <span>{linkDescriptor.label}</span>
                <ExternalLink size={14} />
              </a>
            ) : (
              <button
                className="btn-secondary"
                disabled
                style={{ opacity: 0.6, cursor: 'not-allowed', color: 'var(--accent-rose)', borderColor: 'rgba(244, 63, 94, 0.3)' }}
                title={linkDescriptor.disabledReason}
              >
                <XCircle size={14} />
                <span>{linkDescriptor.label}</span>
              </button>
            )}

            {/* Separate View Job Details link when distinct from apply destination */}
            {hasDistinctApplyUrl && !isClosed && (
              <a
                href={job.originalSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
                style={{ textDecoration: 'none' }}
                title="View full job posting specification"
              >
                <span>View Job Details</span>
                <ExternalLink size={14} />
              </a>
            )}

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

          {/* Disabled action explanation banner if closed or unreachable */}
          {!linkDescriptor.isEnabled && linkDescriptor.disabledReason && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'rgba(244, 63, 94, 0.1)',
                border: '1px solid rgba(244, 63, 94, 0.3)',
                color: 'var(--accent-rose)',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <XCircle size={16} style={{ flexShrink: 0 }} />
              <span>{linkDescriptor.disabledReason}</span>
            </div>
          )}

          {/* Verification Status & Provenance Alert */}
          <div
            className="job-detail-section job-detail-verification"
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
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px' }}>
                {job.verificationStatus === 'Verified' && <CheckCircle2 size={16} color="var(--accent-emerald)" />}
                {job.verificationStatus === 'Closed' && <XCircle size={16} color="var(--accent-rose)" />}
                {job.verificationStatus === 'Needs recheck' && <AlertTriangle size={16} color="var(--accent-amber)" />}
                {job.verificationStatus === 'Source error' && <AlertOctagon size={16} color="var(--accent-rose)" />}
                <span>Verification Status: {job.verificationStatus}</span>
              </div>
            </div>

            <div style={{ marginTop: '8px', fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
              Recorded status evidence: {job.lastVerificationResult}
            </div>

            {job.closureEvidence && (
              <div style={{ marginTop: '8px', fontSize: '12.5px', color: 'var(--accent-rose)', fontWeight: 500 }}>
                Authoritative Closure Evidence: {job.closureEvidence}
              </div>
            )}

            <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
              <JobFreshness job={job} />
              <div>Separate verification evidence: {job.verificationRecord && !job.verificationRecord.isSampleData &&
                job.verificationRecord.originalUrl === job.originalSourceUrl
                ? `${job.verificationRecord.evidenceDetails} (${new Date(job.verificationRecord.checkedAt).toLocaleString()})`
                : 'No independent check recorded'}</div>
              <div>Check current application availability with the employer.</div>
            </div>
          </div>

          {/* Strict Experience & Eligibility Evidence */}
          <div className="evidence-callout job-detail-section job-detail-eligibility">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: 'var(--text-primary)' }}>
              <ShieldCheck size={16} color="var(--accent-cyan)" />
              <span>Eligibility & Evidence Verification</span>
            </div>

            {job.isExperienceUnspecified ? (
              <div style={{ marginTop: '8px', color: 'var(--accent-amber)', fontSize: '12.5px', lineHeight: '1.4' }}>
                <strong style={{ display: 'block', textTransform: 'uppercase' }}>Warning: Experience not specified — fresher eligibility unconfirmed</strong>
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

          {/* Remote, Geographic Restrictions & India Eligibility */}
          <div
            className="job-detail-section job-detail-geography"
            style={{
              padding: '14px',
              borderRadius: 'var(--radius-md)',
              background: indiaEligible
                ? 'rgba(16, 185, 129, 0.08)'
                : indiaEval.status === 'explicitly_restricted_foreign'
                ? 'rgba(244, 63, 94, 0.08)'
                : 'rgba(245, 158, 11, 0.08)',
              border: `1px solid ${
                indiaEligible
                  ? 'rgba(16, 185, 129, 0.3)'
                  : indiaEval.status === 'explicitly_restricted_foreign'
                  ? 'rgba(244, 63, 94, 0.3)'
                  : 'rgba(245, 158, 11, 0.3)'
              }`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                Geographic & India Eligibility
              </h3>
              <span
                className="job-pill"
                style={{
                  color: indiaEligible
                    ? 'var(--accent-emerald)'
                    : indiaEval.status === 'explicitly_restricted_foreign'
                    ? 'var(--accent-rose)'
                    : 'var(--accent-amber)',
                  fontWeight: 600,
                  fontSize: '11px',
                }}
              >
                {indiaEval.label}
              </span>
            </div>

            <div style={{ marginTop: '8px', fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
              <strong>Evidence:</strong> {indiaEval.evidence}
            </div>

            {indiaEval.uncertaintyNotes && (
              <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--accent-amber)', fontStyle: 'italic' }}>
                Note: {indiaEval.uncertaintyNotes}
              </div>
            )}

            <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '6px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
              <div>Work Arrangement: <strong style={{ color: 'var(--text-primary)' }}>{job.workArrangement.toUpperCase()}</strong></div>
              <div>Remote Scope: <strong style={{ color: 'var(--text-primary)' }}>{job.remoteEligibility}</strong></div>
              <div>Permitted Countries: <strong style={{ color: 'var(--text-primary)' }}>{job.allowedCountries?.length ? job.allowedCountries.join(', ') : 'Unspecified'}</strong></div>
              <div>Timezone Scope: <strong style={{ color: 'var(--text-primary)' }}>{job.allowedTimezones?.length ? job.allowedTimezones.join(', ') : 'Global / Flexible'}</strong></div>
            </div>
          </div>

          {/* Salary & Deadline details */}
          {(job.salary || job.deadline) && (
            <div className="job-detail-section job-detail-compensation">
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
          <div className="job-detail-section job-detail-overview">
            <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Role Overview
            </h3>
            <div style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.6', whiteSpace: 'pre-line' }}>
              {job.description}
            </div>
          </div>

          {/* Provenance Audit Details */}
          <div className="job-detail-section job-detail-source" style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '16px' }}>
            <h3 style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
              Provenance & Source Integrity
            </h3>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div>Source Name: {job.sourceName}</div>
              <div>Canonical Link: <a href={job.originalSourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-cyan)' }}>{job.originalSourceUrl}</a></div>
              {job.employerApplyUrl && job.employerApplyUrl !== job.originalSourceUrl && (
                <div>Direct Apply Link: <a href={job.employerApplyUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-cyan)' }}>{job.employerApplyUrl}</a></div>
              )}
            </div>
            <div className="job-detail-source-facts" aria-label="Source record details">
              <div><span>Source ID</span><strong>{job.sourceId}</strong></div>
              <div><span>Source job ID</span><strong>{job.sourceJobId}</strong></div>
              <div><span>Destination type</span><strong>{job.destinationType.replace(/_/g, ' ')}</strong></div>
              {hasIndependentUrlCheck ? (
                <>
                  <div><span>URL check result</span><strong>{job.verificationRecord!.responseType.replace(/_/g, ' ')}</strong></div>
                  {job.verificationRecord!.httpStatus !== undefined && (
                    <div><span>HTTP response</span><strong>{job.verificationRecord!.httpStatus}</strong></div>
                  )}
                  {verificationCheckedAt && (
                    <div><span>URL checked at</span><strong>{verificationCheckedAt}</strong></div>
                  )}
                  {job.verificationRecord!.finalUrl && job.verificationRecord!.finalUrl !== job.originalSourceUrl && (
                    <div className="job-detail-source-final-url">
                      <span>Observed final URL</span>
                      <a href={job.verificationRecord!.finalUrl} target="_blank" rel="noopener noreferrer">{job.verificationRecord!.finalUrl}</a>
                    </div>
                  )}
                </>
              ) : (
                <div><span>Independent URL check</span><strong>No independent check recorded</strong></div>
              )}
            </div>
            <p className="job-detail-source-note">
              Employer-board observation and URL reachability checks are separate records. Neither guarantees that applications are still being accepted now.
            </p>
          </div>

          {/* Raw JSON toggle for auditability */}
          <div className="job-detail-raw-record">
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
