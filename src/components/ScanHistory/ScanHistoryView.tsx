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
          <h1>Scan history</h1>
          <p>Review the outcomes and listing changes recorded by past source scans.</p>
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
          <ol className="run-timeline" aria-label="Stored source scan history and listing-change counts">
            {filteredScans.map(scan => (
              <li key={scan.id}>
                <details>
                  <summary>
                    <time dateTime={scan.startedAt}>{formatTimestamp(scan.startedAt)}</time>
                    <strong>{scan.sourceName}</strong>
                    <OutcomeMark outcome={scan.outcome} />
                  </summary>
                  <dl className="run-evidence">
                    <div><dt>Source ID</dt><dd>{scan.sourceId}</dd></div>
                    <div><dt>Completed</dt><dd><time dateTime={scan.completedAt}>{formatTimestamp(scan.completedAt)}</time></dd></div>
                    <div><dt>Run type</dt><dd>{scan.isManualTrigger ? 'Manual run' : 'Scheduled run'}</dd></div>
                    <div><dt>Duration</dt><dd>{formatDuration(scan.durationMs)}</dd></div>
                    <div><dt>Fetched</dt><dd>{numberFormat.format(scan.totalFetched)}</dd></div>
                    <div><dt>New</dt><dd>{numberFormat.format(scan.newJobsDiscovered)}</dd></div>
                    <div><dt>Updated</dt><dd>{numberFormat.format(scan.existingJobsUpdated)}</dd></div>
                    <div><dt>Closed</dt><dd>{numberFormat.format(scan.jobsMarkedClosed)}</dd></div>
                    <div><dt>Unverified</dt><dd>{numberFormat.format(scan.unverifiedCount)}</dd></div>
                  </dl>
                  <p className="run-notes">{scan.errorDetails || 'No error details recorded'}</p>
                </details>
              </li>
            ))}
          </ol>
        )}
      </section>
      <p className="scan-history-footnote">
        Counts are shown as recorded by each source run. A zero or missing error note is not independent proof that an employer is currently hiring.
      </p>
    </div>
  )
}
