import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SCHEDULES_FILE } from './paths';
import { runManager } from './runner';
import type { RunOptions, RunSelectionItem, Schedule, ScheduleRecurrence } from './types';

const CHECK_INTERVAL_MS = 20_000;

export function isValidRecurrence(value: unknown): value is ScheduleRecurrence {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;

  if (r.frequency === 'once') {
    return typeof r.runAt === 'string' && !Number.isNaN(Date.parse(r.runAt));
  }
  if (r.frequency === 'daily') {
    return typeof r.time === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(r.time);
  }
  if (r.frequency === 'weekly') {
    return (
      typeof r.time === 'string' &&
      /^([01]\d|2[0-3]):([0-5]\d)$/.test(r.time) &&
      Array.isArray(r.daysOfWeek) &&
      r.daysOfWeek.length > 0 &&
      r.daysOfWeek.every((d) => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6)
    );
  }
  if (r.frequency === 'interval') {
    return typeof r.intervalMinutes === 'number' && Number.isFinite(r.intervalMinutes) && r.intervalMinutes >= 1;
  }
  return false;
}

/** Next time this recurrence is due, strictly after `after`. Null only when data is malformed. */
function computeNextRunAt(recurrence: ScheduleRecurrence, after: Date): string | null {
  if (recurrence.frequency === 'once') {
    return recurrence.runAt ?? null;
  }

  if (recurrence.frequency === 'interval') {
    const ms = Math.max(1, recurrence.intervalMinutes ?? 1) * 60_000;
    return new Date(after.getTime() + ms).toISOString();
  }

  const [hh, mm] = (recurrence.time ?? '00:00').split(':').map(Number);
  const candidate = new Date(after);
  candidate.setSeconds(0, 0);
  candidate.setHours(hh, mm, 0, 0);
  if (candidate <= after) candidate.setDate(candidate.getDate() + 1);

  if (recurrence.frequency === 'daily') {
    return candidate.toISOString();
  }

  // weekly: advance to the next matching day-of-week (candidate's own day included).
  const days = recurrence.daysOfWeek ?? [];
  if (days.length === 0) return null;
  for (let i = 0; i < 7; i++) {
    if (days.includes(candidate.getDay())) return candidate.toISOString();
    candidate.setDate(candidate.getDate() + 1);
  }
  return null;
}

export class ScheduleManager {
  private schedules = new Map<string, Schedule>();
  private timer: NodeJS.Timeout | null = null;
  private loaded = false;

  async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = await fs.readFile(SCHEDULES_FILE, 'utf8');
      const list = JSON.parse(raw) as Schedule[];
      for (const schedule of list) this.schedules.set(schedule.id, schedule);
    } catch {
      // no schedules file yet
    }
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), CHECK_INTERVAL_MS);
    this.timer.unref?.();
  }

  list(): Schedule[] {
    return Array.from(this.schedules.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  get(id: string): Schedule | undefined {
    return this.schedules.get(id);
  }

  async create(input: {
    name: string;
    selection: RunSelectionItem[];
    options: RunOptions;
    recurrence: ScheduleRecurrence;
  }): Promise<Schedule> {
    const now = new Date().toISOString();
    const schedule: Schedule = {
      id: randomUUID(),
      name: input.name,
      selection: input.selection,
      options: input.options,
      recurrence: input.recurrence,
      enabled: true,
      createdAt: now,
      updatedAt: now,
      nextRunAt: computeNextRunAt(input.recurrence, new Date()),
    };
    this.schedules.set(schedule.id, schedule);
    await this.persist();
    return schedule;
  }

  async update(
    id: string,
    patch: Partial<Pick<Schedule, 'name' | 'enabled' | 'selection' | 'options' | 'recurrence'>>,
  ): Promise<Schedule | null> {
    const existing = this.schedules.get(id);
    if (!existing) return null;

    const updated: Schedule = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    if (patch.recurrence) {
      updated.nextRunAt = computeNextRunAt(patch.recurrence, new Date());
    }

    this.schedules.set(id, updated);
    await this.persist();
    return updated;
  }

  async remove(id: string): Promise<boolean> {
    const existed = this.schedules.delete(id);
    if (existed) await this.persist();
    return existed;
  }

  private async persist(): Promise<void> {
    await fs.mkdir(path.dirname(SCHEDULES_FILE), { recursive: true });
    await fs.writeFile(SCHEDULES_FILE, JSON.stringify(this.list(), null, 2), 'utf8');
  }

  private async tick(): Promise<void> {
    if (runManager.isBusy()) return;

    const now = new Date();
    const due = this.list().find((s) => s.enabled && s.nextRunAt && new Date(s.nextRunAt) <= now);
    if (!due) return;

    let meta;
    try {
      meta = await runManager.startRun(due.selection, due.options);
    } catch {
      // runner became busy between the check above and this call; retry next tick
      return;
    }

    const fired: Schedule = {
      ...due,
      lastRunAt: meta.startedAt,
      lastRunId: meta.id,
      updatedAt: new Date().toISOString(),
      enabled: due.recurrence.frequency === 'once' ? false : due.enabled,
      nextRunAt: due.recurrence.frequency === 'once' ? null : computeNextRunAt(due.recurrence, now),
    };
    this.schedules.set(due.id, fired);
    await this.persist();

    runManager.onDone(meta.id, (finished) => {
      const latest = this.schedules.get(due.id);
      if (!latest || latest.lastRunId !== finished.id) return;
      this.schedules.set(due.id, { ...latest, lastRunStatus: finished.status });
      void this.persist();
    });
  }
}

export const scheduleManager = new ScheduleManager();
