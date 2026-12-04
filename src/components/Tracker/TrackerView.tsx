import React, { useState } from 'react'
import {
  Calendar,
  MessageSquare,
  Trash2,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  BriefcaseBusiness,
} from 'lucide-react'
import type { JobApplication, ApplicationStage } from '../../types/application'

interface TrackerViewProps {
  applications: JobApplication[]
  onUpdateStage: (applicationId: string, stage: ApplicationStage) => void
  onUpdateNotes: (applicationId: string, notes: string) => void
  onDeleteApplication: (applicationId: string) => void
  onSelectJob: (job: JobApplication['job']) => void
}

const STAGES: { id: ApplicationStage; label: string; color: string; description: string }[] = [
  { id: 'saved', label: 'Saved', color: 'var(--text-muted)', description: 'Shortlisted, not yet applied' },
  { id: 'applied', label: 'Applied', color: 'var(--accent-cyan)', description: 'Application submitted' },
  { id: 'interviewing', label: 'Interviewing', color: 'var(--accent-amber)', description: 'In an interview process' },
  { id: 'offer', label: 'Offer received', color: 'var(--accent-emerald)', description: 'Offer received' },
  { id: 'rejected', label: 'Not selected', color: 'var(--accent-rose)', description: 'Application not successful' },
  { id: 'archived', label: 'Archived', color: '#6b7280', description: 'No longer active' },
]

