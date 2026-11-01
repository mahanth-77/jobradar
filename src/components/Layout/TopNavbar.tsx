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
  onTriggerManualScan,
}) => {
  const [isScanning, setIsScanning] = useState(false)
  const [scanMessage, setScanMessage] = useState<{ text: string; isError?: boolean } | null>(null)

  const handleManualScan = async () => {
    setIsScanning(true)
    setScanMessage({ text: 'Running local diagnostic scan...' })
    try {
      const res = await onTriggerManualScan()
      if (res.outcome === 'failed') {
        setScanMessage({ text: 'Local diagnostic scan failed', isError: true })
      } else if (res.newJobsAdded > 0) {
        setScanMessage({ text: `Local check found +${res.newJobsAdded} jobs` })
      } else {
        setScanMessage({ text: `Local check reviewed ${res.validJobsIngested} jobs` })
      }
      setTimeout(() => setScanMessage(null), 4000)
    } catch {
      setScanMessage({ text: 'Network sync error', isError: true })
      setTimeout(() => setScanMessage(null), 4000)
    } finally {
      setIsScanning(false)
    }
  }

  return (
    <header className="top-navbar">
      <div className="nav-page-title-group">
        <button
          className="btn-ghost"
          onClick={onOpenMobileSidebar}
          style={{ display: 'none' }}
          id="mobile-sidebar-toggle"
          aria-label="Toggle navigation"
        >
          <Menu size={18} />
        </button>
        <h1 className="page-title">{TAB_TITLES[activeTab]}</h1>
      </div>

      <div className="top-metrics-cluster">
        <div className="metric-pill" title="Target automated synchronization frequency">
          <Clock size={13} color="var(--accent-cyan)" />
          <span>Cadence: <strong>~12-24h</strong></span>
        </div>

        <div className="metric-pill" title="Local storage active for Milestone 1/2; PostgreSQL/Supabase planned for Milestone 3">
          <Database size={13} color="var(--accent-emerald)" />
          <span>Storage: <strong>Local Repository</strong></span>
        </div>

        <button
          className="btn-primary"
          onClick={handleManualScan}
          disabled={isScanning}
          id="trigger-scan-btn"
          title="Runs a local diagnostic only. The shared public feed is published by the daily GitHub Actions scan."
        >
          {isScanning ? (
            <>
              <RefreshCw size={14} className="spin-animation" />
              <span>Ingesting...</span>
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
              <span>Run Local Check</span>
            </>
          )}
        </button>
      </div>
    </header>
  )
}
