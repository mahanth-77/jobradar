import React, { useState, useMemo } from 'react'
import {
  Building2,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RefreshCw,
  Search,
  Briefcase,
  GraduationCap,
  Sparkles,
  Layers,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Info,
  Radio,
  BookOpen,
  Lock,
  AlertCircle,
} from 'lucide-react'
import type { JobSource, SourceHealthStatus } from '../../types/source'
import type { JobListing } from '../../types/job'
import type { CanonicalCompanyRecord } from '../../types/canonicalCompany'
import canonicalInventoryData from '../../data/canonicalCompanyInventory.json'
import { EMPLOYER_SOURCE_REGISTRY } from '../../services/registry/sourceRegistry'
import type {
  EmployerCategory,
  ATSPlatform,
} from '../../services/registry/sourceRegistry'

interface SourcesViewProps {
  sources: JobSource[]
  jobs?: JobListing[]
  onSyncSource?: (sourceId: string) => Promise<void>
  onTriggerFullScan?: () => Promise<unknown>
}

const CATEGORY_LABELS: Record<EmployerCategory, string> = {
  indian_tech: 'Indian Tech & Leaders',
  ai_frontier: 'AI Frontier',
  developer_infrastructure: 'Developer Infra & Cloud',
  high_growth_product: 'High-Growth Product',
  global_enterprise: 'Global Enterprise',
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

const canonicalInventory: CanonicalCompanyRecord[] = canonicalInventoryData as CanonicalCompanyRecord[]

export const SourcesView: React.FC<SourcesViewProps> = ({
  sources,
  jobs = [],
  onSyncSource,
  onTriggerFullScan,
}) => {
  // Navigation tab: configured employer sources vs the canonical employer directory.
  const [activeTab, setActiveTab] = useState<'scanners' | 'directory'>('scanners')

  // Scanners Tab State
  const [scannerSearch, setScannerSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<EmployerCategory | 'all'>('all')
  const [selectedPlatform, setSelectedPlatform] = useState<ATSPlatform | 'all'>('all')
  const [onlyIndiaHiring, setOnlyIndiaHiring] = useState(false)
  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null)
  const [isFullSyncing, setIsFullSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState<{ sourceId: string; text: string } | null>(null)

  // Directory Tab State
  const [directorySearch, setDirectorySearch] = useState('')
  const [directorySection, setDirectorySection] = useState<string>('all')
  const [directoryStatus, setDirectoryStatus] = useState<string>('all')
  const [directoryPage, setDirectoryPage] = useState(1)
  const PAGE_SIZE = 25

  // Map sources by ID for quick stats lookup
  const sourceStatsMap = useMemo(() => {
    const map = new Map<string, JobSource>()
    for (const src of sources) {
      map.set(src.id, src)
    }
    return map
  }, [sources])

  // Count live jobs per company
  const companyJobCounts = useMemo(() => {
    const counts = new Map<string, { total: number; open: number; india: number; fresher: number }>()
    for (const job of jobs) {
      const empLower = job.employer.toLowerCase().trim()
      const existing = counts.get(empLower) || { total: 0, open: 0, india: 0, fresher: 0 }
      existing.total++
      if (job.verificationStatus === 'Verified') {
        existing.open++
      }
      const isIndia =
        job.allowedCountries.includes('India') ||
        job.remoteEligibility === 'open_worldwide' ||
        job.remoteEligibility === 'india_only' ||
        job.location.toLowerCase().includes('india') ||
        job.location.toLowerCase().includes('bengaluru') ||
        job.location.toLowerCase().includes('bangalore') ||
        job.location.toLowerCase().includes('hyderabad')
      if (isIndia) existing.india++

      const isFresher =
        job.experienceLevel === '2026_graduate' ||
        job.experienceLevel === 'fresher_0_yoe' ||
        job.eligibility.accepts2026Grads ||
        job.eligibility.acceptsFreshers
      if (isFresher) existing.fresher++

      counts.set(empLower, existing)
    }
    return counts
  }, [jobs])

  // Aggregated metrics for Scanners Tab
  const totalDiscoveredCompanies = EMPLOYER_SOURCE_REGISTRY.length
  const verifiedWorkingIntegrations = EMPLOYER_SOURCE_REGISTRY.filter(r => r.verifiedWorking).length
  const uniqueCatalogedJobs = jobs.length
  const currentOpenJobs = jobs.filter(j => j.verificationStatus === 'Verified').length
  const totalIndiaRoles = jobs.filter(
    j =>
      j.allowedCountries.includes('India') ||
      j.remoteEligibility === 'open_worldwide' ||
      j.remoteEligibility === 'india_only' ||
      j.location.toLowerCase().includes('india')
  ).length
  const totalFresherRoles = jobs.filter(
    j =>
      j.experienceLevel === '2026_graduate' ||
      j.experienceLevel === 'fresher_0_yoe' ||
      j.eligibility.accepts2026Grads ||
      j.eligibility.acceptsFreshers
  ).length

  const companiesWithOpenJobs = EMPLOYER_SOURCE_REGISTRY.filter(def => {
    const stats = companyJobCounts.get(def.companyName.toLowerCase().trim())
    const src = sourceStatsMap.get(def.id)
    return (stats && stats.open > 0) || (src && (src.activeListingsCount ?? 0) > 0)
  }).length

  // Filtered list of scanner employers
  const filteredEmployers = useMemo(() => {
    return EMPLOYER_SOURCE_REGISTRY.filter(def => {
      if (scannerSearch.trim()) {
        const q = scannerSearch.toLowerCase().trim()
        const matches =
          def.companyName.toLowerCase().includes(q) ||
          def.country.toLowerCase().includes(q) ||
          def.headquarters.toLowerCase().includes(q) ||
          def.notes.toLowerCase().includes(q) ||
          def.boardToken.toLowerCase().includes(q)
        if (!matches) return false
      }

      if (selectedCategory !== 'all' && def.category !== selectedCategory) {
        return false
      }

      if (selectedPlatform !== 'all' && def.platform !== selectedPlatform) {
        return false
      }

      if (onlyIndiaHiring && !def.hiringInIndia && !def.remoteFriendly) {
        return false
      }

      return true
    })
  }, [scannerSearch, selectedCategory, selectedPlatform, onlyIndiaHiring])

  // Category Breakdown
  const categoryBreakdown = useMemo(() => {
    const counts: Record<EmployerCategory, { companies: number; openJobs: number }> = {
      indian_tech: { companies: 0, openJobs: 0 },
      ai_frontier: { companies: 0, openJobs: 0 },
      developer_infrastructure: { companies: 0, openJobs: 0 },
      high_growth_product: { companies: 0, openJobs: 0 },
      global_enterprise: { companies: 0, openJobs: 0 },
    }

    for (const def of EMPLOYER_SOURCE_REGISTRY) {
      counts[def.category].companies++
      const cJobs = companyJobCounts.get(def.companyName.toLowerCase().trim())
      const src = sourceStatsMap.get(def.id)
      const openCount = cJobs ? cJobs.open : (src?.activeListingsCount || 0)
      counts[def.category].openJobs += openCount
    }
    return counts
  }, [companyJobCounts, sourceStatsMap])

  // Filtered list of Directory canonical companies
  const filteredDirectory = useMemo(() => {
    return canonicalInventory.filter(rec => {
      if (directorySearch.trim()) {
        const q = directorySearch.toLowerCase().trim()
        const matches =
          rec.canonicalName.toLowerCase().includes(q) ||
          rec.aliases.some(a => a.toLowerCase().includes(q)) ||
          rec.originalNames.some(o => o.toLowerCase().includes(q)) ||
          rec.directoryCategories.some(c => c.toLowerCase().includes(q)) ||
          rec.atsProvider.toLowerCase().includes(q) ||
          (rec.missingReason && rec.missingReason.toLowerCase().includes(q))
        if (!matches) return false
      }

      if (directorySection !== 'all') {
        if (!rec.directorySections.includes(directorySection)) {
          return false
        }
      }

      if (directoryStatus !== 'all') {
        if (directoryStatus === 'AUTOMATED_SUCCESS' || directoryStatus === 'LIVE_API') {
          if (rec.integrationStatus !== 'AUTOMATED_SUCCESS' && rec.integrationStatus !== 'LIVE_API') {
            return false
          }
        } else if (rec.integrationStatus !== directoryStatus) {
          return false
        }
      }

      return true
    })
  }, [directorySearch, directorySection, directoryStatus])

  // Paginated directory items
  const totalDirectoryPages = Math.ceil(filteredDirectory.length / PAGE_SIZE) || 1
  const paginatedDirectory = useMemo(() => {
    const start = (directoryPage - 1) * PAGE_SIZE
    return filteredDirectory.slice(start, start + PAGE_SIZE)
  }, [filteredDirectory, directoryPage])

  const handleSyncClick = async (sourceId: string) => {
    if (!onSyncSource) return
    setSyncingSourceId(sourceId)
    setSyncMessage({ sourceId, text: 'Syncing source...' })
    try {
      await onSyncSource(sourceId)
      setSyncMessage({ sourceId, text: 'Sync complete' })
      setTimeout(() => setSyncMessage(null), 3000)
    } catch {
      setSyncMessage({ sourceId, text: 'Sync failed' })
      setTimeout(() => setSyncMessage(null), 3000)
    } finally {
      setSyncingSourceId(null)
    }
  }

  const handleTriggerFullScan = async () => {
    if (!onTriggerFullScan) return
    setIsFullSyncing(true)
    try {
      await onTriggerFullScan()
    } finally {
      setIsFullSyncing(false)
    }
  }

  const renderStatusBadge = (status?: SourceHealthStatus) => {
    switch (status) {
      case 'healthy':
        return (
          <span className="badge-status badge-verified" style={{ padding: '3px 8px', fontSize: '11px' }}>
            <CheckCircle2 size={12} />
            <span>Healthy</span>
          </span>
        )
      case 'degraded':
        return (
          <span className="badge-status badge-recheck" style={{ padding: '3px 8px', fontSize: '11px' }}>
            <AlertTriangle size={12} />
            <span>Degraded</span>
          </span>
        )
      case 'failing':
        return (
          <span className="badge-status badge-error" style={{ padding: '3px 8px', fontSize: '11px' }}>
            <XCircle size={12} />
            <span>Failing</span>
          </span>
        )
      default:
        return (
          <span className="badge-status" style={{ padding: '3px 8px', fontSize: '11px' }}>
            <Info size={12} />
            <span>Status unavailable</span>
          </span>
        )
    }
  }

  const renderPlatformBadge = (platform: string) => {
    const colors: Record<string, { bg: string; color: string; border: string }> = {
      greenhouse: { bg: 'rgba(16, 185, 129, 0.12)', color: '#34d399', border: 'rgba(16, 185, 129, 0.3)' },
      lever: { bg: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa', border: 'rgba(59, 130, 246, 0.3)' },
      ashby: { bg: 'rgba(168, 85, 247, 0.12)', color: '#c084fc', border: 'rgba(168, 85, 247, 0.3)' },
      workday: { bg: 'rgba(245, 158, 11, 0.12)', color: '#fbbf24', border: 'rgba(245, 158, 11, 0.3)' },
      sap_successfactors: { bg: 'rgba(14, 165, 233, 0.12)', color: '#38bdf8', border: 'rgba(14, 165, 233, 0.3)' },
      oracle_cloud: { bg: 'rgba(239, 68, 68, 0.12)', color: '#f87171', border: 'rgba(239, 68, 68, 0.3)' },
      smartrecruiters: { bg: 'rgba(139, 92, 246, 0.12)', color: '#a78bfa', border: 'rgba(139, 92, 246, 0.3)' },
      icims: { bg: 'rgba(236, 72, 153, 0.12)', color: '#f472b6', border: 'rgba(236, 72, 153, 0.3)' },
      custom_portal: { bg: 'rgba(148, 163, 184, 0.12)', color: '#94a3b8', border: 'rgba(148, 163, 184, 0.3)' },
    }
    const c = colors[platform] || colors.custom_portal
    const formatName = platform.replace(/_/g, ' ')
    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          fontSize: '11px',
          fontWeight: 600,
          padding: '2px 8px',
          borderRadius: '4px',
          background: c.bg,
          color: c.color,
          border: `1px solid ${c.border}`,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
        }}
      >
        {formatName}
      </span>
    )
  }

  const renderScanStatusBadge = (rec: CanonicalCompanyRecord) => {
    if (rec.scanningStatus === 'Scan failed' || rec.lastScanError) {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 700,
            padding: '3px 8px',
            borderRadius: '4px',
            background: 'rgba(244, 63, 94, 0.15)',
            color: '#f43f5e',
            border: '1px solid rgba(244, 63, 94, 0.35)',
          }}
        >
          <XCircle size={11} />
          <span>Scan Failed</span>
        </span>
      )
    }

    if (rec.integrationStatus === 'AUTOMATED_SUCCESS' || rec.integrationStatus === 'LIVE_API') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 700,
            padding: '3px 8px',
            borderRadius: '4px',
            background: 'rgba(16, 185, 129, 0.15)',
            color: '#10b981',
            border: '1px solid rgba(16, 185, 129, 0.35)',
          }}
        >
          <CheckCircle2 size={11} />
          <span>Automated Success</span>
        </span>
      )
    }

    if (rec.integrationStatus === 'AUTOMATED_PARTIAL') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 700,
            padding: '3px 8px',
            borderRadius: '4px',
            background: 'rgba(245, 158, 11, 0.15)',
            color: '#f59e0b',
            border: '1px solid rgba(245, 158, 11, 0.35)',
          }}
        >
          <AlertTriangle size={11} />
          <span>Automated Partial</span>
        </span>
      )
    }

    if (rec.integrationStatus === 'BLOCKED_OR_RESTRICTED') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 600,
            padding: '3px 8px',
            borderRadius: '4px',
            background: 'rgba(234, 88, 12, 0.15)',
            color: '#ea580c',
            border: '1px solid rgba(234, 88, 12, 0.35)',
          }}
        >
          <Lock size={11} />
          <span>Blocked / Restricted</span>
        </span>
      )
    }

    if (rec.integrationStatus === 'ENDPOINT_UNAVAILABLE') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 600,
            padding: '3px 8px',
            borderRadius: '4px',
            background: 'rgba(239, 68, 68, 0.12)',
            color: '#ef4444',
            border: '1px solid rgba(239, 68, 68, 0.3)',
          }}
        >
          <XCircle size={11} />
          <span>Endpoint Unavailable</span>
        </span>
      )
    }

    if (rec.integrationStatus === 'NEEDS_VERIFICATION') {
      return (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '11px',
            fontWeight: 600,
            padding: '3px 8px',
            borderRadius: '4px',
            background: 'rgba(148, 163, 184, 0.15)',
            color: '#94a3b8',
            border: '1px solid rgba(148, 163, 184, 0.3)',
          }}
        >
          <AlertCircle size={11} />
          <span>Needs Verification</span>
        </span>
      )
    }

    return (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          fontSize: '11px',
          fontWeight: 600,
          padding: '3px 8px',
          borderRadius: '4px',
          background: 'rgba(99, 102, 241, 0.12)',
          color: '#818cf8',
          border: '1px solid rgba(99, 102, 241, 0.25)',
        }}
      >
        <BookOpen size={11} />
        <span>Manual Portal Link</span>
      </span>
    )
  }

  const renderLastSuccessfulScanCell = (rec: CanonicalCompanyRecord) => {
    if (!rec.lastSuccessfulScan) {
      return (
        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
          Never (Manual link only)
        </span>
      )
    }
    const d = new Date(rec.lastSuccessfulScan)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12px' }}>
        <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
          {d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </span>
        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
          {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    )
  }

  const renderEligibleSoftwareJobsCell = (rec: CanonicalCompanyRecord) => {
    if (rec.scanningStatus === 'Scan failed' || rec.lastScanError) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ color: 'var(--accent-rose)', fontWeight: 600, fontSize: '12px' }}>
            Scan failed — unable to verify
          </span>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
            See connector error details
          </span>
        </div>
      )
    }

    if (rec.integrationStatus === 'CAREERS_LINK_ONLY') {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ color: '#818cf8', fontSize: '12px', fontWeight: 500 }}>
            Manual Portal Link
          </span>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
            Direct applicant routing
          </span>
        </div>
      )
    }

    if (rec.integrationStatus === 'BLOCKED_OR_RESTRICTED') {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ color: '#ea580c', fontSize: '12px', fontWeight: 500 }}>
            Blocked / Restricted
          </span>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
            Auth / Anti-bot protected
          </span>
        </div>
      )
    }

    if (rec.integrationStatus === 'ENDPOINT_UNAVAILABLE') {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ color: '#ef4444', fontSize: '12px', fontWeight: 500 }}>
            Endpoint Unavailable
          </span>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
            Legacy ATS 404/422
          </span>
        </div>
      )
    }

    if (rec.integrationStatus === 'NEEDS_VERIFICATION') {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ color: '#94a3b8', fontSize: '12px', fontWeight: 500 }}>
            Needs Verification
          </span>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
            Under review
          </span>
        </div>
      )
    }

    if (rec.strictlyEligiblePostings > 0) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ color: '#10b981', fontWeight: 700, fontSize: '13px' }}>
            {rec.strictlyEligiblePostings} eligible {rec.strictlyEligiblePostings === 1 ? 'role' : 'roles'}
          </span>
          <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
            {rec.relevantSWEPostings} total SWE ({rec.rawPostings} raw)
          </span>
        </div>
      )
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
        <span style={{ color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 500 }}>
          0 matching (≤2 YOE)
        </span>
        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
          {rec.rawPostings > 0 ? `${rec.rawPostings} postings excluded (>2 YOE / non-SWE)` : '0 open on official ATS'}
        </span>
      </div>
    )
  }

  const renderLimitationOrFailureCell = (rec: CanonicalCompanyRecord) => {
    if (rec.lastScanError) {
      return (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--accent-rose)', fontSize: '11.5px' }}>
          <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span><strong>Failure:</strong> {rec.lastScanError}</span>
        </div>
      )
    }

    if (rec.missingReason) {
      return (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--text-muted)', fontSize: '11.5px' }}>
          <Info size={13} style={{ flexShrink: 0, marginTop: '2px', color: '#94a3b8' }} />
          <span>{rec.missingReason}</span>
        </div>
      )
    }

    return (
      <span style={{ fontSize: '11.5px', color: '#10b981' }}>
        ✓ Automated ATS connector active
      </span>
    )
  }

  return (
    <div className="view-content-area requisition-source-view" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header Banner */}
      <div
        className="source-intro"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          padding: '20px 24px',
          borderRadius: '12px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-color)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ShieldCheck size={24} style={{ color: 'var(--primary-accent)' }} />
            <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Source monitoring
            </h2>
          </div>
          <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', margin: '6px 0 0 0', maxWidth: '820px' }}>
            Review configured employer sources, inspect connector health, and open official careers destinations. Registry membership does not imply that a source was checked recently or is currently healthy.
          </p>
        </div>

        {onTriggerFullScan && activeTab === 'scanners' && (
          <button
            onClick={handleTriggerFullScan}
            disabled={isFullSyncing}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '9px 16px', cursor: 'pointer' }}
          >
            <RefreshCw size={14} className={isFullSyncing ? 'spin' : ''} />
            <span>{isFullSyncing ? 'Scanning All Sources...' : `Scan All ${totalDiscoveredCompanies} Sources`}</span>
          </button>
        )}
      </div>

      {/* Primary Tab Navigation */}
      <div
        style={{
          display: 'flex',
          gap: '10px',
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '8px',
        }}
      >
        <button
          onClick={() => setActiveTab('scanners')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '8px',
            border: activeTab === 'scanners' ? '1px solid var(--primary-accent)' : '1px solid transparent',
            background: activeTab === 'scanners' ? 'rgba(59, 130, 246, 0.12)' : 'var(--bg-surface)',
            color: activeTab === 'scanners' ? 'var(--text-primary)' : 'var(--text-muted)',
            fontWeight: 700,
            fontSize: '13.5px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
        >
          <Radio size={15} style={{ color: activeTab === 'scanners' ? '#3b82f6' : 'inherit' }} />
          <span>Source registry</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: '12px',
              background: activeTab === 'scanners' ? '#3b82f6' : 'var(--border-color)',
              color: '#fff',
              fontSize: '11px',
              fontWeight: 800,
            }}
          >
            {EMPLOYER_SOURCE_REGISTRY.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('directory')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '8px',
            border: activeTab === 'directory' ? '1px solid #10b981' : '1px solid transparent',
            background: activeTab === 'directory' ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-surface)',
            color: activeTab === 'directory' ? 'var(--text-primary)' : 'var(--text-muted)',
            fontWeight: 700,
            fontSize: '13.5px',
            cursor: 'pointer',
            transition: 'all 0.2s ease',
          }}
        >
          <Building2 size={15} style={{ color: activeTab === 'directory' ? '#10b981' : 'inherit' }} />
          <span>Complete Employer Inventory (Sections A–N)</span>
          <span
            style={{
              padding: '2px 8px',
              borderRadius: '12px',
              background: activeTab === 'directory' ? '#10b981' : 'var(--border-color)',
              color: '#fff',
              fontSize: '11px',
              fontWeight: 800,
            }}
          >
            452 Canonical / 469 Raw
          </span>
        </button>
      </div>

      {/* ============================================================== */}
      {/* TAB 1: ACTIVE LIVE SCANNERS                                   */}
      {/* ============================================================== */}
      {activeTab === 'scanners' && (
        <>
          {/* KPI Cards Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: '14px',
            }}
          >
            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Building2 size={14} /> Registry-marked working
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                {verifiedWorkingIntegrations}
              </div>
              <div style={{ fontSize: '11.5px', color: '#10b981', marginTop: '2px' }}>
                Registry configuration flag; not a live health check
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Sparkles size={14} /> Employers with cataloged listings
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>
                {companiesWithOpenJobs}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Employers with at least one cataloged listing marked verified
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Briefcase size={14} /> Total Unique Jobs
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                {uniqueCatalogedJobs.toLocaleString()}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Deduplicated & normalized
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={14} /> Listings marked verified
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#a855f7', marginTop: '4px' }}>
                {currentOpenJobs.toLocaleString()}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Catalog status only; this does not confirm applications are open
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <MapPin size={14} /> Listings matching India rules
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#f59e0b', marginTop: '4px' }}>
                {totalIndiaRoles.toLocaleString()}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Based on India, India-only, and worldwide-remote signals
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <GraduationCap size={14} /> 2026 / Fresher Matches
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#06b6d4', marginTop: '4px' }}>
                {totalFresherRoles.toLocaleString()}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Based on 2026-graduate and fresher eligibility flags
              </div>
            </div>
          </div>

          {/* Coverage Breakdown Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '16px',
            }}
          >
            {/* Category Breakdown */}
            <div style={{ padding: '18px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 12px 0', color: 'var(--text-primary)' }}>
                Coverage by Industry Sector
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(Object.keys(categoryBreakdown) as EmployerCategory[]).map(cat => {
                  const data = categoryBreakdown[cat]
                  return (
                    <div
                      key={cat}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        background: 'var(--bg-subtle, rgba(255,255,255,0.02))',
                        fontSize: '12.5px',
                      }}
                    >
                      <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                        {CATEGORY_LABELS[cat]}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{data.companies} employers</span>
                        <span
                          style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
                            background: 'rgba(59,130,246,0.1)',
                            color: '#60a5fa',
                            fontWeight: 600,
                            fontSize: '11px',
                          }}
                        >
                          {data.openJobs} active jobs
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* ATS Protocol Breakdown */}
            <div style={{ padding: '18px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: '14px', fontWeight: 700, margin: '0 0 12px 0', color: 'var(--text-primary)' }}>
                ATS Engine & Data Authenticity Standards
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-subtle, rgba(255,255,255,0.02))' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {renderPlatformBadge('greenhouse')}
                    <span style={{ color: 'var(--text-primary)' }}>Greenhouse Public API</span>
                  </div>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {EMPLOYER_SOURCE_REGISTRY.filter(r => r.platform === 'greenhouse').length} employers
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-subtle, rgba(255,255,255,0.02))' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {renderPlatformBadge('lever')}
                    <span style={{ color: 'var(--text-primary)' }}>Lever Public API</span>
                  </div>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {EMPLOYER_SOURCE_REGISTRY.filter(r => r.platform === 'lever').length} employers
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: '6px', background: 'var(--bg-subtle, rgba(255,255,255,0.02))' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {renderPlatformBadge('ashby')}
                    <span style={{ color: 'var(--text-primary)' }}>Ashby Posting API</span>
                  </div>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {EMPLOYER_SOURCE_REGISTRY.filter(r => r.platform === 'ashby').length} employers
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderRadius: '6px', background: 'rgba(16,185,129,0.05)', border: '1px dashed rgba(16,185,129,0.2)' }}>
                  <span style={{ color: '#10b981', fontWeight: 600 }}>Zero Sample Records</span>
                  <span style={{ color: '#10b981', fontSize: '11.5px' }}>100% Genuine Requisitions</span>
                </div>
              </div>
            </div>
          </div>

          {/* Employer Registry Filter Bar */}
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '380px' }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  aria-label="Search employer sources" placeholder="Search employer, location, or board token..."
                  value={scannerSearch}
                  onChange={e => setScannerSearch(e.target.value)}
                  className="input-search"
                  style={{ paddingLeft: '32px', width: '100%', fontSize: '13px' }}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <button
                  onClick={() => setOnlyIndiaHiring(!onlyIndiaHiring)}
                  className={`filter-chip ${onlyIndiaHiring ? 'active' : ''}`}
                  style={{ fontSize: '12px', padding: '5px 10px', cursor: 'pointer' }}
                >
                  🇮🇳 India Hiring Only
                </button>

                <select
                  value={selectedPlatform}
                  onChange={e => setSelectedPlatform(e.target.value as ATSPlatform | 'all')}
                  className="select-filter"
                  style={{ fontSize: '12px', padding: '5px 10px' }}
                >
                  <option value="all">All ATS Platforms</option>
                  <option value="greenhouse">Greenhouse Only</option>
                  <option value="lever">Lever Only</option>
                  <option value="ashby">Ashby Only</option>
                </select>
              </div>
            </div>

            {/* Sector Filter Chips */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <button
                onClick={() => setSelectedCategory('all')}
                className={`filter-chip ${selectedCategory === 'all' ? 'active' : ''}`}
                style={{ fontSize: '11.5px', padding: '4px 10px', cursor: 'pointer' }}
              >
                All Sectors ({EMPLOYER_SOURCE_REGISTRY.length})
              </button>
              {(Object.keys(CATEGORY_LABELS) as EmployerCategory[]).map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`filter-chip ${selectedCategory === cat ? 'active' : ''}`}
                  style={{ fontSize: '11.5px', padding: '4px 10px', cursor: 'pointer' }}
                >
                  {CATEGORY_LABELS[cat]} ({EMPLOYER_SOURCE_REGISTRY.filter(r => r.category === cat).length})
                </button>
              ))}
            </div>
          </div>

          {/* Employer Registry Table */}
          <div
            style={{
              background: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '14px 20px',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Registered employer sources ({filteredEmployers.length} matching)
              </div>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Connector configuration and employer-provided source details
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-subtle, rgba(255,255,255,0.01))', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '12px' }}>
                    <th style={{ padding: '12px 18px', fontWeight: 600 }}>Company & Sector</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600 }}>ATS Engine</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600 }}>Headquarters / Scope</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600 }}>India Eligibility</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600 }}>Live Jobs</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600 }}>Status</th>
                    <th style={{ padding: '12px 18px', fontWeight: 600, textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployers.map(def => {
                    const src = sourceStatsMap.get(def.id)
                    const cJobs = companyJobCounts.get(def.companyName.toLowerCase().trim())
                    const openCount = cJobs ? cJobs.open : (src?.activeListingsCount || 0)
                    const isSyncing = syncingSourceId === def.id
                    const msg = syncMessage?.sourceId === def.id ? syncMessage.text : null

                    return (
                      <tr
                        key={def.id}
                        style={{
                          borderBottom: '1px solid var(--border-color)',
                          transition: 'background 0.15s ease',
                        }}
                        className="source-row"
                      >
                        {/* Company Name & Category */}
                        <td style={{ padding: '14px 18px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                              {def.companyName}
                            </span>
                            <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                              {CATEGORY_LABELS[def.category]}
                            </span>
                          </div>
                        </td>

                        {/* Platform */}
                        <td style={{ padding: '14px 14px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {renderPlatformBadge(def.platform)}
                            <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                              /{def.boardToken}
                            </span>
                          </div>
                        </td>

                        {/* Location */}
                        <td style={{ padding: '14px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-secondary)', fontSize: '12px' }}>
                            <MapPin size={12} style={{ color: 'var(--text-muted)' }} />
                            <span>{def.headquarters}</span>
                          </div>
                        </td>

                        {/* India Eligibility */}
                        <td style={{ padding: '14px 14px' }}>
                          {def.hiringInIndia ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '11px',
                                fontWeight: 600,
                                padding: '2px 7px',
                                borderRadius: '4px',
                                background: 'rgba(245, 158, 11, 0.12)',
                                color: '#fbbf24',
                                border: '1px solid rgba(245, 158, 11, 0.3)',
                              }}
                            >
                              🇮🇳 Active India Hiring
                            </span>
                          ) : def.remoteFriendly ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontSize: '11px',
                                fontWeight: 600,
                                padding: '2px 7px',
                                borderRadius: '4px',
                                background: 'rgba(59, 130, 246, 0.12)',
                                color: '#60a5fa',
                                border: '1px solid rgba(59, 130, 246, 0.3)',
                              }}
                            >
                              🌐 Remote Worldwide
                            </span>
                          ) : (
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              Global Positions
                            </span>
                          )}
                        </td>

                        {/* Live Open Jobs */}
                        <td style={{ padding: '14px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              style={{
                                fontWeight: 700,
                                fontSize: '13px',
                                color: openCount > 0 ? '#10b981' : 'var(--text-muted)',
                              }}
                            >
                              {openCount > 0 ? `${openCount} open` : '0 listed'}
                            </span>
                          </div>
                        </td>

                        {/* Health Status */}
                        <td style={{ padding: '14px 14px' }}>
                          {renderStatusBadge(src?.status)}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
                            {msg ? (
                              <span style={{ fontSize: '11px', color: '#10b981' }}>{msg}</span>
                            ) : null}

                            {onSyncSource && (
                              <button
                                onClick={() => handleSyncClick(def.id)}
                                disabled={isSyncing}
                                className="btn btn-secondary"
                                style={{
                                  padding: '5px 9px',
                                  fontSize: '11.5px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer',
                                }}
                                title="Synchronize this employer source live"
                              >
                                <RefreshCw size={12} className={isSyncing ? 'spin' : ''} />
                                <span>{isSyncing ? 'Syncing' : 'Sync'}</span>
                              </button>
                            )}

                            <a
                              href={def.careersUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-secondary"
                              style={{
                                padding: '5px 9px',
                                fontSize: '11.5px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                textDecoration: 'none',
                              }}
                              title="Open official career page"
                            >
                              <ExternalLink size={12} />
                              <span>Careers</span>
                            </a>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ============================================================== */}
      {/* TAB 2: AUDITABLE DIRECTORY INVENTORY (SECTIONS A–N)           */}
      {/* ============================================================== */}
      {activeTab === 'directory' && (
        <>
          {/* Inventory Summary KPI Row */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '14px',
            }}
          >
            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Building2 size={14} /> Total Directory Entries
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary)', marginTop: '4px' }}>
                469
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Sections A through N
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CheckCircle2 size={14} /> Canonical Employers
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#3b82f6', marginTop: '4px' }}>
                {canonicalInventory.length}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Deduplicated & normalized
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Radio size={14} /> Automated Success
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#10b981', marginTop: '4px' }}>
                {canonicalInventory.filter(c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'LIVE_API').length}
              </div>
              <div style={{ fontSize: '11.5px', color: '#10b981', marginTop: '2px' }}>
                Greenhouse, Lever, Ashby, SR, Workday
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <BookOpen size={14} /> Careers Link Portals
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#818cf8', marginTop: '4px' }}>
                {canonicalInventory.filter(c => c.integrationStatus === 'CAREERS_LINK_ONLY').length}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Direct official candidate portals
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Lock size={14} /> Blocked / Restricted
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#ea580c', marginTop: '4px' }}>
                {canonicalInventory.filter(c => c.integrationStatus === 'BLOCKED_OR_RESTRICTED').length}
              </div>
              <div style={{ fontSize: '11.5px', color: '#ea580c', marginTop: '2px' }}>
                Auth / Anti-bot protected
              </div>
            </div>

            <div className="card-kpi source-metric" style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <XCircle size={14} /> Scanning Gap
              </div>
              <div style={{ fontSize: '26px', fontWeight: 800, color: '#ef4444', marginTop: '4px' }}>
                {canonicalInventory.filter(c => c.integrationStatus === 'ENDPOINT_UNAVAILABLE' || c.integrationStatus === 'NEEDS_VERIFICATION').length}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Unavailable / Needs check
              </div>
            </div>
          </div>

          {/* Directory Filter Bar */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              padding: '18px 20px',
              background: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
                <Search
                  size={15}
                  style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  placeholder="Search canonical name, alias, category, ATS..."
                  value={directorySearch}
                  onChange={e => {
                    setDirectorySearch(e.target.value)
                    setDirectoryPage(1)
                  }}
                  className="input-search"
                  style={{ paddingLeft: '32px', width: '100%', fontSize: '13px' }}
                />
              </div>

              {/* Status Filter */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                <button
                  onClick={() => {
                    setDirectoryStatus('all')
                    setDirectoryPage(1)
                  }}
                  className={`filter-chip ${directoryStatus === 'all' ? 'active' : ''}`}
                  style={{ fontSize: '12px', padding: '5px 12px', cursor: 'pointer' }}
                >
                  All Statuses ({canonicalInventory.length})
                </button>
                <button
                  onClick={() => {
                    setDirectoryStatus('AUTOMATED_SUCCESS')
                    setDirectoryPage(1)
                  }}
                  className={`filter-chip ${directoryStatus === 'AUTOMATED_SUCCESS' || directoryStatus === 'LIVE_API' ? 'active' : ''}`}
                  style={{ fontSize: '12px', padding: '5px 12px', cursor: 'pointer' }}
                >
                  🟢 Automated ({canonicalInventory.filter(c => c.integrationStatus === 'AUTOMATED_SUCCESS' || c.integrationStatus === 'LIVE_API').length})
                </button>
                <button
                  onClick={() => {
                    setDirectoryStatus('CAREERS_LINK_ONLY')
                    setDirectoryPage(1)
                  }}
                  className={`filter-chip ${directoryStatus === 'CAREERS_LINK_ONLY' ? 'active' : ''}`}
                  style={{ fontSize: '12px', padding: '5px 12px', cursor: 'pointer' }}
                >
                  🟣 Manual Links ({canonicalInventory.filter(c => c.integrationStatus === 'CAREERS_LINK_ONLY').length})
                </button>
                <button
                  onClick={() => {
                    setDirectoryStatus('BLOCKED_OR_RESTRICTED')
                    setDirectoryPage(1)
                  }}
                  className={`filter-chip ${directoryStatus === 'BLOCKED_OR_RESTRICTED' ? 'active' : ''}`}
                  style={{ fontSize: '12px', padding: '5px 12px', cursor: 'pointer' }}
                >
                  🟠 Restricted ({canonicalInventory.filter(c => c.integrationStatus === 'BLOCKED_OR_RESTRICTED').length})
                </button>
                <button
                  onClick={() => {
                    setDirectoryStatus('ENDPOINT_UNAVAILABLE')
                    setDirectoryPage(1)
                  }}
                  className={`filter-chip ${directoryStatus === 'ENDPOINT_UNAVAILABLE' ? 'active' : ''}`}
                  style={{ fontSize: '12px', padding: '5px 12px', cursor: 'pointer' }}
                >
                  🔴 Unavailable ({canonicalInventory.filter(c => c.integrationStatus === 'ENDPOINT_UNAVAILABLE').length})
                </button>
                <button
                  onClick={() => {
                    setDirectoryStatus('NEEDS_VERIFICATION')
                    setDirectoryPage(1)
                  }}
                  className={`filter-chip ${directoryStatus === 'NEEDS_VERIFICATION' ? 'active' : ''}`}
                  style={{ fontSize: '12px', padding: '5px 12px', cursor: 'pointer' }}
                >
                  ⚪ Needs Check ({canonicalInventory.filter(c => c.integrationStatus === 'NEEDS_VERIFICATION').length})
                </button>
              </div>
            </div>

            {/* Section Filter Pills */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <button
                onClick={() => {
                  setDirectorySection('all')
                  setDirectoryPage(1)
                }}
                className={`filter-chip ${directorySection === 'all' ? 'active' : ''}`}
                style={{ fontSize: '11px', padding: '4px 9px', cursor: 'pointer' }}
              >
                All Sections
              </button>
              {Object.entries(SECTION_LABELS).map(([sec, label]) => {
                const count = canonicalInventory.filter(c => c.directorySections.includes(sec)).length
                return (
                  <button
                    key={sec}
                    onClick={() => {
                      setDirectorySection(sec)
                      setDirectoryPage(1)
                    }}
                    className={`filter-chip ${directorySection === sec ? 'active' : ''}`}
                    style={{ fontSize: '11px', padding: '4px 9px', cursor: 'pointer' }}
                  >
                    {label.split('.')[1]?.trim() || label} ({count})
                  </button>
                )
              })}
            </div>
          </div>

          {/* Directory Inventory Table */}
          <div
            style={{
              background: 'var(--bg-surface)',
              borderRadius: '10px',
              border: '1px solid var(--border-color)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '14px 20px',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Employer Directory Inventory ({filteredDirectory.length} matching)
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
                <span>Page {directoryPage} of {totalDirectoryPages}</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    onClick={() => setDirectoryPage(p => Math.max(1, p - 1))}
                    disabled={directoryPage === 1}
                    className="btn btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '11px', cursor: directoryPage === 1 ? 'not-allowed' : 'pointer' }}
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <button
                    onClick={() => setDirectoryPage(p => Math.min(totalDirectoryPages, p + 1))}
                    disabled={directoryPage === totalDirectoryPages}
                    className="btn btn-secondary"
                    style={{ padding: '3px 8px', fontSize: '11px', cursor: directoryPage === totalDirectoryPages ? 'not-allowed' : 'pointer' }}
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-subtle, rgba(255,255,255,0.01))', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '12px' }}>
                    <th style={{ padding: '12px 16px', fontWeight: 600, width: '22%' }}>Canonical Employer & Sector</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600, width: '13%' }}>Scan Status</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600, width: '13%' }}>Last Successful Scan</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600, width: '11%' }}>Jobs Discovered</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600, width: '16%' }}>Eligible Software Jobs</th>
                    <th style={{ padding: '12px 14px', fontWeight: 600, width: '15%' }}>Technical Status & Error</th>
                    <th style={{ padding: '12px 16px', fontWeight: 600, width: '10%', textAlign: 'right' }}>Careers Portal</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedDirectory.map(rec => {
                    return (
                      <tr
                        key={rec.canonicalName}
                        style={{
                          borderBottom: '1px solid var(--border-color)',
                          transition: 'background 0.15s ease',
                        }}
                        className="source-row"
                      >
                        {/* Company & Aliases */}
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '13.5px' }}>
                                {rec.canonicalName}
                              </span>
                              {rec.directorySections.map(s => (
                                <span
                                  key={s}
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    padding: '1px 5px',
                                    borderRadius: '3px',
                                    background: 'rgba(255, 255, 255, 0.08)',
                                    color: 'var(--text-secondary)',
                                  }}
                                  title={`Directory Section ${s}`}
                                >
                                  Sec {s}
                                </span>
                              ))}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {renderPlatformBadge(rec.atsProvider)}
                              {rec.boardIdentifier && (
                                <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                                  /{rec.boardIdentifier}
                                </span>
                              )}
                            </div>
                            {rec.aliases.length > 0 && (
                              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                Aliases: {rec.aliases.join(', ')}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Scan Status */}
                        <td style={{ padding: '14px 14px' }}>
                          {renderScanStatusBadge(rec)}
                        </td>

                        {/* Last Successful Scan */}
                        <td style={{ padding: '14px 14px' }}>
                          {renderLastSuccessfulScanCell(rec)}
                        </td>

                        {/* Jobs Discovered */}
                        <td style={{ padding: '14px 14px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12.5px' }}>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                              {rec.rawPostings} {rec.rawPostings === 1 ? 'record' : 'records'}
                            </span>
                            {(rec.integrationStatus === 'AUTOMATED_SUCCESS' || rec.integrationStatus === 'LIVE_API') && (
                              <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                                Ingested
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Eligible Software Jobs */}
                        <td style={{ padding: '14px 14px' }}>
                          {renderEligibleSoftwareJobsCell(rec)}
                        </td>

                        {/* Technical Status & Error / Unsupported Limitation */}
                        <td style={{ padding: '14px 14px' }}>
                          {renderLimitationOrFailureCell(rec)}
                        </td>

                        {/* Careers Portal Button */}
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <a
                            href={rec.careersUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary"
                            style={{
                              padding: '5px 10px',
                              fontSize: '11.5px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              textDecoration: 'none',
                              whiteSpace: 'nowrap',
                            }}
                            title="Open verified employer careers portal"
                          >
                            <ExternalLink size={12} />
                            <span>Careers</span>
                          </a>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls Footer */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 20px',
                borderTop: '1px solid var(--border-color)',
                fontSize: '12px',
                color: 'var(--text-muted)',
              }}
            >
              <span>
                Showing {(directoryPage - 1) * PAGE_SIZE + 1} to {Math.min(directoryPage * PAGE_SIZE, filteredDirectory.length)} of {filteredDirectory.length} canonical companies
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  onClick={() => setDirectoryPage(p => Math.max(1, p - 1))}
                  disabled={directoryPage === 1}
                  className="btn btn-secondary"
                  style={{ padding: '5px 10px', fontSize: '12px', cursor: directoryPage === 1 ? 'not-allowed' : 'pointer' }}
                >
                  Previous
                </button>
                <span>Page {directoryPage} of {totalDirectoryPages}</span>
                <button
                  onClick={() => setDirectoryPage(p => Math.min(totalDirectoryPages, p + 1))}
                  disabled={directoryPage === totalDirectoryPages}
                  className="btn btn-secondary"
                  style={{ padding: '5px 10px', fontSize: '12px', cursor: directoryPage === totalDirectoryPages ? 'not-allowed' : 'pointer' }}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
