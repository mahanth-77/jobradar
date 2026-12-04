import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SourcesView } from './SourcesView'

describe('SourcesView', () => {
  it('uses source-registry language and neutral wording for unknown health', () => {
    render(<SourcesView sources={[]} />)
    expect(screen.getByRole('heading', { name: 'Source monitoring' })).toBeInTheDocument()
    expect(screen.getByText('Source registry')).toBeInTheDocument()
    expect(screen.getAllByText('Status unavailable').length).toBeGreaterThan(0)
  })

  it('does not describe catalog counts as live hiring or confirmed open applications', () => {
    render(<SourcesView sources={[]} />)
    expect(screen.getByText('Registry-marked working')).toBeInTheDocument()
    expect(screen.getByText('Registry configuration flag; not a live health check')).toBeInTheDocument()
    expect(screen.getByText('Employers with cataloged listings')).toBeInTheDocument()
    expect(screen.getByText('Listings marked verified')).toBeInTheDocument()
    expect(screen.getByText('Catalog status only; this does not confirm applications are open')).toBeInTheDocument()
    expect(screen.queryByText('Hiring Right Now')).not.toBeInTheDocument()
    expect(screen.queryByText('Currently Open Jobs')).not.toBeInTheDocument()
  })
})
