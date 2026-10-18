import React, { useState } from 'react'
import {
  Menu,
  Clock,
  RefreshCw,
  CheckCircle,
  Database,
} from 'lucide-react'
import type { ActiveTab } from './Sidebar'

interface TopNavbarProps {
  activeTab: ActiveTab
  onOpenMobileSidebar: () => void
  onTriggerManualScan: () => Promise<void>
}

const TAB_TITLES: Record<ActiveTab, string> = {
  discover: 'Discover Jobs',
  saved: 'Saved Opportunities',
  tracker: 'Application Tracker',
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
  const [scanMessage, setScanMessage] = useState<string | null>(null)

  const handleManualScan = async () => {
    setIsScanning(true)
    setScanMessage('Checking sources...')
    try {
      await onTriggerManualScan()
      setScanMessage('Sync complete')
      setTimeout(() => setScanMessage(null), 3000)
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
          <span>Cadence: <strong>~24h</strong></span>
        </div>

        <div className="metric-pill" title="Local storage active for Milestone 1; PostgreSQL/Supabase planned for Milestone 2">
          <Database size={13} color="var(--accent-emerald)" />
          <span>Storage: <strong>Local (M1)</strong></span>
        </div>

        <button
          className="btn-primary"
          onClick={handleManualScan}
          disabled={isScanning}
          id="trigger-scan-btn"
          title="Manually trigger an incremental source discovery check"
        >
          {isScanning ? (
            <>
              <RefreshCw size={14} className="spin-animation" />
              <span>Scanning...</span>
            </>
          ) : scanMessage ? (
            <>
              <CheckCircle size={14} color="white" />
              <span>{scanMessage}</span>
            </>
          ) : (
            <>
              <RefreshCw size={14} />
              <span>Run Discovery Check</span>
            </>
          )}
        </button>
      </div>
    </header>
  )
}
