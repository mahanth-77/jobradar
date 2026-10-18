import React from 'react'
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Sparkles,
  RefreshCw,
  Archive,
  Info,
} from 'lucide-react'
import type { ScanHistoryEntry, ScanOutcome } from '../../types/scan'

interface ScanHistoryViewProps {
  scans: ScanHistoryEntry[]
}

export const ScanHistoryView: React.FC<ScanHistoryViewProps> = ({ scans }) => {
  const renderOutcomeBadge = (outcome: ScanOutcome) => {
    switch (outcome) {
      case 'success':
        return (
          <span className="badge-status badge-verified">
            <CheckCircle2 size={12} />
            <span>Success</span>
          </span>
        )
      case 'partial_failure':
        return (
          <span className="badge-status badge-recheck">
            <AlertTriangle size={12} />
            <span>Partial</span>
          </span>
        )
      case 'failed':
        return (
          <span className="badge-status badge-error">
            <XCircle size={12} />
            <span>Failed</span>
          </span>
        )
    }
  }

  return (
    <div className="view-content-area">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Discovery Engine Audit Log ({scans.length} Scans)
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Audit trail of scheduled daily discovery executions and manual synchronizations.
          </p>
        </div>
      </div>

      <div className="demo-banner">
        <div className="demo-banner-left">
          <Info size={16} />
          <span>
            <strong>Failure Isolation Principle:</strong> When a source encounters a network error or rate limit, JobRadar records the failure and schedules an isolated retry. Jobs are never erroneously marked as closed due to temporary source unavailability.
          </span>
        </div>
      </div>

      <div className="data-table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Timestamp & Type</th>
              <th>Source</th>
              <th>Outcome</th>
              <th>Duration</th>
              <th>Fetched</th>
              <th>New Roles</th>
              <th>Updated</th>
              <th>Closed</th>
              <th>Audit Notes / Errors</th>
            </tr>
          </thead>
          <tbody>
            {scans.map(scan => (
              <tr key={scan.id}>
                <td>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-primary)' }}>
                      {new Date(scan.startedAt).toLocaleString()}
                    </span>
                    <span style={{ fontSize: '11px', color: scan.isManualTrigger ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>
                      {scan.isManualTrigger ? 'Manual Run' : 'Scheduled 24h Sync'}
                    </span>
                  </div>
                </td>
                <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                  {scan.sourceName}
                </td>
                <td>{renderOutcomeBadge(scan.outcome)}</td>
                <td>
                  <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                    <Clock size={11} style={{ display: 'inline', marginRight: '4px' }} />
                    {(scan.durationMs / 1000).toFixed(1)}s
                  </span>
                </td>
                <td>
                  <span className="font-mono">{scan.totalFetched}</span>
                </td>
                <td>
                  <span
                    className="font-mono"
                    style={{
                      color: scan.newJobsDiscovered > 0 ? 'var(--accent-emerald)' : 'var(--text-muted)',
                      fontWeight: scan.newJobsDiscovered > 0 ? 600 : 400,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    {scan.newJobsDiscovered > 0 && <Sparkles size={11} />}
                    +{scan.newJobsDiscovered}
                  </span>
                </td>
                <td>
                  <span
                    className="font-mono"
                    style={{
                      color: scan.existingJobsUpdated > 0 ? 'var(--accent-cyan)' : 'var(--text-muted)',
                    }}
                  >
                    {scan.existingJobsUpdated > 0 ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <RefreshCw size={10} />
                        {scan.existingJobsUpdated}
                      </span>
                    ) : (
                      '0'
                    )}
                  </span>
                </td>
                <td>
                  <span
                    className="font-mono"
                    style={{
                      color: scan.jobsMarkedClosed > 0 ? 'var(--accent-rose)' : 'var(--text-muted)',
                    }}
                  >
                    {scan.jobsMarkedClosed > 0 ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <Archive size={10} />
                        {scan.jobsMarkedClosed}
                      </span>
                    ) : (
                      '0'
                    )}
                  </span>
                </td>
                <td style={{ fontSize: '12px', maxWidth: '300px' }}>
                  {scan.errorDetails ? (
                    <span style={{ color: scan.outcome === 'failed' ? 'var(--accent-rose)' : 'var(--accent-amber)' }}>
                      {scan.errorDetails}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>Synchronized cleanly</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
