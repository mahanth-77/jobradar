import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { TrackerView } from './TrackerView'
import { DEMO_JOBS } from '../../data/mockJobs'
import type { JobApplication } from '../../types/application'

const job = { ...DEMO_JOBS[0], id: 'tracked-index-job', employer: 'Tracked Employer', title: 'Java Backend Engineer' }
const application: JobApplication = {
  id: 'application-index-1',
  jobId: job.id,
  job,
  stage: 'applied',
  savedAt: '2026-12-01T10:00:00.000Z',
  appliedAt: '2026-12-02T10:00:00.000Z',
  notes: 'Follow up with the recruiter',
  updatedAt: '2026-12-03T10:00:00.000Z',
}

describe('TrackerView — Requisition Index', () => {
  it('shows stage summary and a clear empty state', () => {
    render(<TrackerView applications={[]} onUpdateStage={vi.fn()} onUpdateNotes={vi.fn()} onDeleteApplication={vi.fn()} onSelectJob={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Your pipeline begins with a role.' })).toBeInTheDocument()
    expect(screen.getByLabelText('Application stage summary')).toBeInTheDocument()
    expect(screen.getAllByText('00').length).toBeGreaterThan(0)
  })

  it('preserves details, notes, stage movement, external source and delete actions', () => {
    const onSelectJob = vi.fn()
    const onUpdateStage = vi.fn()
    const onUpdateNotes = vi.fn()
    const onDeleteApplication = vi.fn()
    render(<TrackerView applications={[application]} onUpdateStage={onUpdateStage} onUpdateNotes={onUpdateNotes} onDeleteApplication={onDeleteApplication} onSelectJob={onSelectJob} />)

    fireEvent.click(screen.getByRole('button', { name: job.title }))
    expect(onSelectJob).toHaveBeenCalledWith(job)
    fireEvent.click(screen.getByRole('button', { name: 'Edit notes for Java Backend Engineer' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Application notes' }), { target: { value: 'Technical round on Friday' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))
    expect(onUpdateNotes).toHaveBeenCalledWith(application.id, 'Technical round on Friday')

    fireEvent.click(screen.getByRole('button', { name: 'Move Java Backend Engineer forward to Interviewing' }))
    expect(onUpdateStage).toHaveBeenCalledWith(application.id, 'interviewing')
    fireEvent.click(screen.getByRole('button', { name: 'Delete Java Backend Engineer from tracker' }))
    expect(onDeleteApplication).toHaveBeenCalledWith(application.id)
    expect(screen.getByRole('link', { name: 'Open source for Java Backend Engineer' })).toHaveAttribute('href', job.employerApplyUrl || job.originalSourceUrl)
  })
})
