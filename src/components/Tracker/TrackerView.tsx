import React, { useState } from 'react'
import {
  Calendar,
  MessageSquare,
  Trash2,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react'
import type { JobApplication, ApplicationStage } from '../../types/application'

interface TrackerViewProps {
  applications: JobApplication[]
  onUpdateStage: (applicationId: string, stage: ApplicationStage) => void
  onUpdateNotes: (applicationId: string, notes: string) => void
  onDeleteApplication: (applicationId: string) => void
  onSelectJob: (job: JobApplication['job']) => void
}

const STAGES: { id: ApplicationStage; label: string; color: string }[] = [
  { id: 'saved', label: 'Saved', color: 'var(--text-muted)' },
  { id: 'applied', label: 'Applied', color: 'var(--accent-cyan)' },
  { id: 'interviewing', label: 'Interviewing', color: 'var(--accent-amber)' },
  { id: 'offer', label: 'Offer Received', color: 'var(--accent-emerald)' },
  { id: 'rejected', label: 'Not Selected', color: 'var(--accent-rose)' },
  { id: 'archived', label: 'Archived', color: '#6b7280' },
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

  return (
    <div className="view-content-area">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Application Pipeline ({applications.length} Active)
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Track your recruitment stages, technical interview schedules, and notes. Persisted in local storage.
          </p>
        </div>
      </div>

      {/* Kanban Columns */}
      <div className="kanban-board">
        {STAGES.map(stageObj => {
          const stageApps = applications.filter(a => a.stage === stageObj.id)
          const stageIndex = getStageIndex(stageObj.id)

          return (
            <div key={stageObj.id} className="kanban-column">
              <div className="kanban-column-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: stageObj.color,
                    }}
                  />
                  <span>{stageObj.label}</span>
                </div>
                <span className="nav-count-badge font-mono">{stageApps.length}</span>
              </div>

              <div className="kanban-cards-container">
                {stageApps.length === 0 ? (
                  <div
                    style={{
                      padding: '24px 12px',
                      textAlign: 'center',
                      fontSize: '12px',
                      color: 'var(--text-muted)',
                      fontStyle: 'italic',
                    }}
                  >
                    No applications
                  </div>
                ) : (
                  stageApps.map(app => (
                    <div
                      key={app.id}
                      className="kanban-card"
                      onClick={() => onSelectJob(app.job)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div className="job-employer-name">{app.job.employer}</div>
                          <h4 style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-primary)', marginTop: '2px' }}>
                            {app.job.title}
                          </h4>
                        </div>
                        <button
                          className="btn-ghost"
                          style={{ padding: '2px', color: 'var(--accent-rose)' }}
                          onClick={e => {
                            e.stopPropagation()
                            onDeleteApplication(app.id)
                          }}
                          title="Delete from pipeline"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>

                      {app.job.location && (
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          {app.job.location}
                        </div>
                      )}

                      {/* Notes Section */}
                      <div
                        style={{
                          background: 'rgba(0, 0, 0, 0.2)',
                          padding: '8px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-subtle)',
                          fontSize: '12px',
                        }}
                        onClick={e => e.stopPropagation()}
                      >
                        {editingNoteId === app.id ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <textarea
                              rows={2}
                              value={noteDraft}
                              onChange={e => setNoteDraft(e.target.value)}
                              style={{
                                width: '100%',
                                background: 'var(--bg-app)',
                                border: '1px solid var(--border-medium)',
                                color: 'var(--text-primary)',
                                borderRadius: '4px',
                                padding: '4px 6px',
                                fontSize: '11.5px',
                              }}
                              placeholder="Notes (referral contact, round details)..."
                            />
                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px' }}>
                              <button
                                className="btn-ghost"
                                style={{ fontSize: '11px' }}
                                onClick={() => setEditingNoteId(null)}
                              >
                                Cancel
                              </button>
                              <button
                                className="btn-primary"
                                style={{ fontSize: '11px', padding: '3px 8px' }}
                                onClick={() => handleSaveNotes(app.id)}
                              >
                                Save Note
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'text' }}
                            onClick={() => handleStartEditNotes(app)}
                            title="Click to edit application notes"
                          >
                            <span style={{ color: app.notes ? 'var(--text-secondary)' : 'var(--text-muted)', fontStyle: app.notes ? 'normal' : 'italic', fontSize: '11.5px' }}>
                              {app.notes || '+ Add notes or follow-up date'}
                            </span>
                            <MessageSquare size={12} color="var(--text-muted)" />
                          </div>
                        )}
                      </div>

                      {/* Date & Movement Footer */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderTop: '1px solid var(--border-subtle)',
                          paddingTop: '8px',
                          marginTop: '2px',
                        }}
                        onClick={e => e.stopPropagation()}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-muted)' }}>
                          <Calendar size={11} />
                          <span>{app.nextFollowUpDate ? `Follow-up: ${app.nextFollowUpDate}` : new Date(app.updatedAt).toLocaleDateString()}</span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                          {stageIndex > 0 && (
                            <button
                              className="btn-ghost"
                              style={{ padding: '2px 4px' }}
                              title={`Move back to ${STAGES[stageIndex - 1].label}`}
                              onClick={() => onUpdateStage(app.id, STAGES[stageIndex - 1].id)}
                            >
                              <ChevronLeft size={14} />
                            </button>
                          )}

                          <a
                            href={app.job.employerApplyUrl || app.job.originalSourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-ghost"
                            style={{ padding: '2px 4px' }}
                            title="Open career page"
                          >
                            <ExternalLink size={12} />
                          </a>

                          {stageIndex < STAGES.length - 1 && (
                            <button
                              className="btn-ghost"
                              style={{ padding: '2px 4px' }}
                              title={`Advance to ${STAGES[stageIndex + 1].label}`}
                              onClick={() => onUpdateStage(app.id, STAGES[stageIndex + 1].id)}
                            >
                              <ChevronRight size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
