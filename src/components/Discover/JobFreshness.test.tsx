import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEMO_JOBS } from '../../data/mockJobs'
import type { JobListing } from '../../types/job'
import { JobCard } from './JobCard'
import { JobDetailDrawer } from './JobDetailDrawer'

const renderers = {
  card: (job: JobListing) => <JobCard job={job} isSaved={false} onToggleSave={vi.fn()} onSelectJob={vi.fn()} />,
  drawer: (job: JobListing) => <JobDetailDrawer job={job} isOpen isSaved={false} onClose={vi.fn()} onTrackApplication={vi.fn()} onToggleSave={vi.fn()} />,
}

describe.each(Object.entries(renderers))('%s freshness', (_, view) => {
  it('keeps legacy dates unknown even with an exact link and a previous check', () => {
    const job = { ...DEMO_JOBS[0], rawMetadata: { createdAt: 1700000000000 }, verificationRecord: undefined }
    render(view(job))
    expect(screen.getByText('First discovered by JobRadar: Unknown')).toBeInTheDocument()
    expect(screen.getByText('Verification history unavailable')).toBeInTheDocument()
    expect(screen.getByText('Original posting date not disclosed by source')).toBeInTheDocument()
    expect(screen.queryByText(/application page verified|active vacancy confirmed|form reachable/i)).toBeNull()
  })

  it('shows three independent dates from their recorded evidence', () => {
    const job = { ...DEMO_JOBS[0], discoveryRecorded: true as const, firstDiscoveredAt: '2026-09-10T10:00:00Z',
      lastVerifiedAt: '2026-09-12T11:15:00Z', originalPostingDate: '2026-09-01T12:00:00Z' }
    render(view(job))
    expect(screen.getByText(`First discovered by JobRadar: ${new Date(job.firstDiscoveredAt).toLocaleString()}`)).toBeInTheDocument()
    expect(screen.getByText(`Last verified against employer source: ${new Date(job.lastVerifiedAt).toLocaleString()}`)).toBeInTheDocument()
    expect(screen.getByText(`Original posting date: ${new Date(job.originalPostingDate).toLocaleDateString()}`)).toBeInTheDocument()
  })
})

it('reports a separate URL check without granting source-listing verification', () => {
  const job = { ...DEMO_JOBS[0], verificationRecord: {
    originalUrl: DEMO_JOBS[0].originalSourceUrl, checkedAt: '2025-10-02T10:00:00Z',
    responseType: 'success_confirmed' as const, destinationType: 'exact_job_page' as const,
    isExactJobConfirmed: true, isSampleData: false, evidenceDetails: 'HTTP 200; job title matched.',
  } }
  render(renderers.drawer(job))
  expect(screen.getByText(/Separate verification evidence: HTTP 200/)).toBeInTheDocument()
  expect(screen.getByText('Verification history unavailable')).toBeInTheDocument()
})
