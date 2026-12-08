import React from 'react'
import {
  Bookmark,
  Trash2,
  PlusCircle,
  Download,
  Calendar,
  DollarSign,
  GraduationCap,
  ArrowUpRight,
} from 'lucide-react'
import type { JobListing } from '../../types/job'

interface SavedJobsViewProps {
  reader?: React.ReactNode
  savedJobs: JobListing[]
  onRemoveSaved: (jobId: string) => void
  onTrackApplication: (jobId: string) => void
  onSelectJob: (job: JobListing) => void
}

export const SavedJobsView: React.FC<SavedJobsViewProps> = ({
  savedJobs,
  reader,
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
    <div className="view-content-area index-saved-view">
      <header className="index-page-intro">
        <div>
          <h1>Saved opportunities</h1>
          <p>Roles worth a closer look. Keep your shortlist separate from applications in progress.</p>
        </div>
        <div className="index-page-count" aria-label={`${savedJobs.length} saved opportunities`}>
          <strong>{String(savedJobs.length).padStart(2, '0')}</strong>
          <span>SAVED</span>
        </div>
      </header>

      <div className="index-section-rule">
        <span>Saved roles</span>
        <span>{savedJobs.length} {savedJobs.length === 1 ? 'RECORD' : 'RECORDS'}</span>
      </div>

      {savedJobs.length === 0 ? (
        <section className="index-empty-state" aria-labelledby="saved-empty-title">
          <Bookmark size={28} aria-hidden="true" />
          <p className="index-eyebrow">NO RECORDS YET</p>
          <h2 id="saved-empty-title">Your shortlist starts in Discover.</h2>
          <p>Bookmark a role when you want to compare it, check its requirements, or come back to it later.</p>
        </section>
      ) : (
        <>
          <div className="index-saved-toolbar">
            <p>Saved here for later review. Removing a role only removes its bookmark.</p>
            <button className="btn-secondary" onClick={exportSavedAsJson} type="button">
              <Download size={14} aria-hidden="true" />
              <span>Export JSON</span>
            </button>
          </div>

          <div className={reader ? "reading-workspace" : undefined}>
          <div className="index-saved-list" aria-label="Saved opportunities">
            {savedJobs.map((job, index) => {
              const isClosed = job.verificationStatus === 'Closed'
              const destinationLabel =
                job.destinationType === 'careers_homepage'
                  ? 'Visit careers'
                  : job.destinationType === 'search_results_page'
                    ? 'Search portal'
                    : 'Apply'

              return (
                <article className="index-saved-row" key={job.id}>
                  <div className="index-saved-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</div>
                  <div className="index-saved-main">
                    <p className="job-employer-name">{job.employer}</p>
                    <h2>
                      <button type="button" className="index-record-title" onClick={() => onSelectJob(job)}>
                        {job.title}
                      </button>
                    </h2>
                    <div className="index-record-facts">
                      {job.location && <span>{job.location}</span>}
                      <span><GraduationCap size={13} aria-hidden="true" />{job.experienceLabel}</span>
                      {job.salary && <span><DollarSign size={13} aria-hidden="true" />{job.salary.rawText}</span>}
                      {job.deadline && (
                        <span><Calendar size={13} aria-hidden="true" />Deadline: {new Date(job.deadline).toLocaleDateString()}</span>
                      )}
                    </div>
                  </div>

                  <div className="index-saved-actions" aria-label={`Actions for ${job.title}`}>
                    <button
                      className="btn-primary"
                      type="button"
                      onClick={() => onTrackApplication(job.id)}
                      title="Add this opportunity to the application tracker"
                    >
                      <PlusCircle size={14} aria-hidden="true" />
                      <span>Track application</span>
                    </button>
                    {isClosed ? (
                      <span className="index-closed-label">Posting marked closed</span>
                    ) : (
                      <a
                        href={job.employerApplyUrl || job.originalSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secondary"
                        title={job.destinationType === 'careers_homepage' ? 'Opens company careers homepage' : 'Opens the recorded employer destination'}
                      >
                        <span>{destinationLabel}</span>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </a>
                    )}
                    <button
                      className="btn-ghost index-remove-saved"
                      type="button"
                      onClick={() => onRemoveSaved(job.id)}
                      aria-label={`Remove ${job.title} from saved`}
                      title="Remove bookmark"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
          {reader && <aside className="reading-side" aria-label="Job reader">{reader}</aside>}
          </div>
        </>
      )}
    </div>
  )
}
