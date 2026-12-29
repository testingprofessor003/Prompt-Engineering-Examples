import type { RunMeta } from '../types'
import { StatusBadge } from './StatusBadge'

interface HistoryPanelProps {
  runs: RunMeta[]
  viewingId: string | null
  onSelect: (id: string) => void
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const diffSec = Math.round(diffMs / 1000)
  if (diffSec < 60) return 'just now'
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHour = Math.round(diffMin / 60)
  if (diffHour < 24) return `${diffHour}h ago`
  return new Date(iso).toLocaleDateString()
}

function duration(run: RunMeta): string | null {
  if (!run.finishedAt) return null
  const ms = new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()
  return `${(ms / 1000).toFixed(1)}s`
}

export function HistoryPanel({ runs, viewingId, onSelect }: HistoryPanelProps) {
  return (
    <div className="panel history-panel">
      <div className="panel-header">
        <h2>Run history</h2>
        <span className="muted small">{runs.length}</span>
      </div>

      {runs.length === 0 && <p className="muted">No runs yet.</p>}

      <ul className="history-list">
        {runs.map((run) => (
          <li key={run.id}>
            <button
              type="button"
              className={`history-item ${viewingId === run.id ? 'active' : ''}`}
              onClick={() => onSelect(run.id)}
            >
              <StatusBadge status={run.status} />
              <span className="history-time" title={new Date(run.startedAt).toLocaleString()}>
                {relativeTime(run.startedAt)}
              </span>
              <span className="muted small">{run.selection.length} scenario(s)</span>
              {duration(run) && <span className="muted small">{duration(run)}</span>}
              {run.summary && run.summary.total > 0 && (
                <span className="history-pass-bar" title={`${run.summary.passed}/${run.summary.total} passed`}>
                  <span
                    className="history-pass-bar-fill"
                    style={{ width: `${Math.round((run.summary.passed / run.summary.total) * 100)}%` }}
                  />
                </span>
              )}
              {run.summary && (
                <span className="muted small history-summary">
                  {run.summary.passed}/{run.summary.total} passed
                </span>
              )}
              {run.reportAvailable && (
                <span className="history-artifact-dot" title="HTML report available">
                  📄
                </span>
              )}
              {run.artifacts?.videos.length ? (
                <span className="history-artifact-dot" title={`${run.artifacts.videos.length} video(s)`}>
                  🎥
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
