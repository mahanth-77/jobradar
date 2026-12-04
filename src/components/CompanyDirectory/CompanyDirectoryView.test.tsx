import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { CompanyDirectoryView } from './CompanyDirectoryView'

describe('CompanyDirectoryView', () => {
  it('renders the canonical registry and supports company search', () => {
    render(<CompanyDirectoryView />)

    expect(screen.getByRole('heading', { name: 'Company directory' })).toBeInTheDocument()
    expect(screen.getByText('Google')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('textbox', { name: 'Search company directory' }), {
      target: { value: 'Microsoft' },
    })

    expect(screen.getByText('Microsoft')).toBeInTheDocument()
    expect(screen.queryByText('Google')).not.toBeInTheDocument()
    expect(document.querySelector('.directory-results-line')?.textContent).toMatch(/\d+ matching employers/)
    fireEvent.click(screen.getByRole('button', { name: /All employers/ }))
    expect(screen.getByText('Google')).toBeInTheDocument()
  })

  it('offers an honest empty state and clears filters', () => {
    render(<CompanyDirectoryView />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Search company directory' }), {
      target: { value: 'no-such-employer-should-exist' },
    })

    expect(screen.getByRole('heading', { name: 'No employers match these filters' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('Google')).toBeInTheDocument()
  })

  it('switches to profile view and retains official destination links', () => {
    render(<CompanyDirectoryView />)
    fireEvent.click(screen.getByRole('button', { name: /Profiles/ }))

    expect(screen.getByRole('region', { name: 'Employer profiles' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Google' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Careers/ }).length).toBeGreaterThan(0)
  })

  it('keeps verified-job navigation wired to the selected employer', () => {
    const onSelectCompanyJobs = vi.fn()
    const jobs = [{
      employer: 'Google',
      verificationStatus: 'Verified',
    }] as never
    render(<CompanyDirectoryView jobs={jobs} onSelectCompanyJobs={onSelectCompanyJobs} />)
    fireEvent.click(screen.getByRole('button', { name: /verified listing/ }))
    expect(onSelectCompanyJobs).toHaveBeenCalledWith('Google')
  })
})
