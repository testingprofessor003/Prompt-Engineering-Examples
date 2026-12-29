import { useState } from 'react'
import { describeOptions } from '../describeOptions'
import type { Catalog, RunMeta, RunSelectionItem, RunStatus } from '../types'
import { StatusBadge } from './StatusBadge'

interface HistoryPanelProps {
  /** null until the first successful load. */
  runs: RunMeta[] | null
  loadFailed: boolean
  onRetry: () => void
  selected: Set<string>
  catalog: Catalog | null
  viewingId: string | null
  onSelect: (id: string) => void
}

type Filter = 'all' | 'passed' | 'failed' | 'stopped' | 'running'

const FILTERS: { id: Filter; label: string; statuses?: RunStatus[] }[] = [
  { id: 'all', label: 'All' },
  { id: 'passed', label: 'Passed', statuses: ['passed'] },
  { id: 'failed', label: 'Failed', statuses: ['failed', 'errored'] },
  { id: 'stopped', label: 'Stopped', statuses: ['stopped'] },
  { id: 'running', label: 'Running', statuses: ['running'] },
]

const NAMES_SHOWN = 3

function matches(run: RunMeta, filter: Filter): boolean {
  const statuses = FILTERS.find((f) => f.id === filter)?.statuses
  return !statuses || statuses.includes(run.status)
}

const keyOf = (item: RunSelectionItem): string => `${item.uri}:${item.line}`

const fileLine = (item: RunSelectionItem): string => `${item.uri.split('/').pop()}:${item.line}`

/**
 * Names of the run's scenarios. Results are authoritative; the catalog is only trusted for a
 * running run, because feature files may have been edited since older runs and lines moved.
 */
function scenarioNames(run: RunMeta, catalogNames: Map<string, string>): string[] {
  const results = run.scenarioResults ?? []
  const reported = new Set(results.map(keyOf))
  const unreported = run.selection
    .filter((item) => !reported.has(keyOf(item)))
    .map((item) => (run.status === 'running' && catalogNames.get(keyOf(item))) || fileLine(item))
  return [...results.map((r) => r.name), ...unreported]
}

/** Outline examples share one name, so collapse repeats into "name ×3". */
function collapse(names: string[]): string[] {
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  return Array.from(counts, ([name, count]) => (count > 1 ? `${name} ×${count}` : name))
}

