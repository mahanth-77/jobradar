import React, { useState } from 'react'
import {
  Menu,
  Clock,
  RefreshCw,
  CheckCircle,
  Database,
  AlertTriangle,
} from 'lucide-react'
import type { ActiveTab } from './Sidebar'

interface TopNavbarProps {
  activeTab: ActiveTab
  onOpenMobileSidebar: () => void
  isMobileSidebarOpen: boolean
  onTriggerManualScan: () => Promise<{
    newJobsAdded: number
    validJobsIngested: number
    outcome: string
    errors?: string[]
  }>
}

const TAB_TITLES: Record<ActiveTab, string> = {
  discover: 'Discover Jobs',
  digest: 'Daily Opportunity Digest',
  saved: 'Saved Opportunities',
  tracker: 'Application Tracker',
  companies: 'Company Directory (Sections A–N)',
  sources: 'Source Monitoring & Health',
  scans: 'Scan History & Ingestion Logs',
  settings: 'Preferences & Storage Settings',
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  activeTab,
  onOpenMobileSidebar,
  isMobileSidebarOpen,
  onTriggerManualScan,
}) => {
  const [isScanning, setIsScanning] = useState(false)
  const [scanMessage, setScanMessage] = useState<{ text: string; isError?: boolean } | null>(null)

  const handleManualScan = async () => {
    const confirmed = window.confirm(
      'JobRadar loads the published catalog automatically. This optional scan will contact every enabled public ATS source from your browser, with up to 10 sources syncing concurrently. Providers may rate-limit requests. Results update this browser only; they do not publish the shared JobRadar feed. Continue?'
    )
    if (!confirmed) return

    setIsScanning(true)
    setScanMessage({ text: 'Syncing enabled sources...' })
    try {
      const res = await onTriggerManualScan()
      if (res.outcome === 'failed') {
        setScanMessage({ text: 'Source sync failed', isError: true })
      } else if (res.newJobsAdded > 0) {
        setScanMessage({ text: `Source sync added +${res.newJobsAdded} jobs` })
      } else {
        setScanMessage({ text: `Source sync reviewed ${res.validJobsIngested} jobs` })
      }
      setTimeout(() => setScanMessage(null), 4000)
    } catch {
      setScanMessage({ text: 'Source sync failed', isError: true })
      setTimeout(() => setScanMessage(null), 4000)
    } finally {
      setIsScanning(false)
    }
  }

  return (
    <header className="top-navbar">
      <div className="nav-page-title-group">
        <button
          className="btn-ghost mobile-sidebar-toggle"
          onClick={onOpenMobileSidebar}
          id="mobile-sidebar-toggle"
          aria-label="Open navigation"
          aria-controls="primary-navigation"
          aria-expanded={isMobileSidebarOpen}
        >
          <Menu size={18} />
        </button>
        <span className="page-title">{TAB_TITLES[activeTab]}</span>
      </div>

      <div className="top-metrics-cluster">
        <div className="metric-pill" title="Target automated synchronization frequency">
          <Clock size={13} color="var(--accent-cyan)" />
          <span>Cadence: <strong>~12-24h</strong></span>
        </div>

        <div className="metric-pill" title="Personal job data is stored in this browser's local storage">
          <Database size={13} color="var(--accent-emerald)" />
          <span>Storage: <strong>Local Repository</strong></span>
        </div>

        <button
          className="btn-primary"
          onClick={handleManualScan}
          disabled={isScanning}
          id="trigger-scan-btn"
          title="Optional scan of enabled public ATS sources into this browser. Does not publish the shared feed."
        >
          {isScanning ? (
            <>
              <RefreshCw size={14} className="spin-animation" />
              <span>Syncing...</span>
            </>
          ) : scanMessage ? (
            <>
              {scanMessage.isError ? (
                <AlertTriangle size={14} color="var(--accent-rose)" />
              ) : (
                <CheckCircle size={14} color="white" />
              )}
              <span>{scanMessage.text}</span>
            </>
          ) : (
            <>
              <RefreshCw size={14} />
              <span>Sync All Sources</span>
            </>
          )}
        </button>
      </div>
    </header>
  )
}
