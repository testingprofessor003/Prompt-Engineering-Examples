import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fssync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CUCUMBER_BIN, REPO_ROOT, RUNS_DIR } from './paths';
import type { RunArtifacts, RunMeta, RunOptions, RunSelectionItem, ScenarioResult } from './types';

interface ReportStep {
  hidden?: boolean;
  result?: { status?: string };
}
interface ReportElement {
  line: number;
  name: string;
  steps?: ReportStep[];
}
interface ReportFeature {
  uri: string;
  elements?: ReportElement[];
}

interface ActiveRun {
  id: string;
  child: ChildProcessWithoutNullStreams;
  emitter: EventEmitter;
  logBuffer: string[];
  stopped: boolean;
}

function metaPath(runDir: string): string {
  return path.join(runDir, 'meta.json');
}

async function writeMeta(runDir: string, meta: RunMeta): Promise<void> {
  await fs.writeFile(metaPath(runDir), JSON.stringify(meta, null, 2), 'utf8');
}

function worstStatus(statuses: string[]): ScenarioResult['status'] {
  if (statuses.length === 0) return 'unknown';
  if (statuses.includes('failed') || statuses.includes('ambiguous')) return 'failed';
  if (statuses.includes('undefined') || statuses.includes('pending')) return 'undefined';
  if (statuses.every((status) => status === 'passed')) return 'passed';
  if (statuses.includes('skipped')) return 'skipped';
  return 'unknown';
}

async function summarizeReport(
  jsonPath: string,
): Promise<{ summary: NonNullable<RunMeta['summary']>; scenarioResults: ScenarioResult[] }> {
  const raw = await fs.readFile(jsonPath, 'utf8');
  const features = JSON.parse(raw) as ReportFeature[];

  const scenarioResults: ScenarioResult[] = [];
  for (const feature of features) {
    for (const element of feature.elements ?? []) {
      // Include hook steps here (unlike the catalog's "automated" check): a
      // failing Before/After hook means the scenario genuinely failed, even
      // though its own Gherkin steps never got the chance to run.
      const statuses = (element.steps ?? []).map((step) => step.result?.status ?? 'unknown');
      scenarioResults.push({
        uri: feature.uri,
        line: element.line,
        name: element.name,
        status: worstStatus(statuses),
      });
    }
  }

  const summary = {
    total: scenarioResults.length,
    passed: scenarioResults.filter((s) => s.status === 'passed').length,
    failed: scenarioResults.filter((s) => s.status === 'failed').length,
    skipped: scenarioResults.filter((s) => s.status === 'skipped').length,
    undefined: scenarioResults.filter((s) => s.status === 'undefined').length,
  };

  return { summary, scenarioResults };
}

/**
 * Generates this run's own HTML report, reading only its own JSON report directory (not the run's
 * whole folder, which also holds meta.json — a non-Cucumber file the reporter can't parse).
 */
async function generateRunReport(jsonDir: string, reportPath: string, runId: string): Promise<boolean> {
  try {
    const { generate } = await import('multiple-cucumber-html-reporter');
    await generate({
      jsonDir,
      reportPath,
      openReportInBrowser: false,
      customData: { projectName: 'Cricbuzz Live Scores E2E', environment: `Dashboard run ${runId}` },
    });
    return true;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`Failed to generate HTML report for run ${runId}:`, error);
    return false;
  }
}

async function listArtifacts(runDir: string): Promise<RunArtifacts | undefined> {
  const listDir = async (sub: string, extension: string): Promise<string[]> => {
    try {
      const entries = await fs.readdir(path.join(runDir, 'artifacts', sub));
      return entries.filter((name) => name.endsWith(extension)).sort();
    } catch {
      return [];
    }
  };
  const [videos, traces] = await Promise.all([listDir('videos', '.webm'), listDir('traces', '.zip')]);
  return videos.length > 0 || traces.length > 0 ? { videos, traces } : undefined;
}

export class RunManager {
  private active: ActiveRun | null = null;

  isBusy(): boolean {
    return this.active !== null;
  }

  getActiveId(): string | null {
    return this.active?.id ?? null;
  }

  /** Attach a live listener to the run's log lines, plus whatever has already been produced. */
  subscribe(runId: string, onLog: (line: string) => void): { backlog: string[]; unsubscribe: () => void } | null {
    if (!this.active || this.active.id !== runId) return null;
    const run = this.active;
    const handler = (line: string): void => onLog(line);
    run.emitter.on('log', handler);
    return { backlog: [...run.logBuffer], unsubscribe: () => run.emitter.off('log', handler) };
  }

  onDone(runId: string, cb: (meta: RunMeta) => void): (() => void) | null {
    if (!this.active || this.active.id !== runId) return null;
    const run = this.active;
    run.emitter.once('done', cb);
    return () => run.emitter.off('done', cb);
  }

  stopRun(runId: string): boolean {
    if (!this.active || this.active.id !== runId) return false;
    this.active.stopped = true;
    const { pid } = this.active.child;
    if (pid) {
      try {
        if (process.platform === 'win32') {
          this.active.child.kill();
        } else {
          // Negative pid signals the whole detached process group, so the
          // browser the test spawned dies too, not just the node process.
          process.kill(-pid, 'SIGTERM');
        }
      } catch {
        this.active.child.kill('SIGTERM');
      }
    }
    return true;
  }