function dayLabel(date: Date): string {
  const today = new Date()
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

function duration(run: RunMeta): string | null {
  if (!run.finishedAt) return null
  const ms = Date.parse(run.finishedAt) - Date.parse(run.startedAt)
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

interface RunRowProps {
  run: RunMeta
  names: string[]
  active: boolean
  onSelect: (id: string) => void
}

function RunRow({ run, names, active, onSelect }: RunRowProps) {
  const { summary } = run
  const shown = collapse(names)
  const took = duration(run)
  const unfinished = run.status === 'running' || !summary ? 0 : run.selection.length - summary.total

  return (
    <li
      className={`history-run status-${run.status} ${active ? 'active' : ''} ${run.reportAvailable ? 'has-report' : ''}`}
    >
      <button type="button" className="history-item" aria-current={active || undefined} onClick={() => onSelect(run.id)}>
        <span className="history-line">
          <StatusBadge status={run.status} />
          <span title={new Date(run.startedAt).toLocaleString()}>
            {new Date(run.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {took && <span className="muted small">{took}</span>}
          <span className="history-result small">
            {summary && summary.total > 0
              ? `${summary.passed}/${summary.total} passed`
              : `${run.selection.length} selected`}
          </span>
        </span>

        <span className="history-names">
          {shown.slice(0, NAMES_SHOWN).map((name) => (
            <span key={name}>{name}</span>
          ))}
          {shown.length > NAMES_SHOWN && <span className="muted small">+{shown.length - NAMES_SHOWN} more</span>}
        </span>

        {summary && summary.total > 0 && (
          <span className="history-pass-bar" aria-hidden="true">
            <span
              className="history-pass-bar-fill"
              style={{ width: `${Math.round((summary.passed / Math.max(summary.total, run.selection.length)) * 100)}%` }}
            />
          </span>
        )}

        <span className="history-line history-config muted small">
          {describeOptions(run.options).join(' · ')}
          {unfinished > 0 && <span> · {unfinished} did not finish</span>}
        </span>
      </button>

      {run.reportAvailable && (
        <a className="history-report" href={`/runs/${run.id}/report/index.html`} target="_blank" rel="noreferrer">
          Open report ↗
        </a>
      )}
    </li>
  )
}

export function HistoryPanel({
  runs: loaded,
  loadFailed,
  onRetry,
  selected,
  catalog,
  viewingId,
  onSelect,
}: HistoryPanelProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [showAll, setShowAll] = useState(false)

  const runs = loaded ?? []
  const catalogNames = new Map(
    (catalog?.features ?? []).flatMap((f) => f.scenarios.map((s) => [keyOf(s), s.name] as const)),
  )

  // With scenarios selected in the catalog, history defaults to runs that included one of them.
  const scoped =
    selected.size === 0 || showAll ? runs : runs.filter((run) => run.selection.some((i) => selected.has(keyOf(i))))

  const term = search.trim().toLowerCase()
  const searched = scoped
    .map((run) => ({ run, names: scenarioNames(run, catalogNames) }))
    .filter(({ run, names }) =>
      [...names, ...run.selection.map(fileLine)].some((text) => text.toLowerCase().includes(term)),
    )
  const visible = searched
    .filter(({ run }) => matches(run, filter))
    .sort((a, b) => b.run.startedAt.localeCompare(a.run.startedAt))

  // Grouped by the reader's local date, not the UTC date in the timestamp.
  const days = new Map<string, typeof visible>()
  for (const entry of visible) {
    const label = dayLabel(new Date(entry.run.startedAt))
    days.set(label, [...(days.get(label) ?? []), entry])
  }

  const clearFilters = () => {
    setFilter('all')
    setSearch('')
  }

  return (
    <div className="panel history-panel">
      <div className="panel-header">
        <h2>Run history</h2>
        {loaded && (
          <span className="muted small">
            {visible.length === runs.length ? `${runs.length} runs` : `${visible.length} of ${runs.length} runs`}
          </span>
        )}
      </div>

      {selected.size > 0 && (
        <div className="history-scope">
          <span>
            {showAll
              ? 'Showing all runs.'
              : `Only runs that include your ${selected.size} selected scenario${selected.size === 1 ? '' : 's'}.`}
          </span>
          <button type="button" className="link-button" onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Filter to selection' : 'Show all runs'}
          </button>
        </div>
      )}

      {runs.length > 0 && (
        <div className="catalog-filters history-filters">
          <input
            type="search"
            placeholder="Search scenario or feature file…"
            aria-label="Search run history"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className="history-filter"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label} ({searched.filter(({ run }) => matches(run, id)).length})
            </button>
          ))}
        </div>
      )}

      <div className="history-scroll">
        {loadFailed && (
          <p className="error" role="alert">
            Could not load run history.{' '}
            <button type="button" className="link-button" onClick={onRetry}>
              Retry
            </button>
          </p>
        )}
        {!loaded && !loadFailed && (
          <p className="muted" role="status">
            Loading run history…
          </p>
        )}
        {loaded?.length === 0 && !loadFailed && <p className="muted">No runs yet.</p>}

        {runs.length > 0 && scoped.length === 0 && (
          <p className="muted">
            None of the {runs.length} runs include the selected scenarios.{' '}
            <button type="button" className="link-button" onClick={() => setShowAll(true)}>
              Show all runs
            </button>
          </p>
        )}

        {scoped.length > 0 && visible.length === 0 && (
          <p className="muted">
            No runs match this search and status.{' '}
            <button type="button" className="link-button" onClick={clearFilters}>
              Clear filters
            </button>
          </p>
        )}

        {Array.from(days, ([label, entries]) => (
          <section key={label}>
            <h3 className="history-day">{label}</h3>
            <ul className="history-list">
              {entries.map(({ run, names }) => (
                <RunRow key={run.id} run={run} names={names} active={viewingId === run.id} onSelect={onSelect} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
