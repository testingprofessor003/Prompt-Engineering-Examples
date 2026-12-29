import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fssync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { CUCUMBER_BIN, REPO_ROOT, RUNS_DIR } from './paths';
import type { RunArtifacts, RunMeta, RunOptions, RunSelectionItem, ScenarioResult } from './types';

/** The parts of the framework's report.json (src/core/reporting/types.ts) used here. */
interface Report {
  scenarios: ScenarioResult[];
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

function reportFile(runDir: string, name: string): string {
  return path.join(runDir, 'report', name);
}

async function summarizeReport(
  jsonPath: string,
): Promise<{ summary: NonNullable<RunMeta['summary']>; scenarioResults: ScenarioResult[] }> {
  const report = JSON.parse(await fs.readFile(jsonPath, 'utf8')) as Report;
  const scenarioResults = report.scenarios.map(({ uri, line, name, status }) => ({ uri, line, name, status }));
  const count = (status: ScenarioResult['status']): number =>
    scenarioResults.filter((s) => s.status === status).length;

  return {
    summary: {
      total: scenarioResults.length,
      passed: count('passed'),
      failed: count('failed'),
      skipped: count('skipped'),
      undefined: count('undefined'),
    },
    scenarioResults,
  };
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
  const [videos, traces, screenshots] = await Promise.all([
    listDir('videos', '.webm'),
    listDir('traces', '.zip'),
    listDir('screenshots', '.png'),
  ]);
  return videos.length + traces.length + screenshots.length > 0 ? { videos, traces, screenshots } : undefined;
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
    await fs.mkdir(runDir, { recursive: true });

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
      REPORT_DIR: path.join(runDir, 'report'),
      ARTIFACTS_DIR: path.join(runDir, 'artifacts'),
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
    if (typeof options.captureScreenshots === 'boolean') {
      env.CAPTURE_SCREENSHOTS = String(options.captureScreenshots);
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
          const { summary, scenarioResults } = await summarizeReport(reportFile(runDir, 'report.json'));
          finished.summary = summary;
          finished.scenarioResults = scenarioResults;
        } catch {
          // no report (e.g. the process was killed before any scenario finished)
        }

        finished.reportAvailable = fssync.existsSync(reportFile(runDir, 'index.html'));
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
        const meta = JSON.parse(raw) as RunMeta;
        // Older runs only have Cucumber's default HTML report, which is no longer offered.
        meta.reportAvailable = fssync.existsSync(reportFile(path.join(RUNS_DIR, id), 'index.html'));
        return meta;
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
    const meta = JSON.parse(metaRaw) as RunMeta;
    meta.reportAvailable = fssync.existsSync(reportFile(runDir, 'index.html'));
    return { meta, log };
  } catch {
    return null;
  }
}

export const runManager = new RunManager();
