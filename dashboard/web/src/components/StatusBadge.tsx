import type { RunStatus, ScenarioResult } from '../types'

const LABELS: Record<string, string> = {
  running: 'Running',
  passed: 'Passed',
  failed: 'Failed',
  stopped: 'Stopped',
  errored: 'Error',
  skipped: 'Skipped',
  undefined: 'Undefined',
  unknown: 'Unknown',
}

export function StatusBadge({ status }: { status: RunStatus | ScenarioResult['status'] }) {
  return <span className={`badge badge-${status}`}>{LABELS[status] ?? status}</span>
}
