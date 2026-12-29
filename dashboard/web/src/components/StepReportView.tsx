import { useEffect, useState } from 'react'
import { fetchReport } from '../api'
import { describeActivity } from '../describeActivity'
import type { StepReport, TestReport } from '../types'
import { Screenshot } from './Screenshot'
import { StatusBadge } from './StatusBadge'

function StepRow({ runId, step }: { runId: string; step: StepReport }) {
  const shot = step.screenshot ? `/runs/${runId}/artifacts/screenshots/${step.screenshot}` : null
  return (
    <details className="step-row" open={step.status === 'failed'}>
      <summary>
        <StatusBadge status={step.status} />
        <span className="step-text">
          <b>{step.keyword}</b> {step.text}
        </span>
        <span className="muted small">
          {step.activities.length} activities · {(step.durationMs / 1000).toFixed(2)}s
        </span>
      </summary>

      <ul className="activity-list">
        {step.activities.map((activity, i) => (
          <li key={i} className={`activity activity-${activity.status}`}>
            <span className="activity-kind">{activity.kind}</span>
            <span>
              <b>{describeActivity(activity)}</b>{' '}
              <span className="muted">
                {activity.title} {activity.detail}
              </span>
              {activity.error && <span className="error activity-error">{activity.error}</span>}
            </span>
            <span className="muted small">
              {activity.durationMs === undefined ? '' : `${activity.durationMs} ms`}
            </span>
          </li>
        ))}
      </ul>
      {step.url && <p className="muted small step-url">Page: {step.url}</p>}
      {step.error && <pre className="step-error">{step.error}</pre>}
      {shot && (
        <Screenshot className="step-shot" src={shot} alt={`Screenshot after: ${step.text}`} />
      )}
    </details>
  )
}

/** Per-scenario steps and the browser activities behind each one. */
export function StepReportView({ runId }: { runId: string }) {
  const [report, setReport] = useState<TestReport | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchReport(runId)
      .then(setReport)
      .catch((err: Error) => setError(err.message))
  }, [runId])

  if (error) return <p className="error">Could not load the step report: {error}</p>
  if (!report) return <p className="muted">Loading step report…</p>

  return (
    <div className="step-report">
      {report.scenarios.map((scenario) => (
        <section key={`${scenario.uri}:${scenario.line}`} className="step-scenario">
          <h3>
            <StatusBadge status={scenario.status} />
            <span>{scenario.name}</span>
          </h3>
          {/* A failed step already shows its own error; this covers hook failures. */}
          {scenario.error && !scenario.steps.some((s) => s.error) && (
            <pre className="step-error">{scenario.error}</pre>
          )}
          {scenario.steps.map((step) => (
            <StepRow key={step.id} runId={runId} step={step} />
          ))}
        </section>
      ))}
    </div>
  )
}
