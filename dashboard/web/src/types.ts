export interface ScenarioEntry {
  id: string
  uri: string
  line: number
  name: string
  type: 'Scenario' | 'Scenario Outline'
  tags: string[]
  automated: boolean
}

export interface FeatureEntry {
  uri: string
  name: string
  tags: string[]
  scenarios: ScenarioEntry[]
  parseError?: string
}

export interface Catalog {
  generatedAt: string
  features: FeatureEntry[]
}

export interface RunOptions {
  browser?: 'chromium' | 'firefox' | 'webkit'
  headless?: boolean
  /** Seconds to keep each scenario's browser context open after it finishes, before closing it. */
  postRunWaitSeconds?: number
  /** Launch maximized (Chromium only) and let pages use the full window size instead of a fixed viewport. */
  maximized?: boolean
  /** Auto-open DevTools for each page (Chromium only; meaningless headless). */
  devtools?: boolean
  /** Delay, in ms, Playwright inserts between actions (e.g. clicks, fills) for easier viewing. */
  slowMoMs?: number
  /** Ignored when maximized is set. */
  viewportWidth?: number
  /** Ignored when maximized is set. */
  viewportHeight?: number
  /** Record a video per scenario. */
  recordVideo?: boolean
  /** Record a Playwright trace per scenario. */
  recordTrace?: boolean
  /** Screenshot after every step. Failed steps are captured regardless. */
  captureScreenshots?: boolean
}

export interface RunSelectionItem {
  uri: string
  line: number
}

export type RunStatus = 'running' | 'passed' | 'failed' | 'stopped' | 'errored'

export interface ScenarioResult {
  uri: string
  line: number
  name: string
  status: 'passed' | 'failed' | 'skipped' | 'undefined' | 'unknown'
}

export interface RunSummary {
  total: number
  passed: number
  failed: number
  skipped: number
  undefined: number
}

export type ScheduleFrequency = 'once' | 'daily' | 'weekly' | 'interval'

export interface ScheduleRecurrence {
  frequency: ScheduleFrequency
  /** ISO datetime. Required, and must be in the future, when frequency is 'once'. */
  runAt?: string
  /** "HH:mm" 24h, server-local time. Required for 'daily' and 'weekly'. */
  time?: string
  /** 0 (Sun) .. 6 (Sat). Required, non-empty, for 'weekly'. */
  daysOfWeek?: number[]
  /** Required, >= 1, for 'interval'. */
  intervalMinutes?: number
}

export interface Schedule {
  id: string
  name: string
  selection: RunSelectionItem[]
  options: RunOptions
  recurrence: ScheduleRecurrence
  enabled: boolean
  createdAt: string
  updatedAt: string
  nextRunAt: string | null
  lastRunAt?: string
  lastRunId?: string
  lastRunStatus?: RunStatus
}

/** Artifact filenames, relative to this run's directory (served under /runs/:id/...). */
export interface RunArtifacts {
  videos: string[]
  traces: string[]
  screenshots?: string[]
}

export interface RunMeta {
  id: string
  status: RunStatus
  startedAt: string
  finishedAt?: string
  selection: RunSelectionItem[]
  options: RunOptions
  exitCode?: number | null
  summary?: RunSummary
  scenarioResults?: ScenarioResult[]
  /** True once this run's own HTML report (reports/runs/:id/report/index.html) has been generated. */
  reportAvailable?: boolean
  artifacts?: RunArtifacts
}

export interface Activity {
  atMs: number
  kind: 'navigate' | 'action' | 'assert' | 'wait' | 'read' | 'event'
  title: string
  detail?: string
  durationMs?: number
  status: 'ok' | 'failed' | 'unfinished'
  error?: string
}

export interface StepReport {
  id: string
  keyword: string
  text: string
  status: ScenarioResult['status']
  durationMs: number
  url?: string
  error?: string
  screenshot?: string
  activities: Activity[]
}

export interface ScenarioReport {
  feature: string
  tags: string[]
  video?: string
  trace?: string
  uri: string
  line: number
  name: string
  status: ScenarioResult['status']
  durationMs: number
  error?: string
  steps: StepReport[]
}

export interface TestReport {
  scenarios: ScenarioReport[]
}
