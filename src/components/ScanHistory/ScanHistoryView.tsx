import React, { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Clock3, Search, XCircle } from 'lucide-react'
import type { ScanHistoryEntry, ScanOutcome } from '../../types/scan'

interface ScanHistoryViewProps {
  scans: ScanHistoryEntry[]
}

const numberFormat = new Intl.NumberFormat()

const formatTimestamp = (value: string) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Timestamp unavailable'
    : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

const formatDuration = (durationMs: number) => {
  if (!Number.isFinite(durationMs) || durationMs < 0) return '—'
  if (durationMs < 1000) return `${Math.round(durationMs)} ms`
  return `${(durationMs / 1000).toFixed(1)} s`
}

const OutcomeMark: React.FC<{ outcome: ScanOutcome }> = ({ outcome }) => {
  if (outcome === 'success') {
    return <span className="scan-outcome scan-outcome-success"><CheckCircle2 size={14} /> Successful</span>
  }
  if (outcome === 'partial_failure') {
    return <span className="scan-outcome scan-outcome-partial"><AlertTriangle size={14} /> Partial failure</span>
  }
  return <span className="scan-outcome scan-outcome-failed"><XCircle size={14} /> Failed</span>
}

export const ScanHistoryView: React.FC<ScanHistoryViewProps> = ({ scans }) => {
  const [query, setQuery] = useState('')
  const [outcomeFilter, setOutcomeFilter] = useState('all')
  const [triggerFilter, setTriggerFilter] = useState('all')

  const summary = useMemo(() => ({
    successful: scans.filter(scan => scan.outcome === 'success').length,
    attention: scans.filter(scan => scan.outcome !== 'success').length,
    fetched: scans.reduce((total, scan) => total + (Number.isFinite(scan.totalFetched) ? scan.totalFetched : 0), 0),
  }), [scans])

  const filteredScans = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return scans.filter(scan => {
      const matchesOutcome = outcomeFilter === 'all' || scan.outcome === outcomeFilter
      const matchesTrigger = triggerFilter === 'all'
        || (triggerFilter === 'manual' ? scan.isManualTrigger : !scan.isManualTrigger)
      const searchable = [scan.sourceName, scan.sourceId, scan.errorDetails ?? '']
        .join(' ')
        .toLocaleLowerCase()
      return matchesOutcome && matchesTrigger && (!normalizedQuery || searchable.includes(normalizedQuery))
    })
  }, [scans, query, outcomeFilter, triggerFilter])

  const hasFilters = query.trim().length > 0 || outcomeFilter !== 'all' || triggerFilter !== 'all'

  const clearFilters = () => {
    setQuery('')
    setOutcomeFilter('all')
    setTriggerFilter('all')
  }

  return (
    <div className="view-content-area requisition-scan-view" aria-label="Scan history">
      <header className="scan-history-intro">
        <div>
          <p className="scan-history-kicker">OPERATIONS / RECORDS</p>
          <h2>Scan history</h2>
          <p>Recorded source runs, outcomes, and listing changes. Each row reflects a stored scan record—not a live health check.</p>
        </div>
        <div className="scan-history-total" aria-label={`${scans.length} recorded scan runs`}>
          <strong>{numberFormat.format(scans.length)}</strong>
          <span>Recorded runs</span>
        </div>
      </header>

      <section className="scan-history-summary" aria-label="Scan history summary">
        <div className="scan-summary-item">
          <span>Successful runs</span>
          <strong>{numberFormat.format(summary.successful)}</strong>
        </div>
        <div className="scan-summary-item">
          <span>Runs needing attention</span>
          <strong>{numberFormat.format(summary.attention)}</strong>
        </div>
        <div className="scan-summary-item">
          <span>Listings fetched</span>
          <strong>{numberFormat.format(summary.fetched)}</strong>
        </div>
      </section>

      <section className="scan-history-ledger" aria-label="Recorded source runs">
        <div className="scan-ledger-heading">
          <div>
            <h3>Run ledger</h3>
            <p>Stored source-run records and their reported outcomes.</p>
          </div>
          <span className="scan-result-count" aria-live="polite">
            {numberFormat.format(filteredScans.length)} of {numberFormat.format(scans.length)} records
          </span>
        </div>

        <div className="scan-history-filters">
          <label className="scan-search-field">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search scan records</span>
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Search source, ID, or error"
              aria-label="Search scan records"
            />
          </label>
          <label>
            <span className="sr-only">Filter by outcome</span>
            <select aria-label="Filter by outcome" value={outcomeFilter} onChange={event => setOutcomeFilter(event.target.value)}>
              <option value="all">All outcomes</option>
              <option value="success">Successful</option>
              <option value="partial_failure">Partial failure</option>
              <option value="failed">Failed</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by run type</span>
            <select aria-label="Filter by run type" value={triggerFilter} onChange={event => setTriggerFilter(event.target.value)}>
              <option value="all">All run types</option>
              <option value="scheduled">Scheduled</option>
              <option value="manual">Manual</option>
            </select>
          </label>
          {hasFilters && <button type="button" className="scan-clear-filters" onClick={clearFilters}>Clear filters</button>}
        </div>

        {scans.length === 0 ? (
          <div className="scan-history-empty">
            <Clock3 size={22} />
            <h3>No scan records yet</h3>
            <p>When a source run is recorded, its outcome and available listing counts will appear here.</p>
          </div>
        ) : filteredScans.length === 0 ? (
          <div className="scan-history-empty">
            <Search size={22} />
            <h3>No records match these filters</h3>
            <p>Try another source name, outcome, or run type.</p>
            <button type="button" className="scan-clear-filters" onClick={clearFilters}>Clear filters</button>
          </div>
        ) : (
          <div className="scan-ledger-scroll">
            <table className="scan-ledger-table">
              <caption className="sr-only">Stored source scan history and listing-change counts</caption>
              <thead>
                <tr>
                  <th scope="col">Run started</th>
                  <th scope="col">Source</th>
                  <th scope="col">Outcome</th>
                  <th scope="col">Duration</th>
                  <th scope="col">Fetched</th>
                  <th scope="col">New</th>
                  <th scope="col">Updated</th>
                  <th scope="col">Closed</th>
                  <th scope="col">Unverified</th>
                  <th scope="col">Record notes</th>
                </tr>
              </thead>
              <tbody>
                {filteredScans.map(scan => (
                  <tr key={scan.id}>
                    <td>
                      <span className="scan-time-label">Started</span>
                      <time dateTime={scan.startedAt}>{formatTimestamp(scan.startedAt)}</time>
                      <span className="scan-time-label scan-completed-label">Completed</span>
                      <time dateTime={scan.completedAt}>{formatTimestamp(scan.completedAt)}</time>
                      <span className="scan-run-type">{scan.isManualTrigger ? 'Manual run' : 'Scheduled run'}</span>
                    </td>
                    <td>
                      <strong className="scan-source-name">{scan.sourceName}</strong>
                      <span className="scan-source-id">{scan.sourceId}</span>
                    </td>
                    <td><OutcomeMark outcome={scan.outcome} /></td>
                    <td className="scan-mono">{formatDuration(scan.durationMs)}</td>
                    <td className="scan-mono">{numberFormat.format(scan.totalFetched)}</td>
                    <td className="scan-mono">{numberFormat.format(scan.newJobsDiscovered)}</td>
                    <td className="scan-mono">{numberFormat.format(scan.existingJobsUpdated)}</td>
                    <td className="scan-mono">{numberFormat.format(scan.jobsMarkedClosed)}</td>
                    <td className="scan-mono">{numberFormat.format(scan.unverifiedCount)}</td>
                    <td className="scan-notes-cell">
                      {scan.errorDetails ? (
                        <details>
                          <summary>{scan.outcome === 'failed' ? 'View failure details' : 'View run details'}</summary>
                          <p>{scan.errorDetails}</p>
                        </details>
                      ) : (
                        <span className="scan-no-error">No error details recorded</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="scan-history-footnote">
        Counts are shown as recorded by each source run. A zero or missing error note is not independent proof that an employer is currently hiring.
      </p>
    </div>
  )
}
