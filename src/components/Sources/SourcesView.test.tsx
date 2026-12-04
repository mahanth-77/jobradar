import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SourcesView } from './SourcesView'

describe('SourcesView', () => {
  it('labels the view as source monitoring and treats unknown health as unavailable', () => {
    render(<SourcesView sources={[]} />)
    expect(screen.getByRole('heading', { name: 'Source monitoring' })).toBeInTheDocument()
    expect(screen.getAllByText('Status unavailable').length).toBeGreaterThan(0)
  })
})
