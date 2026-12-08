import React, { useCallback, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle, ArrowUpRight, ChevronLeft, ChevronRight,
  CircleHelp, ExternalLink, Globe2, LayoutGrid, ListFilter, Radio, Search, Table2, XCircle,
} from 'lucide-react'
import type {
  CanonicalCompanyRecord, CompanyVerificationStatus, CareersVerificationStatus,
  ScanningStatus, IntegrationStatus,
} from '../../types/canonicalCompany'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'
import type { JobListing } from '../../types/job'

interface CompanyDirectoryViewProps {
  jobs?: JobListing[]
  onSelectCompanyJobs?: (companyName: string) => void
}

const SECTION_LABELS: Record<string, string> = {
  A: 'Big Tech & Global Product', B: 'Indian E-Commerce & Consumer',
  C: 'Indian SaaS & Fintech', D: 'Indian Tech, Telecom & Platforms',
  E: 'Global Product & GCC', F: 'Major IT Services',
  G: 'IT Consulting & Professional', H: 'Engineering & R&D Services',
  I: 'GCC Centers & Global Engineering', J: 'Indian Fintech Startups',
  K: 'Logistics & Commerce Startups', L: 'AI, Cloud & Cybersecurity',
  M: 'Gaming & Consumer Media', N: 'Enterprise, Retail & Banking',
}

const inventory = canonicalInventoryData as CanonicalCompanyRecord[]
const AUTO_STATUSES: IntegrationStatus[] = ['AUTOMATED_SUCCESS', 'AUTOMATED_PARTIAL', 'LIVE_API']

function integrationLabel(status: IntegrationStatus): string {
  switch (status) {
    case 'AUTOMATED_SUCCESS':
    case 'LIVE_API': return 'Automated source'
    case 'AUTOMATED_PARTIAL': return 'Partial scan'
    case 'CAREERS_LINK_ONLY': return 'Careers link only'
    case 'BLOCKED_OR_RESTRICTED': return 'Access restricted'
    case 'ENDPOINT_UNAVAILABLE': return 'Endpoint unavailable'
    default: return 'Needs verification'
  }
}

function integrationTone(status: IntegrationStatus): string {
  if (status === 'AUTOMATED_SUCCESS' || status === 'LIVE_API') return 'success'
  if (status === 'AUTOMATED_PARTIAL') return 'warning'
  if (status === 'BLOCKED_OR_RESTRICTED') return 'warning'
  if (status === 'ENDPOINT_UNAVAILABLE') return 'danger'
  if (status === 'NEEDS_VERIFICATION') return 'review'
  return 'neutral'
}

function formatProvider(provider: string): string {
  if (!provider || provider === 'custom_portal') return 'Custom portal'
  return provider.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase())
}

