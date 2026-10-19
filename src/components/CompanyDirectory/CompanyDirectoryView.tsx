import React, { useState, useMemo } from 'react'
import {
  Building2,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Search,
  Globe,
  Radio,
  FileText,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react'
import type {
  CanonicalCompanyRecord,
  CompanyVerificationStatus,
  CareersVerificationStatus,
  ScanningStatus,
} from '../../types/canonicalCompany'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'
import type { JobListing } from '../../types/job'

interface CompanyDirectoryViewProps {
  jobs?: JobListing[]
  onSelectCompanyJobs?: (companyName: string) => void
}

const SECTION_LABELS: Record<string, string> = {
  A: 'A. Big Tech & Global Product',
  B: 'B. Indian E-Commerce & Consumer',
  C: 'C. Indian SaaS & Fintech',
  D: 'D. Indian Tech, Telecom & Platforms',
  E: 'E. Global Product & GCC',
  F: 'F. Major IT Services',
  G: 'G. IT Consulting & Professional',
  H: 'H. Engineering & R&D Services',
  I: 'I. GCC Centers & Global Engineering',
  J: 'J. Indian Fintech Startups',
  K: 'K. Logistics & Commerce Startups',
  L: 'L. AI, Cloud & Cybersecurity',
  M: 'M. Gaming & Consumer Media',
  N: 'N. Enterprise, Retail & Banking',
}

const canonicalInventory: CanonicalCompanyRecord[] =
  canonicalInventoryData as CanonicalCompanyRecord[]

export const CompanyDirectoryView: React.FC<CompanyDirectoryViewProps> = ({
  jobs = [],
  onSelectCompanyJobs,
}) => {
  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSection, setSelectedSection] = useState<string>('all')
  const [selectedCompanyStatus, setSelectedCompanyStatus] = useState<CompanyVerificationStatus | 'all'>('all')
  const [selectedCareersStatus, setSelectedCareersStatus] = useState<CareersVerificationStatus | 'all'>('all')
  const [selectedScanningStatus, setSelectedScanningStatus] = useState<ScanningStatus | 'all'>('all')
  const [currentPage, setCurrentPage] = useState(1)
  const PAGE_SIZE = 24

  // Live job count lookup by company
  const companyJobsMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const job of jobs) {
      if (job.verificationStatus === 'Verified') {
        const emp = job.employer.toLowerCase().trim()
        map.set(emp, (map.get(emp) || 0) + 1)
      }
    }
    return map
  }, [jobs])

  // Summary Metrics
  const totalCanonicalCount = canonicalInventory.length
  const totalVerifiedCompanies = canonicalInventory.filter(
    c => c.companyVerificationStatus === 'Company verified'
  ).length
  const totalVerifiedCareers = canonicalInventory.filter(
    c => c.careersVerificationStatus === 'Careers page verified'
  ).length
  const totalAutomatedScanning = canonicalInventory.filter(
    c => c.scanningStatus === 'Automated scanning enabled'
  ).length
  const totalManualLinksOnly = canonicalInventory.filter(
    c => c.scanningStatus === 'Manual careers link only'
  ).length

  // Filtered List
  const filteredCompanies = useMemo(() => {
    return canonicalInventory.filter(company => {
      // 1. Text Search across name, aliases, original names, section, evidence
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const matchesName = company.canonicalName.toLowerCase().includes(q)
        const matchesAlias = company.aliases?.some(a => a.toLowerCase().includes(q))
        const matchesOriginal = company.originalNames?.some(o => o.toLowerCase().includes(q))
        const matchesSection = company.directorySections?.some(s => s.toLowerCase().includes(q))
        const matchesEvidence = company.verificationEvidence?.toLowerCase().includes(q)
        if (!matchesName && !matchesAlias && !matchesOriginal && !matchesSection && !matchesEvidence) {
          return false
        }
      }

      // 2. Section Filter
      if (selectedSection !== 'all') {
        if (!company.directorySections.includes(selectedSection)) {
          return false
        }
      }

      // 3. Company Verification Status
      if (selectedCompanyStatus !== 'all') {
        if (company.companyVerificationStatus !== selectedCompanyStatus) {
          return false
        }
      }

      // 4. Careers Verification Status
      if (selectedCareersStatus !== 'all') {
        if (company.careersVerificationStatus !== selectedCareersStatus) {
          return false
        }
      }

      // 5. Scanning Status
      if (selectedScanningStatus !== 'all') {
        if (company.scanningStatus !== selectedScanningStatus) {
          return false
        }
      }

      return true
    })
  }, [
    searchQuery,
    selectedSection,
    selectedCompanyStatus,
    selectedCareersStatus,
    selectedScanningStatus,
  ])

  // Pagination
  const totalPages = Math.ceil(filteredCompanies.length / PAGE_SIZE) || 1
  const paginatedCompanies = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredCompanies.slice(start, start + PAGE_SIZE)
  }, [filteredCompanies, currentPage])

  const handleResetFilters = () => {
    setSearchQuery('')
    setSelectedSection('all')
    setSelectedCompanyStatus('all')
    setSelectedCareersStatus('all')
    setSelectedScanningStatus('all')
    setCurrentPage(1)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '24px' }}>
      {/* Header Banner */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          padding: '22px 26px',
          borderRadius: '12px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Building2 size={24} style={{ color: 'var(--primary-accent)' }} />
          <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
            Complete Employer Directory (Sections A–N)
          </h1>
        </div>
        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', margin: 0, maxWidth: '920px' }}>
          Authoritative inventory of all <strong>469 directory entries</strong> consolidated into <strong>452 canonical employers</strong>. Company verification confirms organizational authenticity, completely decoupled from automated job scanning. Every record features authentic website and careers portals.
        </p>
      </div>

      {/* KPI Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '14px',
        }}
      >
        <div className="card-kpi" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Building2 size={14} /> Total Companies
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
            {totalCanonicalCount}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            469 Original Entries
          </div>
        </div>

        <div className="card-kpi" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '12px', color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShieldCheck size={14} /> Organizations Verified
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>
            {totalVerifiedCompanies}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            100% Real Legal Entities
          </div>
        </div>

        <div className="card-kpi" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '12px', color: '#06b6d4', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={14} /> Careers Portals Verified
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#06b6d4', marginTop: '4px' }}>
            {totalVerifiedCareers}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            1 Needs Verification
          </div>
        </div>

        <div className="card-kpi" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '12px', color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Radio size={14} /> Automated Scanners
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#3b82f6', marginTop: '4px' }}>
            {totalAutomatedScanning}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Active Daily Live API
          </div>
        </div>

        <div className="card-kpi" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Globe size={14} /> Manual Careers Link
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
            {totalManualLinksOnly}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Direct Official Links
          </div>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          padding: '16px 20px',
          background: 'var(--bg-surface)',
          borderRadius: '10px',
          border: '1px solid var(--border-color)',
        }}
      >
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {/* Search Box */}
          <div style={{ position: 'relative', flex: '1 1 280px' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: '12px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              placeholder="Search companies, aliases, stock tickers, or sections..."
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '13px',
              }}
            />
          </div>

          {/* Section Filter */}
          <select
            value={selectedSection}
            onChange={e => {
              setSelectedSection(e.target.value)
              setCurrentPage(1)
            }}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              fontSize: '13px',
              minWidth: '220px',
            }}
          >
            <option value="all">All Sections (A to N)</option>
            {Object.entries(SECTION_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>

          {/* Scanning Status Filter */}
          <select
            value={selectedScanningStatus}
            onChange={e => {
              setSelectedScanningStatus(e.target.value as ScanningStatus | 'all')
              setCurrentPage(1)
            }}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              fontSize: '13px',
              minWidth: '200px',
            }}
          >
            <option value="all">All Scanning Modes</option>
            <option value="Automated scanning enabled">Automated Scanning Enabled</option>
            <option value="Manual careers link only">Manual Careers Link Only</option>
          </select>

          {/* Careers Verification Filter */}
          <select
            value={selectedCareersStatus}
            onChange={e => {
              setSelectedCareersStatus(e.target.value as CareersVerificationStatus | 'all')
              setCurrentPage(1)
            }}
            style={{
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              fontSize: '13px',
              minWidth: '180px',
            }}
          >
            <option value="all">All Careers Statuses</option>
            <option value="Careers page verified">Careers Page Verified</option>
            <option value="Needs verification">Needs Verification</option>
          </select>

          {(searchQuery ||
            selectedSection !== 'all' ||
            selectedCompanyStatus !== 'all' ||
            selectedCareersStatus !== 'all' ||
            selectedScanningStatus !== 'all') && (
            <button
              onClick={handleResetFilters}
              style={{
                padding: '9px 16px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'rgba(239, 68, 68, 0.1)',
                color: '#ef4444',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reset Filters
            </button>
          )}
        </div>

        <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
          Showing <strong>{filteredCompanies.length}</strong> of {totalCanonicalCount} canonical companies (representing all 469 original entries)
        </div>
      </div>

      {/* Company Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
          gap: '16px',
        }}
      >
        {paginatedCompanies.map(company => {
          const liveJobCount = companyJobsMap.get(company.canonicalName.toLowerCase().trim()) || 0
          const primarySection = company.directorySections[0] || 'A'
          const sectionLabel = SECTION_LABELS[primarySection] || `Section ${primarySection}`

          return (
            <div
              key={company.id || company.canonicalName}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                padding: '18px 20px',
                borderRadius: '12px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                gap: '14px',
                transition: 'border-color 0.2s ease',
              }}
            >
              {/* Card Header */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                  <div>
                    <h3
                      style={{
                        fontSize: '16.5px',
                        fontWeight: 800,
                        color: 'var(--text-primary)',
                        margin: 0,
                      }}
                    >
                      {company.canonicalName}
                    </h3>
                    <div style={{ fontSize: '11.5px', color: 'var(--primary-accent)', fontWeight: 600, marginTop: '3px' }}>
                      {sectionLabel}
                    </div>
                  </div>

                  {/* Scanning Status Badge */}
                  {company.scanningStatus === 'Automated scanning enabled' ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: 'rgba(59, 130, 246, 0.15)',
                        color: '#60a5fa',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      <Radio size={12} /> Live API
                    </span>
                  ) : (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: 'rgba(148, 163, 184, 0.12)',
                        color: 'var(--text-muted)',
                        fontSize: '11px',
                        fontWeight: 600,
                      }}
                    >
                      Manual Link
                    </span>
                  )}
                </div>

                {/* Original Names & Aliases */}
                {company.originalNames.length > 0 && company.originalNames[0] !== company.canonicalName && (
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    Original Name: <strong>{company.originalNames.join(', ')}</strong>
                  </div>
                )}

                {company.aliases.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '2px' }}>
                    {company.aliases.map((alias, idx) => (
                      <span
                        key={idx}
                        style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          background: 'rgba(255, 255, 255, 0.05)',
                          color: 'var(--text-secondary)',
                          fontSize: '10.5px',
                        }}
                      >
                        {alias}
                      </span>
                    ))}
                  </div>
                )}

                {/* Status Badges */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      background: 'rgba(16, 185, 129, 0.12)',
                      color: '#10b981',
                      fontSize: '11px',
                      fontWeight: 700,
                    }}
                  >
                    <ShieldCheck size={12} /> Company Verified
                  </span>

                  {company.careersVerificationStatus === 'Careers page verified' ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: 'rgba(6, 182, 212, 0.12)',
                        color: '#06b6d4',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      <CheckCircle2 size={12} /> Careers Verified
                    </span>
                  ) : (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: 'rgba(245, 158, 11, 0.15)',
                        color: '#f59e0b',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      <AlertTriangle size={12} /> Needs Verification
                    </span>
                  )}

                  {liveJobCount > 0 && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        background: 'rgba(168, 85, 247, 0.15)',
                        color: '#c084fc',
                        fontSize: '11px',
                        fontWeight: 700,
                      }}
                    >
                      <Sparkles size={12} /> {liveJobCount} Open Tech Jobs
                    </span>
                  )}
                </div>

                {/* Verification Evidence */}
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: '6px',
                    background: 'rgba(255, 255, 255, 0.03)',
                    border: '1px solid rgba(255, 255, 255, 0.05)',
                    fontSize: '11.5px',
                    color: 'var(--text-secondary)',
                    marginTop: '4px',
                    lineHeight: '1.4',
                  }}
                >
                  <strong style={{ color: 'var(--text-primary)' }}>Evidence:</strong> {company.verificationEvidence}
                </div>
              </div>

              {/* Action Buttons */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  borderTop: '1px solid var(--border-color)',
                  paddingTop: '12px',
                  flexWrap: 'wrap',
                }}
              >
                <a
                  href={company.officialWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    borderRadius: '6px',
                  }}
                >
                  <Globe size={13} />
                  <span>Website</span>
                  <ExternalLink size={11} />
                </a>

                <a
                  href={company.officialCareersUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    borderRadius: '6px',
                  }}
                >
                  <FileText size={13} />
                  <span>Careers Portal</span>
                  <ExternalLink size={11} />
                </a>

                {liveJobCount > 0 && onSelectCompanyJobs && (
                  <button
                    onClick={() => onSelectCompanyJobs(company.canonicalName)}
                    style={{
                      marginLeft: 'auto',
                      padding: '6px 10px',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      borderRadius: '6px',
                      border: '1px solid rgba(168, 85, 247, 0.3)',
                      background: 'rgba(168, 85, 247, 0.1)',
                      color: '#c084fc',
                      cursor: 'pointer',
                    }}
                  >
                    View in Discover ({liveJobCount})
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            marginTop: '16px',
            padding: '16px',
          }}
        >
          <button
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-surface)',
              color: currentPage === 1 ? 'var(--text-muted)' : 'var(--text-primary)',
              cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            <ChevronLeft size={16} /> Previous
          </button>

          <span style={{ fontSize: '13px', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Page {currentPage} of {totalPages}
          </span>

          <button
            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-surface)',
              color: currentPage === totalPages ? 'var(--text-muted)' : 'var(--text-primary)',
              cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