  async startRun(selection: RunSelectionItem[], options: RunOptions): Promise<RunMeta> {
    if (this.active) {
      throw new Error('A run is already in progress');
    }
    if (selection.length === 0) {
      throw new Error('No scenarios selected');
    }

    const id = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
    const runDir = path.join(RUNS_DIR, id);
    // Cucumber's JSON report lives in its own subfolder (not runDir directly), since the HTML
    // reporter below reads every *.json file in the directory it's pointed at — and would choke
    // on runDir's meta.json otherwise.
    const jsonDir = path.join(runDir, 'json');
    await fs.mkdir(jsonDir, { recursive: true });

    const jsonReportPath = path.join(jsonDir, 'cucumber-report.json');
    const logPath = path.join(runDir, 'output.log');

    const meta: RunMeta = {
      id,
      status: 'running',
      startedAt: new Date().toISOString(),
      selection,
      options,
    };
    await writeMeta(runDir, meta);

    const args = [...selection.map((item) => `${item.uri}:${item.line}`), '--profile', 'ui'];

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      FORCE_COLOR: '0',
      CUCUMBER_JSON_OUTPUT: jsonReportPath,
    };
    if (options.browser) env.BROWSER = options.browser;
    if (typeof options.headless === 'boolean') env.HEADLESS = String(options.headless);
    if (typeof options.postRunWaitSeconds === 'number' && options.postRunWaitSeconds > 0) {
      env.POST_SCENARIO_WAIT_MS = String(Math.round(options.postRunWaitSeconds * 1000));
    }
    if (typeof options.maximized === 'boolean') env.MAXIMIZED = String(options.maximized);
    if (typeof options.devtools === 'boolean') env.DEVTOOLS = String(options.devtools);
    if (typeof options.slowMoMs === 'number' && options.slowMoMs >= 0) {
      env.SLOW_MO_MS = String(Math.round(options.slowMoMs));
    }
    // Explicit viewport is meaningless (and ignored by BrowserManager) once maximized is set.
    if (!options.maximized) {
      if (typeof options.viewportWidth === 'number' && options.viewportWidth > 0) {
        env.VIEWPORT_WIDTH = String(Math.round(options.viewportWidth));
      }
      if (typeof options.viewportHeight === 'number' && options.viewportHeight > 0) {
        env.VIEWPORT_HEIGHT = String(Math.round(options.viewportHeight));
      }
    }
    if (typeof options.recordVideo === 'boolean') env.RECORD_VIDEO = String(options.recordVideo);
    if (typeof options.recordTrace === 'boolean') env.RECORD_TRACE = String(options.recordTrace);
    if (options.recordVideo || options.recordTrace) {
      env.ARTIFACTS_DIR = path.join(runDir, 'artifacts');
    }

    const child = spawn(CUCUMBER_BIN, args, {
      cwd: REPO_ROOT,
      env,
      detached: process.platform !== 'win32',
    });

    const emitter = new EventEmitter();
    const logBuffer: string[] = [];
    const logStream = fssync.createWriteStream(logPath, { flags: 'a' });

    const pushLine = (line: string): void => {
      logBuffer.push(line);
      logStream.write(`${line}\n`);
      emitter.emit('log', line);
    };

    const handleChunk = (chunk: Buffer): void => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (line.length > 0) pushLine(line);
      }
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', handleChunk);

    const run: ActiveRun = { id, child, emitter, logBuffer, stopped: false };
    this.active = run;

    child.on('close', (code) => {
      logStream.end();
      void (async () => {
        const finished: RunMeta = {
          ...meta,
          status: run.stopped ? 'stopped' : code === 0 ? 'passed' : 'failed',
          finishedAt: new Date().toISOString(),
          exitCode: code,
        };

        try {
          const { summary, scenarioResults } = await summarizeReport(jsonReportPath);
          finished.summary = summary;
          finished.scenarioResults = scenarioResults;
        } catch {
          // no report (e.g. the process was killed before cucumber wrote one)
        }

        finished.reportAvailable = await generateRunReport(jsonDir, path.join(runDir, 'html'), id);
        finished.artifacts = await listArtifacts(runDir);

        await writeMeta(runDir, finished);
        emitter.emit('done', finished);
        if (this.active?.id === id) this.active = null;
      })();
    });

    return meta;
  }
}

export async function listRuns(): Promise<RunMeta[]> {
  await fs.mkdir(RUNS_DIR, { recursive: true });
  const ids = await fs.readdir(RUNS_DIR);
  const runs = await Promise.all(
    ids.map(async (id) => {
      try {
        const raw = await fs.readFile(metaPath(path.join(RUNS_DIR, id)), 'utf8');
        return JSON.parse(raw) as RunMeta;
      } catch {
        return null;
      }
    }),
  );
  return runs
    .filter((run): run is RunMeta => run !== null)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export async function getRun(id: string): Promise<{ meta: RunMeta; log: string } | null> {
  const runDir = path.join(RUNS_DIR, id);
  try {
    const [metaRaw, log] = await Promise.all([
      fs.readFile(metaPath(runDir), 'utf8'),
      fs.readFile(path.join(runDir, 'output.log'), 'utf8').catch(() => ''),
    ]);
    return { meta: JSON.parse(metaRaw) as RunMeta, log };
  } catch {
    return null;
  }
}

export const runManager = new RunManager();
