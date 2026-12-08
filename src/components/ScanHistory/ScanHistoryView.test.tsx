import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { ScanHistoryView } from './ScanHistoryView'
import type { ScanHistoryEntry } from '../../types/scan'

const records: ScanHistoryEntry[] = [
  {
    id: 'run-google',
    sourceId: 'google-careers',
    sourceName: 'Google Careers',
    startedAt: '2026-12-04T06:00:00.000Z',
    completedAt: '2026-12-04T06:00:12.000Z',
    durationMs: 12000,
    outcome: 'success',
    totalFetched: 12,
    newJobsDiscovered: 2,
    existingJobsUpdated: 3,
    jobsMarkedClosed: 1,
    unverifiedCount: 0,
    isManualTrigger: false,
  },
  {
    id: 'run-example',
    sourceId: 'example-board',
    sourceName: 'Example Careers',
    startedAt: '2026-12-04T07:00:00.000Z',
    completedAt: '2026-12-04T07:00:04.000Z',
    durationMs: 4000,
    outcome: 'partial_failure',
    totalFetched: 4,
    newJobsDiscovered: 1,
    existingJobsUpdated: 0,
    jobsMarkedClosed: 0,
    unverifiedCount: 1,
    errorDetails: 'The source response was incomplete.',
    isManualTrigger: true,
  },
]

describe('ScanHistoryView', () => {
  it('renders record summaries and preserves source-run evidence', () => {
    render(<ScanHistoryView scans={records} />)
    expect(screen.getByRole('heading', { name: 'Scan history' })).toBeInTheDocument()
    expect(screen.getByText('2', { selector: '.scan-history-total strong' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Stored source scan history and listing-change counts' })).toBeInTheDocument()
    expect(screen.getByText('Google Careers')).toBeInTheDocument()
    expect(screen.getAllByText('Completed')).toHaveLength(records.length)
    expect(screen.getByText('Example Careers')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Stored source scan history and listing-change counts' })).getByText('Partial failure')).toBeInTheDocument()
  })

  it('filters by source, outcome, and run type', () => {
    render(<ScanHistoryView scans={records} />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search scan records' }), { target: { value: 'google' } })
    expect(screen.getByText('Google Careers')).toBeInTheDocument()
    expect(screen.queryByText('Example Careers')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by outcome' }), { target: { value: 'partial_failure' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by run type' }), { target: { value: 'manual' } })
    expect(screen.getByText('Example Careers')).toBeInTheDocument()
    expect(screen.queryByText('Google Careers')).not.toBeInTheDocument()
  })

  it('shows recorded error details and distinguishes an empty history', () => {
    const { rerender } = render(<ScanHistoryView scans={records} />)
    fireEvent.click(screen.getByText('Example Careers'))
    expect(screen.getByText('The source response was incomplete.')).toBeInTheDocument()
    rerender(<ScanHistoryView scans={[]} />)
    expect(screen.getByRole('heading', { name: 'No scan records yet' })).toBeInTheDocument()
  })

  it('shows a separate no-matches state', () => {
    render(<ScanHistoryView scans={records} />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search scan records' }), { target: { value: 'not-a-real-source' } })
    expect(screen.getByRole('heading', { name: 'No records match these filters' })).toBeInTheDocument()
  })
})
