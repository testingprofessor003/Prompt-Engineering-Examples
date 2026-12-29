import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { describeOptions } from '../describeOptions'
import type { RunMeta } from '../types'
import { Screenshot } from './Screenshot'
import { StatusBadge } from './StatusBadge'
import { StepReportView } from './StepReportView'

interface ConsolePanelProps {
  meta: RunMeta | null
  log: string[]
  isLive: boolean
  emptyMessage?: string
}

function formatElapsed(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`
}

function classifyLine(line: string): string {
  if (/^\s*at\s/.test(line)) return 'log-stack'
  if (/^\s*\d+\)\s/.test(line) || /^Failed scenarios:/.test(line)) return 'log-fail-header'
  if (/\bfailed\b/i.test(line)) return 'log-fail'
  if (/\bundefined\b|\bpending\b/i.test(line)) return 'log-undefined'
  if (/^\d+ (hooks?|scenarios?|steps?)/.test(line)) return 'log-summary'
  return ''
}

/** Turns an artifact filename ("click-the-teams-link-1a2b3c4d.webm") into a readable label. */
function prettifyArtifactName(baseName: string): string {
  const withoutHash = baseName.replace(/-[0-9a-f]{8}$/i, '')
  const words = withoutHash.replace(/-/g, ' ').trim()
  return words.length > 0 ? words.charAt(0).toUpperCase() + words.slice(1) : baseName
}

interface ArtifactGroup {
  baseName: string
  video?: string
  trace?: string
}

function groupArtifacts(meta: RunMeta): ArtifactGroup[] {
  const groups = new Map<string, ArtifactGroup>()
  for (const file of meta.artifacts?.videos ?? []) {
    const baseName = file.replace(/\.webm$/i, '')
    groups.set(baseName, { ...groups.get(baseName), baseName, video: file })
  }
  for (const file of meta.artifacts?.traces ?? []) {
    const baseName = file.replace(/\.zip$/i, '')
    groups.set(baseName, { ...groups.get(baseName), baseName, trace: file })
  }
  return Array.from(groups.values()).sort((a, b) => a.baseName.localeCompare(b.baseName))
}

/** Screenshot names end in their capture time ("<step>-<epoch ms>.png"). */
function inCaptureOrder(files: string[]): string[] {
  const takenAt = (file: string): number => Number(/-(\d+)\.png$/.exec(file)?.[1] ?? 0)
  return [...files].sort((a, b) => takenAt(a) - takenAt(b))
}

export function ConsolePanel({
  meta,
  log,
  isLive,
  emptyMessage = 'Select scenarios on the left and click "Run selected" to start.',
}: ConsolePanelProps) {
  const logRef = useRef<HTMLPreElement>(null)
  const [now, setNow] = useState(() => Date.now())
  const [logExpanded, setLogExpanded] = useState(true)

  useEffect(() => {
    if (isLive && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight
    }
  }, [log, isLive])

  useEffect(() => {
    if (!isLive) return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [isLive])

  // A finished run opens with the log tucked away (it's a report, not a terminal); a live run
  // always shows it so progress is visible as it streams in.
  useEffect(() => {
    setLogExpanded(isLive)
  }, [isLive])

  const elapsedMs = meta
    ? (meta.finishedAt ? new Date(meta.finishedAt).getTime() : now) - new Date(meta.startedAt).getTime()
    : 0

  const copyLog = () => {
    void navigator.clipboard.writeText(log.join('\n'))
  }

  const summary = meta?.summary
  const passRate = summary && summary.total > 0 ? Math.round((summary.passed / summary.total) * 100) : null
  const artifactGroups = meta ? groupArtifacts(meta) : []

  return (
    <div className="panel console-panel">
      <div className="panel-header">
        <h2>Test Report</h2>
        {meta && <StatusBadge status={meta.status} />}
      </div>

      {!meta && <p className="muted">{emptyMessage}</p>}

      {meta && (
        <>
          <div className="report-hero">
            {passRate !== null && (
              <div
                className="pass-rate-ring"
                style={{ '--pct': `${passRate}%` } as CSSProperties}
                role="img"
                aria-label={`${passRate}% passed`}
              >
                <span className="pass-rate-value">{passRate}%</span>
              </div>
            )}

            <div className="report-hero-body">
              <div className="run-meta">
                <span className="muted small">Started {new Date(meta.startedAt).toLocaleTimeString()}</span>
                <span className="muted small">· {formatElapsed(elapsedMs)}</span>
                <div className="spacer" />
                {log.length > 0 && (
                  <button type="button" className="link-button" onClick={copyLog}>
                    Copy log
                  </button>
                )}
              </div>

              {summary && (
                <div className="stat-tiles">
                  <div className="stat-tile stat-total">
                    <span className="stat-value">{summary.total}</span>
                    <span className="stat-label">Total</span>
                  </div>
                  <div className="stat-tile stat-passed">
                    <span className="stat-value">{summary.passed}</span>
                    <span className="stat-label">Passed</span>
                  </div>
                  <div className="stat-tile stat-failed">
                    <span className="stat-value">{summary.failed}</span>
                    <span className="stat-label">Failed</span>
                  </div>
                  <div className="stat-tile stat-skipped">
                    <span className="stat-value">{summary.skipped}</span>
                    <span className="stat-label">Skipped</span>
                  </div>
                  <div className="stat-tile stat-undefined">
                    <span className="stat-value">{summary.undefined}</span>
                    <span className="stat-label">Undefined</span>
                  </div>
                </div>
              )}

              <div className="option-tags">
                {describeOptions(meta.options).map((tag) => (
                  <span key={tag} className="chip chip-outline">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {meta.finishedAt && meta.reportAvailable ? (
            <StepReportView key={meta.id} runId={meta.id} />
          ) : (
            meta.scenarioResults && (
              <ul className="scenario-results">
                {meta.scenarioResults.map((r) => (
                  <li key={`${r.uri}:${r.line}`} className={`scenario-results-row status-${r.status}`}>
                    <StatusBadge status={r.status} />
                    <span>{r.name}</span>
                  </li>
                ))}
              </ul>
            )
          )}

          {meta.finishedAt && meta.reportAvailable && (
            <a
              className="btn btn-report"
              href={`/runs/${meta.id}/report/index.html`}
              target="_blank"
              rel="noreferrer"
            >
              Open report ↗
            </a>
          )}

          {meta.finishedAt && artifactGroups.length > 0 && (
            <div className="artifact-grid">
              {artifactGroups.map((group) => (
                <div key={group.baseName} className="artifact-card">
                  <div className="artifact-card-title" title={group.baseName}>
                    {prettifyArtifactName(group.baseName)}
                  </div>
                  {group.video && (
                    <video
                      className="artifact-video"
                      controls
                      preload="metadata"
                      src={`/runs/${meta.id}/artifacts/videos/${group.video}`}
                    />
                  )}
                  {group.trace && (
                    <a
                      className="link-button artifact-trace-link"
                      href={`/runs/${meta.id}/artifacts/traces/${group.trace}`}
                      download
                      title="Open with: npx playwright show-trace <downloaded file>"
                    >
                      Download trace ↓
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {meta.finishedAt && (meta.artifacts?.screenshots?.length ?? 0) > 0 && (
            <div className="artifact-section">
              <h3>Screenshots ({meta.artifacts?.screenshots?.length})</h3>
              <div className="screenshot-grid">
                {inCaptureOrder(meta.artifacts?.screenshots ?? []).map((file) => (
                  <Screenshot key={file} src={`/runs/${meta.id}/artifacts/screenshots/${file}`} alt={file} />
                ))}
              </div>
            </div>
          )}

          <div className="log-accordion">
            <button type="button" className="log-toggle" onClick={() => setLogExpanded((v) => !v)}>
              <span className={`log-toggle-caret ${logExpanded ? 'open' : ''}`}>▸</span>
              Raw execution log
            </button>
            {logExpanded && (
              <pre className="console-log" ref={logRef}>
                {log.length > 0 ? (
                  log.map((line, i) => (
                    <div className={`log-line ${classifyLine(line)}`} key={i}>
                      {line.length > 0 ? line : '\u00A0'}
                    </div>
                  ))
                ) : (
                  <span className="muted">{isLive ? 'Waiting for output…' : 'No output captured.'}</span>
                )}
              </pre>
            )}
          </div>
        </>
      )}
    </div>
  )
}