export const CompanyDirectoryView: React.FC<CompanyDirectoryViewProps> = ({
  jobs = [], onSelectCompanyJobs,
}) => {
  const focusMobileRecord = useCallback((node: HTMLElement | null) => {
    if (node && window.matchMedia?.('(max-width: 680px)').matches) node.focus()
  }, [])
  const employerTrigger = useRef<HTMLButtonElement>(null)
  const [selectedEmployer, setSelectedEmployer] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'matrix' | 'profiles'>('matrix')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSection, setSelectedSection] = useState('all')
  const [selectedCompanyStatus, setSelectedCompanyStatus] = useState<CompanyVerificationStatus | 'all'>('all')
  const [selectedCareersStatus, setSelectedCareersStatus] = useState<CareersVerificationStatus | 'all'>('all')
  const [selectedScanningStatus, setSelectedScanningStatus] = useState<ScanningStatus | 'all'>('all')
  const [selectedAtsProvider, setSelectedAtsProvider] = useState('all')
  const [selectedIntegrationStatus, setSelectedIntegrationStatus] = useState('all')
  const [selectedJobsFilter, setSelectedJobsFilter] = useState<'all' | 'with_jobs' | 'zero_jobs'>('all')
  const [currentPage, setCurrentPage] = useState(1)

  const pageSize = viewMode === 'matrix' ? 40 : 24
  const companyJobsMap = useMemo(() => {
    const counts = new Map<string, number>()
    for (const job of jobs) {
      if (job.verificationStatus !== 'Verified') continue
      const key = job.employer.toLocaleLowerCase().trim()
      counts.set(key, (counts.get(key) || 0) + 1)
    }
    return counts
  }, [jobs])

  const counts = useMemo(() => {
    const result = {
      total: inventory.length, automated: 0, direct: 0, restricted: 0, unavailable: 0, review: 0,
    }
    for (const company of inventory) {
      if (AUTO_STATUSES.includes(company.integrationStatus)) result.automated++
      else if (company.integrationStatus === 'CAREERS_LINK_ONLY') result.direct++
      else if (company.integrationStatus === 'BLOCKED_OR_RESTRICTED') result.restricted++
      else if (company.integrationStatus === 'ENDPOINT_UNAVAILABLE') result.unavailable++
      else if (company.integrationStatus === 'NEEDS_VERIFICATION') result.review++
    }
    return result
  }, [])

  const providerCounts = useMemo(() => {
    const result = new Map<string, number>()
    for (const company of inventory) {
      const provider = company.atsProvider || 'custom_portal'
      result.set(provider, (result.get(provider) || 0) + 1)
    }
    return [...result.entries()].sort((a, b) => b[1] - a[1])
  }, [])

  const filteredCompanies = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase()
    return inventory.filter(company => {
      if (query) {
        const searchable = [
          company.canonicalName, ...(company.aliases || []), ...(company.originalNames || []),
          ...(company.directorySections || []), ...(company.directoryCategories || []),
          company.verificationEvidence, company.atsProvider, company.boardIdentifier || '',
        ].join(' ').toLocaleLowerCase()
        if (!searchable.includes(query)) return false
      }
      if (selectedSection !== 'all' && !company.directorySections.includes(selectedSection)) return false
      if (selectedCompanyStatus !== 'all' && company.companyVerificationStatus !== selectedCompanyStatus) return false
      if (selectedCareersStatus !== 'all' && company.careersVerificationStatus !== selectedCareersStatus) return false
      if (selectedScanningStatus !== 'all' && company.scanningStatus !== selectedScanningStatus) return false
      if (selectedAtsProvider !== 'all' && company.atsProvider !== selectedAtsProvider) return false
      if (selectedIntegrationStatus !== 'all') {
        if (selectedIntegrationStatus === 'AUTOMATED_SUCCESS') {
          if (!AUTO_STATUSES.includes(company.integrationStatus)) return false
        } else if (company.integrationStatus !== selectedIntegrationStatus) return false
      }
      const liveCount = companyJobsMap.get(company.canonicalName.toLocaleLowerCase().trim()) || 0
      if (selectedJobsFilter === 'with_jobs' && liveCount === 0) return false
      if (selectedJobsFilter === 'zero_jobs' && liveCount > 0) return false
      return true
    })
  }, [
    searchQuery, selectedSection, selectedCompanyStatus, selectedCareersStatus,
    selectedScanningStatus, selectedAtsProvider, selectedIntegrationStatus,
    selectedJobsFilter, companyJobsMap,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredCompanies.length / pageSize))
  const visibleCompanies = filteredCompanies.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const selectedCompany = visibleCompanies.find(company => company.canonicalName === selectedEmployer)
  const activeFilterCount = [
    selectedSection !== 'all', selectedCompanyStatus !== 'all', selectedCareersStatus !== 'all',
    selectedScanningStatus !== 'all', selectedAtsProvider !== 'all',
    selectedIntegrationStatus !== 'all', selectedJobsFilter !== 'all',
  ].filter(Boolean).length + (searchQuery.trim() ? 1 : 0)

  const resetFilters = () => {
    setSearchQuery('')
    setSelectedSection('all')
    setSelectedCompanyStatus('all')
    setSelectedCareersStatus('all')
    setSelectedScanningStatus('all')
    setSelectedAtsProvider('all')
    setSelectedIntegrationStatus('all')
    setSelectedJobsFilter('all')
    setCurrentPage(1)
  }

  const updateFilter = (setter: (value: never) => void, value: string) => {
    setter(value as never)
    setCurrentPage(1)
  }

  const renderStatus = (status: IntegrationStatus) => (
    <span className={`directory-status directory-status--${integrationTone(status)}`}>
      {status === 'AUTOMATED_SUCCESS' || status === 'LIVE_API' ? <Radio size={12} /> :
        status === 'ENDPOINT_UNAVAILABLE' ? <XCircle size={12} /> :
        status === 'BLOCKED_OR_RESTRICTED' || status === 'AUTOMATED_PARTIAL' ? <AlertTriangle size={12} /> :
        status === 'NEEDS_VERIFICATION' ? <CircleHelp size={12} /> : <Globe2 size={12} />}
      {integrationLabel(status)}
    </span>
  )

  const renderCompanyLinks = (company: CanonicalCompanyRecord) => (
    <div className="directory-links">
      {company.officialWebsiteUrl && (
        <a href={company.officialWebsiteUrl} target="_blank" rel="noopener noreferrer">
          Website <ArrowUpRight size={13} />
        </a>
      )}
      {company.officialCareersUrl && (
        <a href={company.officialCareersUrl} target="_blank" rel="noopener noreferrer">
          Careers <ExternalLink size={13} />
        </a>
      )}
    </div>
  )

  const renderJobCount = (company: CanonicalCompanyRecord) => {
    const liveCount = companyJobsMap.get(company.canonicalName.toLocaleLowerCase().trim()) || 0
    return liveCount > 0 ? (
      <button className="directory-job-count" type="button" onClick={() => onSelectCompanyJobs?.(company.canonicalName)}>
        {liveCount} verified {liveCount === 1 ? 'listing' : 'listings'} <ArrowUpRight size={13} />
      </button>
    ) : <span className="directory-zero-count">No verified listings in current feed</span>
  }

  return (
    <section className="company-directory" aria-labelledby="company-directory-title">
      <header className="directory-heading">
        <div className="directory-heading__copy">
          <h1 id="company-directory-title">Company directory</h1>
          <p>Find employers, open their official careers sites, and check JobRadar coverage.</p>
        </div>
        <div className="directory-heading__meta">
          <span className="directory-total">{counts.total.toLocaleString('en-IN')}</span>
          <span>canonical employers</span>
        </div>
      </header>

      <section className="directory-explorer" aria-label="Find and filter employers">
        <div className="directory-explorer__top">
          <label className="directory-search">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Search company directory</span>
            <input value={searchQuery} onChange={event => { setSearchQuery(event.target.value); setCurrentPage(1) }}
              placeholder="Search employers, aliases, categories or ATS…" />
            {searchQuery && <button type="button" aria-label="Clear search" onClick={() => { setSearchQuery(''); setCurrentPage(1) }}>×</button>}
          </label>
          <div className="directory-view-switch" role="group" aria-label="Directory layout">
            <button type="button" aria-pressed={viewMode === 'matrix'} className={viewMode === 'matrix' ? 'is-active' : ''}
              onClick={() => { setViewMode('matrix'); setCurrentPage(1) }}><Table2 size={15} /> Registry</button>
            <button type="button" aria-pressed={viewMode === 'profiles'} className={viewMode === 'profiles' ? 'is-active' : ''}
              onClick={() => { setViewMode('profiles'); setCurrentPage(1) }}><LayoutGrid size={15} /> Profiles</button>
          </div>
        </div>

        <details className="directory-controls">
          <summary>Filter employers {activeFilterCount > 0 && <span>· {activeFilterCount} active</span>}</summary>
        <div className="directory-filters">
          <label><span>Section</span><select value={selectedSection} onChange={e => updateFilter(setSelectedSection as (value: never) => void, e.target.value)}>
            <option value="all">All sections</option>
            {Object.entries(SECTION_LABELS).map(([code, label]) => <option key={code} value={code}>{code} · {label}</option>)}
          </select></label>
          <label><span>Source coverage</span><select value={selectedIntegrationStatus} onChange={e => updateFilter(setSelectedIntegrationStatus as (value: never) => void, e.target.value)}>
            <option value="all">All coverage states</option>
            <option value="AUTOMATED_SUCCESS">Automated source (incl. partial)</option>
            <option value="CAREERS_LINK_ONLY">Careers link only</option>
            <option value="BLOCKED_OR_RESTRICTED">Access restricted</option>
            <option value="ENDPOINT_UNAVAILABLE">Endpoint unavailable</option>
            <option value="NEEDS_VERIFICATION">Needs verification</option>
          </select></label>
          <label><span>ATS platform</span><select value={selectedAtsProvider} onChange={e => updateFilter(setSelectedAtsProvider as (value: never) => void, e.target.value)}>
            <option value="all">All platforms</option>
            {providerCounts.map(([provider, count]) => <option key={provider} value={provider}>{formatProvider(provider)} ({count})</option>)}
          </select></label>
          <label><span>Verified job feed</span><select value={selectedJobsFilter} onChange={e => updateFilter(setSelectedJobsFilter as (value: never) => void, e.target.value)}>
            <option value="all">Any job count</option><option value="with_jobs">Has verified listings</option><option value="zero_jobs">No verified roles</option>
          </select></label>
          <label><span>Company record</span><select value={selectedCompanyStatus} onChange={e => updateFilter(setSelectedCompanyStatus as (value: never) => void, e.target.value)}>
            <option value="all">All company records</option><option value="Company verified">Company verified</option><option value="Needs verification">Needs verification</option>
          </select></label>
          <label><span>Careers destination</span><select value={selectedCareersStatus} onChange={e => updateFilter(setSelectedCareersStatus as (value: never) => void, e.target.value)}>
            <option value="all">All destinations</option><option value="Careers page verified">Careers page verified</option><option value="Needs verification">Needs verification</option>
          </select></label>
          <label><span>Scan state</span><select value={selectedScanningStatus} onChange={e => updateFilter(setSelectedScanningStatus as (value: never) => void, e.target.value)}>
            <option value="all">All scan states</option><option value="Automated scanning enabled">Automated scanning enabled</option><option value="Manual careers link only">Manual careers link only</option><option value="Partial scan failure">Partial scan failure</option><option value="Scan failed">Scan failed</option>
          </select></label>
          {activeFilterCount > 0 && <button type="button" className="directory-reset" onClick={resetFilters}><ListFilter size={14} /> Clear {activeFilterCount} filters</button>}
        </div>
      <section className="directory-summary" aria-label="Directory coverage summary">
        <button type="button" className={`directory-summary__item ${activeFilterCount === 0 ? 'is-selected' : ''}`}
          onClick={resetFilters}>
          <span className="directory-summary__label">All employers</span><strong>{counts.total}</strong><span>Canonical records</span>
        </button>
        <button type="button" className={`directory-summary__item ${selectedIntegrationStatus === 'AUTOMATED_SUCCESS' ? 'is-selected' : ''}`}
          onClick={() => { setSelectedIntegrationStatus(selectedIntegrationStatus === 'AUTOMATED_SUCCESS' ? 'all' : 'AUTOMATED_SUCCESS'); setCurrentPage(1) }}>
          <span className="directory-summary__label">Automated sources</span><strong>{counts.automated}</strong><span>Includes partial integrations</span>
        </button>
        <button type="button" className={`directory-summary__item ${selectedIntegrationStatus === 'CAREERS_LINK_ONLY' ? 'is-selected' : ''}`}
          onClick={() => { setSelectedIntegrationStatus(selectedIntegrationStatus === 'CAREERS_LINK_ONLY' ? 'all' : 'CAREERS_LINK_ONLY'); setCurrentPage(1) }}>
          <span className="directory-summary__label">Direct careers links</span><strong>{counts.direct}</strong><span>Manual destination only</span>
        </button>
        <button type="button" className={`directory-summary__item ${selectedIntegrationStatus === 'BLOCKED_OR_RESTRICTED' ? 'is-selected' : ''}`}
          onClick={() => { setSelectedIntegrationStatus(selectedIntegrationStatus === 'BLOCKED_OR_RESTRICTED' ? 'all' : 'BLOCKED_OR_RESTRICTED'); setCurrentPage(1) }}>
          <span className="directory-summary__label">Restricted access</span><strong>{counts.restricted}</strong><span>Connector access limited</span>
        </button>
        <button type="button" className={`directory-summary__item ${selectedIntegrationStatus === 'ENDPOINT_UNAVAILABLE' ? 'is-selected' : ''}`}
          onClick={() => { setSelectedIntegrationStatus(selectedIntegrationStatus === 'ENDPOINT_UNAVAILABLE' ? 'all' : 'ENDPOINT_UNAVAILABLE'); setCurrentPage(1) }}>
          <span className="directory-summary__label">Unavailable endpoints</span><strong>{counts.unavailable}</strong><span>Requires rechecking</span>
        </button>
        <button type="button" className={`directory-summary__item ${selectedIntegrationStatus === 'NEEDS_VERIFICATION' ? 'is-selected' : ''}`}
          onClick={() => { setSelectedIntegrationStatus(selectedIntegrationStatus === 'NEEDS_VERIFICATION' ? 'all' : 'NEEDS_VERIFICATION'); setCurrentPage(1) }}>
          <span className="directory-summary__label">Needs review</span><strong>{counts.review}</strong><span>Evidence incomplete</span>
        </button>
      </section>

        </details>
        <div className="directory-results-line">
          <span><strong>{filteredCompanies.length.toLocaleString('en-IN')}</strong> matching employers <span className="directory-results-muted">of {counts.total.toLocaleString('en-IN')}</span></span>
          <span>{viewMode === 'matrix' ? 'Registry view' : 'Profile view'} · {pageSize} per page</span>
        </div>
      </section>

      {filteredCompanies.length === 0 ? (
        <section className="directory-empty" aria-live="polite">
          <Search size={22} /><h2>No employers match these filters</h2>
          <p>Try a different name or clear one or more filters.</p>
          <button type="button" onClick={resetFilters}>Clear filters</button>
        </section>
      ) : viewMode === 'matrix' ? (
        <section className="directory-reading" aria-label="Employer registry">
          {selectedCompany && <aside className="directory-record" aria-label="Selected employer" tabIndex={-1} key={selectedCompany.canonicalName} ref={focusMobileRecord}>
            <button className="btn-secondary" type="button" onClick={() => { setSelectedEmployer(null); employerTrigger.current?.focus() }}>Close employer record</button>
            <h2>{selectedCompany.canonicalName}</h2>
            <p>{formatProvider(selectedCompany.atsProvider)} · {selectedCompany.scanningStatus}</p>
            {renderStatus(selectedCompany.integrationStatus)}
            <p>{selectedCompany.verificationEvidence || selectedCompany.missingReason || 'No verification note recorded.'}</p>
            {renderCompanyLinks(selectedCompany)}
            {renderJobCount(selectedCompany)}
          </aside>}
          <div className="directory-table-wrap">
          <div className="directory-table-scroll">
            <table className="directory-table">
              <thead><tr><th scope="col">No.</th><th scope="col">Employer</th><th scope="col">ATS</th><th scope="col">Source coverage</th><th scope="col">Careers</th><th scope="col">Verified roles</th><th scope="col">Record note</th></tr></thead>
              <tbody>{visibleCompanies.map((company, index) => {
                const section = company.directorySections[0] || '—'
                return <tr key={company.id || company.canonicalName}>
                  <td className="directory-row-number">{((currentPage - 1) * pageSize + index + 1).toString().padStart(3, '0')}</td>
                  <td><button type="button" className="directory-company-name record-select" aria-pressed={selectedEmployer === company.canonicalName} onClick={event => { employerTrigger.current = event.currentTarget; setSelectedEmployer(company.canonicalName) }}>{company.canonicalName}</button>
                    <div className="directory-company-meta">{section} · {SECTION_LABELS[section] || 'Unclassified'}</div>
                    {company.aliases.length > 0 && <div className="directory-aliases">Also listed as {company.aliases.join(', ')}</div>}
                  </td>
                  <td><span className="directory-provider">{formatProvider(company.atsProvider)}</span></td>
                  <td>{renderStatus(company.integrationStatus)}<div className="directory-scan-state">{company.scanningStatus}</div></td>
                  <td><a className="directory-inline-link" href={company.officialCareersUrl} target="_blank" rel="noopener noreferrer">Open careers <ArrowUpRight size={13} /></a></td>
                  <td>{renderJobCount(company)}</td>
                  <td className="directory-note">{company.missingReason || company.verificationEvidence || 'No additional note recorded.'}</td>
                </tr>
              })}</tbody>
            </table>
          </div>
          </div>
        </section>
      ) : (
        <section className="directory-profile-list" aria-label="Employer profiles">
          {visibleCompanies.map((company, index) => {
            const section = company.directorySections[0] || '—'
            return <article className="directory-profile" key={company.id || company.canonicalName}>
              <div className="directory-profile__index">{((currentPage - 1) * pageSize + index + 1).toString().padStart(3, '0')}</div>
              <div className="directory-profile__main">
                <div className="directory-profile__top"><div><span className="directory-eyebrow">{section} / {SECTION_LABELS[section] || 'Unclassified'}</span><h2>{company.canonicalName}</h2></div>{renderStatus(company.integrationStatus)}</div>
                <p>{company.verificationEvidence || company.missingReason || 'No verification note recorded.'}</p>
                {(company.aliases.length > 0 || company.originalNames.length > 0) && <div className="directory-aliases">
                  {company.aliases.length > 0 && <>Aliases: {company.aliases.join(', ')}</>}
                  {company.originalNames.length > 0 && <> · Original entries: {company.originalNames.join(', ')}</>}
                </div>}
                <div className="directory-profile__facts"><span>ATS <strong>{formatProvider(company.atsProvider)}</strong></span><span>Company <strong>{company.companyVerificationStatus}</strong></span><span>Careers <strong>{company.careersVerificationStatus}</strong></span><span>Scan <strong>{company.scanningStatus}</strong></span></div>
                <div className="directory-profile__bottom">{renderCompanyLinks(company)}{renderJobCount(company)}</div>
              </div>
            </article>
          })}
        </section>
      )}

      {totalPages > 1 && <nav className="directory-pagination" aria-label="Company directory pages">
        <button type="button" onClick={() => setCurrentPage(page => Math.max(1, page - 1))} disabled={currentPage === 1}><ChevronLeft size={16} /> Previous</button>
        <span>Page <strong>{currentPage}</strong> of {totalPages}</span>
        <button type="button" onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))} disabled={currentPage === totalPages}>Next <ChevronRight size={16} /></button>
      </nav>}
    </section>
  )
}
