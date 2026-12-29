// Builds this project's own execution report. The scenario start/end calls are made by hooks.ts
// rather than registered as hooks here, so their order relative to the page's lifetime is explicit.
import fs from 'node:fs';
import path from 'node:path';
import { AfterStep, BeforeStep, Status } from '@cucumber/cucumber';
import type { ITestCaseHookParameter } from '@cucumber/cucumber';
import { config } from '../core/playwright';
import {
  addActivity,
  blameFailure,
  logger,
  startRecording,
  stepMadeCalls,
  stopRecording,
  stripAnsi,
  watchPage,
  writeReport,
} from '../core/reporting';
import type { ReportStatus, ScenarioReport } from '../core/reporting';
import type { CustomWorld } from './world';

const finished: ScenarioReport[] = [];
let current: ScenarioReport | null = null;
let stepStartedAt = 0;
let scenarioStartedAt = 0;

function toStatus(status: string | undefined): ReportStatus {
  if (status === Status.PASSED) return 'passed';
  if (status === Status.FAILED || status === Status.AMBIGUOUS) return 'failed';
  if (status === Status.SKIPPED) return 'skipped';
  if (status === Status.UNDEFINED || status === Status.PENDING) return 'undefined';
  return 'unknown';
}

function describeScenario({ pickle, gherkinDocument }: ITestCaseHookParameter): ScenarioReport {
  const keywords = new Map<string, string>();
  const lines = new Map<string, number>();
  const children = gherkinDocument.feature?.children ?? [];
  for (const child of [...children, ...children.flatMap((c) => c.rule?.children ?? [])]) {
    for (const step of child.background?.steps ?? []) keywords.set(step.id, step.keyword.trim());
    const scenario = child.scenario;
    if (!scenario) continue;
    lines.set(scenario.id, scenario.location.line);
    for (const step of scenario.steps) keywords.set(step.id, step.keyword.trim());
    for (const row of scenario.examples.flatMap((e) => e.tableBody)) lines.set(row.id, row.location.line);
  }

  return {
    feature: gherkinDocument.feature?.name ?? pickle.uri,
    uri: pickle.uri,
    line: lines.get(pickle.astNodeIds[pickle.astNodeIds.length - 1]) ?? 0,
    name: pickle.name,
    tags: pickle.tags.map((tag) => tag.name),
    status: 'unknown',
    durationMs: 0,
    // Every step starts as skipped: Cucumber runs no step hooks for the ones it never reaches.
    steps: pickle.steps.map((step) => ({
      id: step.id,
      keyword: keywords.get(step.astNodeIds[0]) ?? '',
      text: step.text,
      status: 'skipped',
      durationMs: 0,
      activities: [],
    })),
  };
}

/** Call before the browser is set up, so that a setup failure is still reported. */
export function beginScenario(scenario: ITestCaseHookParameter): void {
  scenarioStartedAt = Date.now();
  current = describeScenario(scenario);
}

BeforeStep(function () {
  stepStartedAt = Date.now();
  startRecording();
});

AfterStep(async function (this: CustomWorld, { pickleStep, result }) {
  // A throwing hook would fail the step, so reporting problems are only logged.
  try {
    const step = current?.steps.find((candidate) => candidate.id === pickleStep.id);
    if (!step) return;
    step.status = toStatus(result.status);
    step.durationMs = Date.now() - stepStartedAt;
    step.url = this.page.url();
    if (result.message) step.error = stripAnsi(result.message);

    // Plain expect(value) checks and page.url() make no browser call; say so instead of showing nothing.
    if (step.status === 'passed' && !stepMadeCalls()) {
      addActivity({ kind: 'assert', title: 'Step check passed', detail: `on ${step.url}`, status: 'ok' });
    }
    // Stop before the screenshot so the report doesn't list its own capture.
    step.activities = stopRecording();
    if (step.status === 'failed') blameFailure(step.activities, step.error ?? '', step.url);

    // Before the first navigation there is nothing to see.
    if (step.url !== 'about:blank' && (config.captureScreenshots || step.status === 'failed')) {
      const file = `${pickleStep.id.replace(/[^a-zA-Z0-9-]/g, '')}-${Date.now()}.png`;
      const folder = path.join(config.artifactsDir, 'screenshots');
      fs.mkdirSync(folder, { recursive: true });
      await this.page.screenshot({ path: path.join(folder, file), timeout: 10_000 });
      step.screenshot = file;
    }
  } catch (error) {
    logger.warn(`Could not report step "${pickleStep.text}": ${(error as Error).message}`);
  }
});

/** Call after the context is closed, when the video and trace files exist. Rewrites the report. */
export function endScenario(
  scenario: ITestCaseHookParameter,
  { video, trace, teardownError }: { video?: string; trace?: string; teardownError?: Error } = {},
): void {
  if (!current) return;
  current.status = toStatus(scenario.result?.status);
  current.durationMs = Date.now() - scenarioStartedAt;
  if (scenario.result?.message) current.error = stripAnsi(scenario.result.message);
  // Cucumber's result does not yet include a failure of the hook that is calling this.
  if (teardownError) {
    current.status = 'failed';
    const message = `Closing the browser failed: ${stripAnsi(teardownError.message)}`;
    current.error = current.error ? `${current.error}\n${message}` : message;
  }
  if (current.status === 'undefined') {
    const unreached = current.steps.find((step) => step.status === 'skipped');
    if (unreached) unreached.status = 'undefined';
  }
  if (video && fs.existsSync(video)) current.video = path.basename(video);
  if (trace && fs.existsSync(trace)) current.trace = path.basename(trace);
  finished.push(current);
  current = null;
  writeReport(config.reportDir, config.artifactsDir, finished);
}
