import type { Browser, Page } from 'playwright';
import { logger } from './logger';
import type { Activity, ActivityKind } from './types';

const MAX_ACTIVITIES_PER_STEP = 100;
const MAX_DETAIL_LENGTH = 200;

/** Only these params are reported; others (e.g. evaluateAll's function source) are noise. */
const REPORTED_PARAMS = ['url', 'selector', 'value', 'key', 'text', 'state'];

interface ApiZone {
  apiName?: string;
  title?: string;
  error?: Error;
}

interface ApiListener {
  onApiCallBegin(zone: ApiZone, channel: { method: string; params?: Record<string, unknown> }): void;
  onApiCallEnd(zone: ApiZone): void;
}

let recording: Activity[] | null = null;
let startedAt = 0;
const pending = new Map<ApiZone, { activity: Activity; began: number }>();

export function stripAnsi(value: string): string {
  return value.replace(/\u001b\[[0-9;]*m/g, '');
}

/** Turns Playwright's internal selector syntax into something a tester can read. */
function readableSelector(selector: string): string {
  return selector
    .replace(/internal:role=(\w+)/g, 'role=$1')
    .replace(/internal:(text|label|attr|testid)=/g, '$1=')
    .replace(/internal:has-text=/g, 'has-text=')
    .replace(/(["\]])[is](?=$|\]| >>)/g, '$1')
    .replace(/ >> /g, ' › ');
}

function describeParams(params: Record<string, unknown> = {}): string {
  const parts: string[] = [];
  for (const name of REPORTED_PARAMS) {
    const raw = params[name];
    if (typeof raw !== 'string' || raw === '') continue;
    parts.push(`${name}: ${name === 'selector' ? readableSelector(raw) : raw}`);
  }
  const detail = parts.join(' | ');
  return detail.length > MAX_DETAIL_LENGTH ? `${detail.slice(0, MAX_DETAIL_LENGTH)}…` : detail;
}

function kindOf(name: string): ActivityKind {
  if (/expect/i.test(name)) return 'assert';
  if (/goto|goBack|goForward|reload/i.test(name)) return 'navigate';
  if (/click|fill|press|type|check|select|hover|tap|scroll|setViewport|keyboard|mouse/i.test(name)) return 'action';
  if (/waitFor/i.test(name)) return 'wait';
  return 'read';
}

export function addActivity(activity: Omit<Activity, 'atMs'>): Activity | null {
  if (!recording || recording.length >= MAX_ACTIVITIES_PER_STEP) return null;
  const entry = { atMs: Date.now() - startedAt, ...activity };
  recording.push(entry);
  return entry;
}

const listener: ApiListener = {
  onApiCallBegin(zone, channel) {
    const name = zone.apiName || zone.title || channel.method;
    const activity = addActivity({
      // An expect() with a custom message is titled with that message, so go by the protocol method too.
      kind: channel.method === 'expect' ? 'assert' : kindOf(name),
      title: name,
      detail: describeParams(channel.params),
      status: 'unfinished',
    });
    if (activity) pending.set(zone, { activity, began: Date.now() });
  },
  onApiCallEnd(zone) {
    const entry = pending.get(zone);
    if (!entry) return;
    pending.delete(zone);
    entry.activity.durationMs = Date.now() - entry.began;
    entry.activity.status = zone.error ? 'failed' : 'ok';
    if (zone.error) entry.activity.error = stripAnsi(zone.error.message).split('\n')[0];
  },
};

/**
 * Hooks Playwright's client-side API instrumentation. This is a private API, so a Playwright
 * upgrade may remove it: the report then loses its activity list, but tests are unaffected.
 */
export function installRecorder(browser: Browser): void {
  try {
    const { _instrumentation } = browser as unknown as {
      _instrumentation: { addListener(value: ApiListener): void };
    };
    _instrumentation.addListener(listener);
  } catch (error) {
    logger.warn(`Activity recording unavailable: ${(error as Error).message}`);
  }
}

/** Records browser-originated events, which no step code asks for explicitly. */
export function watchPage(page: Page): void {
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) {
      addActivity({ kind: 'event', title: 'Page navigated', detail: frame.url(), status: 'ok' });
    }
  });
  page.on('pageerror', (error) => {
    addActivity({ kind: 'event', title: 'Uncaught page error', detail: error.message, status: 'failed' });
  });
}

export function stepMadeCalls(): boolean {
  return (recording ?? []).some((activity) => activity.kind !== 'event');
}

/**
 * Attributes a failed step to an activity. Playwright records a failed expect() as a successful
 * call, so an assertion is blamed only when the step's error names that same matcher. Otherwise
 * (e.g. a plain expect(value) after a passing check) the failure gets its own entry.
 */
export function blameFailure(activities: Activity[], error: string, url: string): void {
  const last = [...activities].reverse().find((activity) => activity.kind !== 'event');
  if (last?.status === 'failed') return;

  if (last?.kind === 'assert' && /expect\((locator|page)\)/.test(error)) {
    const matcher = /^Expect "(?:not )?(\w+)"/.exec(last.title)?.[1];
    const sameCheck = matcher
      ? new RegExp(`expect\\((locator|page)\\)(\\.not)?\\.${matcher}\\b`).test(error)
      : error.replace(/^(\w*Error: )+/, '').startsWith(last.title);
    if (sameCheck) {
      last.status = 'failed';
      return;
    }
  }
  activities.push({
    atMs: Date.now() - startedAt,
    kind: 'assert',
    title: 'Step check failed',
    detail: `on ${url}`,
    status: 'failed',
  });
}

export function startRecording(): void {
  recording = [];
  pending.clear();
  startedAt = Date.now();
}

export function stopRecording(): Activity[] {
  const activities = recording ?? [];
  recording = null;
  pending.clear();
  return activities;
}
