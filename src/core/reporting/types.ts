export type ReportStatus = 'passed' | 'failed' | 'skipped' | 'undefined' | 'unknown';

export type ActivityKind = 'navigate' | 'action' | 'assert' | 'wait' | 'read' | 'event';

export interface Activity {
  /** Milliseconds since the step started. */
  atMs: number;
  kind: ActivityKind;
  title: string;
  detail?: string;
  durationMs?: number;
  status: 'ok' | 'failed' | 'unfinished';
  error?: string;
}

export interface StepReport {
  id: string;
  keyword: string;
  text: string;
  status: ReportStatus;
  durationMs: number;
  url?: string;
  error?: string;
  /** File name under <artifacts>/screenshots. */
  screenshot?: string;
  activities: Activity[];
}

export interface ScenarioReport {
  feature: string;
  uri: string;
  line: number;
  name: string;
  tags: string[];
  status: ReportStatus;
  durationMs: number;
  error?: string;
  video?: string;
  trace?: string;
  steps: StepReport[];
}

export interface TestReport {
  generatedAt: string;
  /** Path from the report directory to the artifacts directory, with forward slashes. */
  artifactsPath: string;
  scenarios: ScenarioReport[];
}
