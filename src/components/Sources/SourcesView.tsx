import React from 'react'
import {
  Radio,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  Info,
} from 'lucide-react'
import type { JobSource, SourceHealthStatus } from '../../types/source'

interface SourcesViewProps {
  sources: JobSource[]
}

export const SourcesView: React.FC<SourcesViewProps> = ({ sources }) => {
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
            Configured Ingestion Sources ({sources.length})
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Official company career portals, documented APIs, and permitted feeds monitored by JobRadar's discovery engine.
          </p>
        </div>
      </div>

      <div className="demo-banner">
        <div className="demo-banner-left">
          <Info size={16} />
          <span>
            <strong>Engineering Rule:</strong> JobRadar prioritizes direct company career pages and documented official APIs. Third-party aggregators are only used when permitted and when original employer application links are verified.
          </span>
        </div>
      </div>

      <div className="data-table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Source Name</th>
              <th>Type</th>
              <th>Health Status</th>
              <th>Cadence</th>
              <th>Last Checked</th>
              <th>Active Roles</th>
              <th>Coverage Gaps & Notes</th>
              <th>Link</th>
            </tr>
          </thead>
          <tbody>
            {sources.map(source => (
              <tr key={source.id}>
                <td>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Radio size={14} color="var(--accent-cyan)" />
                      <span>{source.name}</span>
                    </div>
                    {source.documentationUrl && (
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        API Docs Available
                      </span>
                    )}
                  </div>
                </td>
                <td>
                  <span className="job-pill" style={{ fontSize: '11px' }}>
                    {formatSourceType(source.type)}
                  </span>
                </td>
                <td>{renderStatusBadge(source.status)}</td>
                <td>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
                    <Clock size={12} color="var(--text-muted)" />
                    <span>Every {source.syncCadenceHours}h</span>
                  </span>
                </td>
                <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {source.lastSyncAt ? new Date(source.lastSyncAt).toLocaleString() : 'Pending'}
                </td>
                <td>
                  <span className="font-mono" style={{ fontWeight: 600, color: 'var(--accent-cyan)' }}>
                    {source.activeListingsCount}
                  </span>
                </td>
                <td style={{ fontSize: '12px', maxWidth: '280px' }}>
                  {source.coverageGaps ? (
                    <span style={{ color: 'var(--accent-amber)' }}>{source.coverageGaps}</span>
                  ) : (
                    <span style={{ color: 'var(--text-secondary)' }}>{source.notes}</span>
                  )}
                </td>
                <td>
                  <a
                    href={source.baseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="provenance-link"
                    title="Open career portal in new tab"
                  >
                    <ExternalLink size={14} />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ padding: '16px', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <ShieldCheck size={20} color="var(--accent-emerald)" />
        <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
          <strong>Source Provenance Guarantee:</strong> Every ingested job records its original canonical source URL and direct application URL. No tracking wrappers or affiliate reroutes are ever injected.
        </div>
      </div>
    </div>
  )
}
