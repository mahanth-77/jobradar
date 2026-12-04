import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { SavedJobsView } from './SavedJobsView'
import { DEMO_JOBS } from '../../data/mockJobs'

const job = { ...DEMO_JOBS[0], id: 'saved-index-job', employer: 'Saved Employer', title: 'Backend Engineer' }

describe('SavedJobsView — Requisition Index', () => {
  it('shows an honest empty state without export or invented records', () => {
    render(<SavedJobsView savedJobs={[]} onRemoveSaved={vi.fn()} onTrackApplication={vi.fn()} onSelectJob={vi.fn()} />)
    expect(screen.getByRole('heading', { name: 'Your shortlist starts in Discover.' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Export JSON' })).not.toBeInTheDocument()
  })

  it('opens details, tracks, removes and links the saved opportunity through distinct controls', () => {
    const onSelectJob = vi.fn()
    const onTrackApplication = vi.fn()
    const onRemoveSaved = vi.fn()
    render(<SavedJobsView savedJobs={[job]} onRemoveSaved={onRemoveSaved} onTrackApplication={onTrackApplication} onSelectJob={onSelectJob} />)

    fireEvent.click(screen.getByRole('button', { name: job.title }))
    expect(onSelectJob).toHaveBeenCalledWith(job)
    fireEvent.click(screen.getByRole('button', { name: 'Track application' }))
    expect(onTrackApplication).toHaveBeenCalledWith(job.id)
    fireEvent.click(screen.getByRole('button', { name: `Remove ${job.title} from saved` }))
    expect(onRemoveSaved).toHaveBeenCalledWith(job.id)
    expect(screen.getByRole('link', { name: /Apply/ })).toHaveAttribute('href', job.employerApplyUrl || job.originalSourceUrl)
  })

  it('does not present an apply link for a posting marked closed', () => {
    const closedJob = { ...job, verificationStatus: 'Closed' as const }
    render(<SavedJobsView savedJobs={[closedJob]} onRemoveSaved={vi.fn()} onTrackApplication={vi.fn()} onSelectJob={vi.fn()} />)
    expect(screen.getByText('Posting marked closed')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Apply/ })).not.toBeInTheDocument()
  })
})
