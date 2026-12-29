import cors from 'cors';
import express from 'express';
import { buildCatalog } from './catalog';
import { RUNS_DIR } from './paths';
import { getRun, listRuns, runManager } from './runner';
import { isValidRecurrence, scheduleManager } from './scheduler';
import type { Catalog, RunOptions, RunSelectionItem, Schedule, ScheduleRecurrence } from './types';

const PORT = Number(process.env.DASHBOARD_PORT ?? 4100);

const app = express();
app.use(cors());
app.use(express.json());
// Serves each run's generated HTML report and its video/trace artifacts, e.g.
// /runs/<id>/html/index.html, /runs/<id>/artifacts/videos/<file>.webm.
app.use('/runs', express.static(RUNS_DIR));

let cachedCatalog: Catalog | null = null;

async function getCatalog(): Promise<Catalog> {
  cachedCatalog = await buildCatalog();
  return cachedCatalog;
}

function isValidSelection(catalog: Catalog, selection: RunSelectionItem[]): boolean {
  const known = new Set<string>();
  for (const feature of catalog.features) {
    for (const scenario of feature.scenarios) known.add(scenario.id);
  }
  return selection.length > 0 && selection.every((item) => known.has(`${item.uri}:${item.line}`));
}

app.get('/api/catalog', async (_req, res) => {
  try {
    res.json(await getCatalog());
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

app.get('/api/runs', async (_req, res) => {
  res.json({ runs: await listRuns(), activeRunId: runManager.getActiveId() });
});

app.get('/api/runs/:id', async (req, res) => {
  const run = await getRun(req.params.id);
  if (!run) {
    res.status(404).json({ error: 'Run not found' });
    return;
  }
  res.json(run);
});

app.post('/api/runs', async (req, res) => {
  const selection = req.body?.selection as RunSelectionItem[] | undefined;
  const options = (req.body?.options as RunOptions | undefined) ?? {};

  if (!Array.isArray(selection) || selection.length === 0) {
    res.status(400).json({ error: 'selection must be a non-empty array of { uri, line }' });
    return;
  }

  const catalog = cachedCatalog ?? (await getCatalog());
  if (!isValidSelection(catalog, selection)) {
    res.status(400).json({ error: 'selection contains scenarios that are not in the current catalog' });
    return;
  }

  if (runManager.isBusy()) {
    res.status(409).json({ error: 'A run is already in progress', activeRunId: runManager.getActiveId() });
    return;
  }

  try {
    const meta = await runManager.startRun(selection, options);
    res.status(201).json(meta);
  } catch (error) {
    res.status(409).json({ error: (error as Error).message });
  }
});

app.post('/api/runs/:id/stop', (req, res) => {
  const stopped = runManager.stopRun(req.params.id);
  if (!stopped) {
    res.status(404).json({ error: 'No active run with that id' });
    return;
  }
  res.json({ stopped: true });
});

app.get('/api/runs/:id/stream', async (req, res) => {
  const { id } = req.params;

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders?.();

  const send = (event: string, data: unknown): void => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const subscription = runManager.subscribe(id, (line) => send('log', { line }));

  if (!subscription) {
    // Run already finished (or never existed); replay what we have on disk.
    const run = await getRun(id);
    if (run) {
      for (const line of run.log.split('\n')) {
        if (line.length > 0) send('log', { line });
      }
      send('done', run.meta);
    } else {
      send('error', { message: 'Run not found' });
    }
    res.end();
    return;
  }

  for (const line of subscription.backlog) send('log', { line });

  const unsubscribeDone = runManager.onDone(id, (meta) => {
    send('done', meta);
    res.end();
  });

  req.on('close', () => {
    subscription.unsubscribe();
    unsubscribeDone?.();
  });
});

app.get('/api/schedules', (_req, res) => {
  res.json({ schedules: scheduleManager.list() });
});

app.post('/api/schedules', async (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const selection = req.body?.selection as RunSelectionItem[] | undefined;
  const options = (req.body?.options as RunOptions | undefined) ?? {};
  const recurrence = req.body?.recurrence as ScheduleRecurrence | undefined;

  if (!name) {
    res.status(400).json({ error: 'name is required' });
    return;
  }
  if (!Array.isArray(selection) || selection.length === 0) {
    res.status(400).json({ error: 'selection must be a non-empty array of { uri, line }' });
    return;
  }

  const catalog = cachedCatalog ?? (await getCatalog());
  if (!isValidSelection(catalog, selection)) {
    res.status(400).json({ error: 'selection contains scenarios that are not in the current catalog' });
    return;
  }
  if (!isValidRecurrence(recurrence)) {
    res.status(400).json({ error: 'recurrence is missing or invalid' });
    return;
  }
  if (recurrence.frequency === 'once' && new Date(recurrence.runAt as string).getTime() <= Date.now()) {
    res.status(400).json({ error: 'runAt must be in the future' });
    return;
  }

  const schedule = await scheduleManager.create({ name, selection, options, recurrence });
  res.status(201).json(schedule);
});

app.patch('/api/schedules/:id', async (req, res) => {
  if (!scheduleManager.get(req.params.id)) {
    res.status(404).json({ error: 'Schedule not found' });
    return;
  }

  const patch: Partial<Pick<Schedule, 'name' | 'enabled' | 'selection' | 'options' | 'recurrence'>> = {};

  if (typeof req.body?.name === 'string' && req.body.name.trim()) patch.name = req.body.name.trim();
  if (typeof req.body?.enabled === 'boolean') patch.enabled = req.body.enabled;
  if (req.body?.options && typeof req.body.options === 'object') patch.options = req.body.options as RunOptions;

  if (req.body?.selection !== undefined) {
    const selection = req.body.selection as RunSelectionItem[];
    const catalog = cachedCatalog ?? (await getCatalog());
    if (!Array.isArray(selection) || selection.length === 0 || !isValidSelection(catalog, selection)) {
      res.status(400).json({ error: 'selection must be a non-empty array of known scenarios' });
      return;
    }
    patch.selection = selection;
  }

  if (req.body?.recurrence !== undefined) {
    if (!isValidRecurrence(req.body.recurrence)) {
      res.status(400).json({ error: 'recurrence is invalid' });
      return;
    }
    patch.recurrence = req.body.recurrence as ScheduleRecurrence;
  }

  const updated = await scheduleManager.update(req.params.id, patch);
  res.json(updated);
});

app.delete('/api/schedules/:id', async (req, res) => {
  const removed = await scheduleManager.remove(req.params.id);
  if (!removed) {
    res.status(404).json({ error: 'Schedule not found' });
    return;
  }
  res.status(204).end();
});

async function main(): Promise<void> {
  await scheduleManager.load();
  scheduleManager.start();

  app.listen(PORT, '127.0.0.1', () => {
    // eslint-disable-next-line no-console
    console.log(`Dashboard server listening on http://127.0.0.1:${PORT}`);
  });
}

void main();
