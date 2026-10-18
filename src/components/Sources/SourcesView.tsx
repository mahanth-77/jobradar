import React, { useState } from 'react'
import {
  Radio,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  RefreshCw,
  AlertOctagon,
  ArrowDownCircle,
} from 'lucide-react'
import type { JobSource, SourceHealthStatus } from '../../types/source'

interface SourcesViewProps {
  sources: JobSource[]
  onSyncSource?: (sourceId: string) => Promise<void>
}

export const SourcesView: React.FC<SourcesViewProps> = ({ sources, onSyncSource }) => {
  const [syncingSourceId, setSyncingSourceId] = useState<string | null>(null)
  const [syncMessage, setSyncMessage] = useState<{ sourceId: string; text: string } | null>(null)

  const handleSyncClick = async (sourceId: string) => {
    if (!onSyncSource) return
    setSyncingSourceId(sourceId)
    setSyncMessage({ sourceId, text: 'Syncing...' })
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

  const renderStatusBadge = (status: SourceHealthStatus) => {
    switch (status) {
      case 'healthy':
        return (
          <span className="badge-status badge-verified">
            <CheckCircle2 size={12} />
            <span>Healthy</span>
          </span>
        )
      case 'degraded':
        return (
          <span className="badge-status badge-recheck">
            <AlertTriangle size={12} />
            <span>Degraded</span>
          </span>
        )
      case 'failing':
        return (
          <span className="badge-status badge-error">
            <XCircle size={12} />
            <span>Failing</span>
          </span>
        )
      case 'paused':
        return (
          <span className="badge-status" style={{ background: '#374151', color: '#9ca3af' }}>
            <span>Paused</span>
          </span>
        )
    }
  }

  const renderOutcomeBadge = (outcome?: string) => {
    switch (outcome) {
      case 'success':
        return (
          <span className="badge-status badge-verified" style={{ fontSize: '10.5px' }}>
            <span>Success</span>
          </span>
        )
      case 'partial_failure':
        return (
          <span className="badge-status badge-recheck" style={{ fontSize: '10.5px' }}>
            <span>Partial</span>
          </span>
        )
      case 'failed':
        return (
          <span className="badge-status badge-error" style={{ fontSize: '10.5px' }}>
            <span>Failed</span>
          </span>
        )
      default:
        return (
          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Pending
          </span>
        )
    }
  }

  const formatSourceType = (type: JobSource['type']) => {
    switch (type) {
      case 'company_career_page':
        return 'Career Portal'
      case 'official_api':
        return 'Official API'
      case 'permitted_feed':
        return 'Permitted Feed'
    }
  }

  return (
    <div className="view-content-area">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)' }}>
            Configured Ingestion Sources & Diagnostics ({sources.length})
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Official company career portals and documented public APIs monitored by JobRadar's discovery engine.
          </p>
        </div>
      </div>

      <div className="demo-banner">
        <div className="demo-banner-left">
          <Info size={16} />
          <span>
            <strong>Incremental Multi-Source Architecture:</strong> JobRadar synchronizes across documented Greenhouse and Lever public endpoints. Source failures are isolated; an upstream outage on one board will never block other employers from syncing.
          </span>
        </div>
      </div>

      <div className="data-table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Source & Endpoint</th>
              <th>Type</th>
              <th>Health</th>
              <th>Latest Sync</th>
              <th>Telemetry (Fetched / New / Closed)</th>
              <th>Diagnostics & Errors</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {sources.map(source => {
              const isSyncing = syncingSourceId === source.id
              const msg = syncMessage?.sourceId === source.id ? syncMessage.text : null

              return (
                <tr key={source.id}>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Radio size={14} color="var(--accent-cyan)" />
                        <span>{source.name}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <a
                          href={source.baseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono"
                          style={{ fontSize: '10.5px', color: 'var(--text-muted)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                          title="Open official endpoint URL"
                        >
                          <span>{source.baseUrl.replace(/^https?:\/\//, '')}</span>
                          <ExternalLink size={10} />
                        </a>
                        {source.documentationUrl && (
                          <a
                            href={source.documentationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ fontSize: '10.5px', color: 'var(--accent-cyan)', textDecoration: 'none' }}
                            title="View official API documentation"
                          >
                            [Docs]
                          </a>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="job-pill" style={{ fontSize: '11px' }}>
                      {formatSourceType(source.type)}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {renderStatusBadge(source.status)}
                      {source.failureCountConsecutive > 0 && (
                        <span style={{ fontSize: '10.5px', color: 'var(--accent-rose)' }}>
                          {source.failureCountConsecutive} consecutive fail{source.failureCountConsecutive > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '11.5px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Status:</span>
                        {renderOutcomeBadge(source.lastOutcome)}
                      </div>
                      <div style={{ color: 'var(--text-secondary)' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Success: </span>
                        {source.lastSyncAt ? new Date(source.lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never'}
                      </div>
                      {source.lastAttemptedAt && (
                        <div style={{ color: 'var(--text-muted)', fontSize: '10.5px' }}>
                          Attempted: {new Date(source.lastAttemptedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '11.5px' }}>
                      <div>
                        Active in catalog: <strong className="font-mono" style={{ color: 'var(--accent-cyan)' }}>{source.activeListingsCount}</strong>
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        Last sync: {source.lastJobsFetched ?? 0} fetched &bull; +{source.lastJobsAccepted ?? 0} new &bull; {source.lastJobsMarkedClosed ?? 0} closed
                      </div>
                    </div>
                  </td>
                  <td style={{ fontSize: '11.5px', maxWidth: '240px' }}>
                    {source.lastErrorDetails ? (
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '4px', color: 'var(--accent-rose)', fontSize: '11px', background: 'rgba(244, 63, 94, 0.1)', padding: '4px 6px', borderRadius: '4px' }} title={source.lastErrorDetails}>
                        <AlertOctagon size={12} style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{source.lastErrorDetails}</span>
                      </div>
                    ) : source.coverageGaps ? (
                      <span style={{ color: 'var(--accent-amber)', fontSize: '11px' }}>{source.coverageGaps}</span>
                    ) : (
                      <span style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>{source.notes}</span>
                    )}
                  </td>
                  <td>
                    {source.type === 'official_api' && onSyncSource ? (
                      <button
                        className="btn-ghost"
                        style={{ fontSize: '11px', padding: '4px 8px', borderColor: 'var(--border-subtle)', background: 'var(--bg-surface)' }}
                        onClick={() => handleSyncClick(source.id)}
                        disabled={isSyncing}
                        title={`Run immediate sync for ${source.name}`}
                      >
                        {isSyncing ? (
                          <>
                            <RefreshCw size={11} className="spin-animation" />
                            <span>Syncing...</span>
                          </>
                        ) : msg ? (
                          <span>{msg}</span>
                        ) : (
                          <>
                            <ArrowDownCircle size={11} color="var(--accent-cyan)" />
                            <span>Sync Source</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Scheduled
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <ShieldCheck size={20} color="var(--accent-emerald)" />
        <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
          <strong>Verified Endpoint Guarantee:</strong> JobRadar exclusively communicates with documented, publicly accessible corporate career endpoints. Responses are validated against strict JSON schemas with automatic error isolation.
        </div>
      </div>
    </div>
  )
}
