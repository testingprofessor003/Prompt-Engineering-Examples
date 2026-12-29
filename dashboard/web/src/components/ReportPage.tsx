import { useEffect, useState } from 'react'
import { fetchReport, fetchRun } from '../api'
import { describeActivity } from '../describeActivity'
import { describeError } from '../describeError'
import type { RunMeta, ScenarioReport, StepReport, TestReport } from '../types'
import { Screenshot } from './Screenshot'
import { StatusBadge } from './StatusBadge'
import './report.css'

type Filter = 'all' | 'passed' | 'failed' | 'other'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'passed', label: 'Passed' },
  { id: 'failed', label: 'Failed' },
  { id: 'other', label: 'Not completed' },
]

function matches(scenario: ScenarioReport, filter: Filter): boolean {
  if (filter === 'all') return true
  if (filter === 'other') return scenario.status !== 'passed' && scenario.status !== 'failed'
  return scenario.status === filter
}

function duration(ms: number): string {
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} seconds`
  return `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} sec`
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/** Green only when the whole run passed: finished scenarios alone can hide the ones that never ran. */
function outcome(scenarios: ScenarioReport[], meta: RunMeta): { tone: 'good' | 'bad' | 'warn'; text: string } {
  const finished = scenarios.length
  const selected = Math.max(meta.selection.length, finished)
  const passed = scenarios.filter((s) => s.status === 'passed').length
  const failed = scenarios.filter((s) => s.status === 'failed').length
  const progress = `${finished} of ${plural(selected, 'scenario')} finished, ${passed} passed, ${failed} failed.`

  if (meta.status === 'running') return { tone: 'warn', text: `Run in progress: ${progress}` }
  if (meta.status === 'stopped') return { tone: failed > 0 ? 'bad' : 'warn', text: `Run stopped early: ${progress}` }
  if (failed > 0) return { tone: 'bad', text: `${failed} of ${plural(selected, 'test scenario')} failed.` }
  if (finished < selected) return { tone: 'bad', text: `Run incomplete: ${progress}` }
  if (passed < finished) {
    return { tone: 'warn', text: `${finished - passed} of ${plural(finished, 'test scenario')} did not complete.` }
  }
  if (meta.status !== 'passed') {
    return { tone: 'bad', text: 'The run reported a failure, although no scenario is marked as failed.' }
  }
  if (finished === 0) return { tone: 'warn', text: 'No test scenarios finished in this run.' }
  return { tone: 'good', text: finished === 1 ? 'The test scenario passed.' : `All ${finished} test scenarios passed.` }
}

function Step({ runId, step, number }: { runId: string; step: StepReport; number: number }) {
  return (
    <li className={`r-step r-step-${step.status}`}>
      <div className="r-step-head">
        <span className="r-number">{number}</span>
        <p>
          <b>{step.keyword}</b> {step.text}
        </p>
        <StatusBadge status={step.status} />
      </div>

      {step.status === 'failed' && step.error && (
        <p className="r-error-summary">What went wrong: {describeError(step.error)}</p>
      )}

      {(step.activities.length > 0 || step.screenshot || step.error) && (
        <details className="r-details" open={step.status === 'failed'}>
          <summary>What happened</summary>
          <ul>
            {step.activities.map((activity, i) => (
              <li key={i} className={activity.status === 'failed' ? 'r-bad' : undefined}>
                {describeActivity(activity)}
                {activity.status === 'failed' && ' — did not succeed'}
              </li>
            ))}
          </ul>
          {step.screenshot && (
            <Screenshot
              className="r-shot"
              src={`/runs/${runId}/artifacts/screenshots/${step.screenshot}`}
              alt={`Screen after step ${number}: ${step.text}`}
            />
          )}
          <details className="r-technical">
            <summary>Technical details</summary>
            <ul>
              {step.activities.map((activity, i) => (
                <li key={i}>
                  <code>{activity.title}</code> {activity.detail}
                  {activity.durationMs !== undefined && ` (${activity.durationMs} ms)`}
                  {activity.error && <span className="r-bad"> {activity.error}</span>}
                </li>
              ))}
            </ul>
            {step.url && <p>Page address: {step.url}</p>}
            {step.error && <pre>{step.error}</pre>}
          </details>
        </details>
      )}
    </li>
  )
}

function Scenario({ runId, scenario }: { runId: string; scenario: ScenarioReport }) {
  const passed = scenario.steps.filter((s) => s.status === 'passed').length
  return (
    <details className={`r-card r-card-${scenario.status}`} open={scenario.status === 'failed'}>
      <summary>
        <StatusBadge status={scenario.status} />
        <span className="r-title">{scenario.name}</span>
        <span className="r-meta">
          {passed} of {plural(scenario.steps.length, 'step')} passed · {duration(scenario.durationMs)}
        </span>
      </summary>
      {scenario.error && !scenario.steps.some((s) => s.error) && <pre className="r-bad">{scenario.error}</pre>}
      <ol className="r-steps">
        {scenario.steps.map((step, i) => (
          <Step key={step.id} runId={runId} step={step} number={i + 1} />
        ))}
      </ol>
      {(scenario.video || scenario.trace) && (
        <p className="r-meta">
          {scenario.video && <a href={`/runs/${runId}/artifacts/videos/${scenario.video}`}>Watch the recording</a>}{' '}
          {scenario.trace && <a href={`/runs/${runId}/artifacts/traces/${scenario.trace}`}>Download the trace</a>}
        </p>
      )}
    </details>
  )
}

/** A stand-alone, plain-language view of one run, meant for readers who do not write tests. */
export function ReportPage({ runId }: { runId: string }) {
  const [data, setData] = useState<{ report: TestReport; meta: RunMeta } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')

  useEffect(() => {
    document.title = 'Test report — Cricbuzz Live Scores'
    Promise.all([fetchReport(runId), fetchRun(runId)])
      .then(([report, { meta }]) => setData({ report, meta }))
      .catch(() => setError('This report is not available. The run may not exist, or no scenario has finished yet.'))
  }, [runId])

  if (error || !data) {
    return (
      <main className="report">
        <p role="status">{error ?? 'Loading report…'}</p>
        <a href="/">Back to the dashboard</a>
      </main>
    )
  }

  const { report, meta } = data
  const { scenarios } = report
  const verdict = outcome(scenarios, meta)
  const count = (id: Filter): number => scenarios.filter((s) => matches(s, id)).length
  const term = search.trim().toLowerCase()
  const visible = scenarios.filter((s) => matches(s, filter) && s.name.toLowerCase().includes(term))
  const features = [...new Set(visible.map((s) => s.feature))]
  const failures = scenarios.filter((s) => s.status === 'failed')
  const elapsed = meta.finishedAt ? Date.parse(meta.finishedAt) - Date.parse(meta.startedAt) : null
  const notRun = meta.selection.length - scenarios.length

  return (
    <main className="report">
      <a href="/">← Dashboard</a>
      <h1>Cricbuzz Live Scores — Test report</h1>

      <section className={`r-verdict r-${verdict.tone}`}>
        <p className="r-verdict-text">{verdict.text}</p>
        {meta.status === 'running' && <p>Refresh to see the latest results.</p>}
        {meta.status !== 'running' && notRun > 0 && <p>{plural(notRun, 'selected scenario')} produced no result.</p>}
      </section>

      <dl className="r-facts">
        <div>
          <dt>Run on</dt>
          <dd>{new Date(meta.startedAt).toLocaleString()}</dd>
        </div>
        {elapsed !== null && (
          <div>
            <dt>Took</dt>
            <dd>{duration(elapsed)}</dd>
          </div>
        )}
        <div>
          <dt>Browser</dt>
          <dd>{meta.options.browser ?? 'chromium'}</dd>
        </div>
        <div>
          <dt>Passed</dt>
          <dd>
            {count('passed')} of {Math.max(meta.selection.length, scenarios.length)}
          </dd>
        </div>
      </dl>

      {failures.length > 0 && (
        <section className="r-attention">
          <h2>Needs attention</h2>
          <ul>
            {failures.map((s) => {
              const step = s.steps.find((x) => x.status === 'failed')
              return (
                <li key={`${s.uri}:${s.line}`}>
                  <b>{s.name}</b>
                  {step && ` — failed at “${step.keyword} ${step.text}”`}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <div className="r-toolbar">
        {FILTERS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label} ({count(id)})
          </button>
        ))}
        <input
          type="search"
          placeholder="Search scenarios"
          aria-label="Search scenarios"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {visible.length === 0 && <p>No scenarios match.</p>}
      {features.map((feature) => (
        <section key={feature}>
          <h2>{feature}</h2>
          {visible
            .filter((s) => s.feature === feature)
            .map((s) => (
              <Scenario key={`${s.uri}:${s.line}`} runId={runId} scenario={s} />
            ))}
        </section>
      ))}
    </main>
  )
}