export const TrackerView: React.FC<TrackerViewProps> = ({
  applications,
  onUpdateStage,
  onUpdateNotes,
  onDeleteApplication,
  onSelectJob,
}) => {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState('')

  const getStageIndex = (stage: ApplicationStage) => STAGES.findIndex(s => s.id === stage)

  const handleStartEditNotes = (app: JobApplication) => {
    setEditingNoteId(app.id)
    setNoteDraft(app.notes || '')
  }

  const handleSaveNotes = (appId: string) => {
    onUpdateNotes(appId, noteDraft)
    setEditingNoteId(null)
  }

  const activeCount = applications.filter(app => !['rejected', 'archived'].includes(app.stage)).length

  return (
    <div className="view-content-area index-tracker-view">
      <header className="index-page-intro">
        <div>
          <p className="index-eyebrow">APPLICATION RECORDS / 02</p>
          <h1>Application tracker</h1>
          <p>A private working record of the roles you are pursuing, the stage they have reached, and your follow-ups.</p>
        </div>
        <div className="index-page-count" aria-label={`${activeCount} active applications`}>
          <strong>{String(activeCount).padStart(2, '0')}</strong>
          <span>ACTIVE</span>
        </div>
      </header>

      <div className="index-tracker-summary" aria-label="Application stage summary">
        {STAGES.map(stage => {
          const count = applications.filter(app => app.stage === stage.id).length
          return (
            <div className="index-tracker-summary-item" key={stage.id}>
              <span className="index-stage-marker" style={{ background: stage.color }} aria-hidden="true" />
              <span>{stage.label}</span>
              <strong>{String(count).padStart(2, '0')}</strong>
            </div>
          )
        })}
      </div>

      {applications.length === 0 ? (
        <section className="index-empty-state" aria-labelledby="tracker-empty-title">
          <BriefcaseBusiness size={28} aria-hidden="true" />
          <p className="index-eyebrow">NO APPLICATIONS YET</p>
          <h2 id="tracker-empty-title">Your pipeline begins with a role.</h2>
          <p>Save a role or add it to the tracker from Discover when you submit an application.</p>
        </section>
      ) : (
        <div className="index-tracker-board" aria-label="Applications by stage">
          {STAGES.map(stageObj => {
            const stageApps = applications.filter(app => app.stage === stageObj.id)
            const stageIndex = getStageIndex(stageObj.id)

            return (
              <section key={stageObj.id} className="index-tracker-column" aria-labelledby={`tracker-stage-${stageObj.id}`}>
                <header className="index-tracker-column-header">
                  <div>
                    <span className="index-stage-marker" style={{ background: stageObj.color }} aria-hidden="true" />
                    <h2 id={`tracker-stage-${stageObj.id}`}>{stageObj.label}</h2>
                  </div>
                  <span className="index-tracker-count">{String(stageApps.length).padStart(2, '0')}</span>
                </header>
                <p className="index-tracker-stage-description">{stageObj.description}</p>

                <div className="index-tracker-cards">
                  {stageApps.length === 0 ? (
                    <p className="index-tracker-empty">No records</p>
                  ) : (
                    stageApps.map(app => (
                      <article key={app.id} className="index-tracker-card">
                        <header className="index-tracker-card-heading">
                          <div>
                            <p className="job-employer-name">{app.job.employer}</p>
                            <h3>
                              <button type="button" className="index-record-title" onClick={() => onSelectJob(app.job)}>
                                {app.job.title}
                              </button>
                            </h3>
                          </div>
                          <button
                            className="btn-ghost index-delete-application"
                            type="button"
                            aria-label={`Delete ${app.job.title} from tracker`}
                            title="Delete from tracker"
                            onClick={() => onDeleteApplication(app.id)}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </header>

                        {app.job.location && <p className="index-tracker-location">{app.job.location}</p>}

                        <div className="index-tracker-notes">
                          {editingNoteId === app.id ? (
                            <div className="index-note-editor">
                              <label htmlFor={`application-notes-${app.id}`}>Application notes</label>
                              <textarea
                                id={`application-notes-${app.id}`}
                                rows={3}
                                value={noteDraft}
                                onChange={e => setNoteDraft(e.target.value)}
                                placeholder="Referral contact, interview details, next steps…"
                              />
                              <div>
                                <button className="btn-ghost" type="button" onClick={() => setEditingNoteId(null)}>Cancel</button>
                                <button className="btn-primary" type="button" onClick={() => handleSaveNotes(app.id)}>Save note</button>
                              </div>
                            </div>
                          ) : (
                            <div className="index-note-display">
                              <p>{app.notes || 'No notes added yet.'}</p>
                              <button
                                className="btn-ghost"
                                type="button"
                                onClick={() => handleStartEditNotes(app)}
                                aria-label={`Edit notes for ${app.job.title}`}
                              >
                                <MessageSquare size={14} aria-hidden="true" />
                                <span>{app.notes ? 'Edit notes' : 'Add notes'}</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <footer className="index-tracker-card-footer">
                          <div className="index-tracker-date">
                            <Calendar size={13} aria-hidden="true" />
                            <span>{app.nextFollowUpDate ? `Follow-up: ${app.nextFollowUpDate}` : `Updated ${new Date(app.updatedAt).toLocaleDateString()}`}</span>
                          </div>
                          <div className="index-tracker-controls" aria-label={`Move ${app.job.title}`}>
                            {stageIndex > 0 && (
                              <button
                                className="btn-ghost"
                                type="button"
                                aria-label={`Move ${app.job.title} back to ${STAGES[stageIndex - 1].label}`}
                                onClick={() => onUpdateStage(app.id, STAGES[stageIndex - 1].id)}
                              >
                                <ChevronLeft size={15} aria-hidden="true" />
                              </button>
                            )}
                            <a
                              href={app.job.employerApplyUrl || app.job.originalSourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-ghost"
                              aria-label={`Open source for ${app.job.title}`}
                            >
                              <ExternalLink size={14} aria-hidden="true" />
                            </a>
                            {stageIndex < STAGES.length - 1 && (
                              <button
                                className="btn-ghost"
                                type="button"
                                aria-label={`Move ${app.job.title} forward to ${STAGES[stageIndex + 1].label}`}
                                onClick={() => onUpdateStage(app.id, STAGES[stageIndex + 1].id)}
                              >
                                <ChevronRight size={15} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </footer>
                      </article>
                    ))
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
