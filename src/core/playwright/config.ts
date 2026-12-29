import fs from 'node:fs';
import path from 'node:path';

function loadDotEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) {
    return;
  }
  try {
    process.loadEnvFile(envPath);
  } catch {
    // .env is optional; a malformed file should not crash the run.
  }
}

loadDotEnvIfPresent();

export type BrowserName = 'chromium' | 'firefox' | 'webkit';

export interface FrameworkConfig {
  baseUrl: string;
  browserName: BrowserName;
  headless: boolean;
  slowMoMs: number;
  defaultTimeoutMs: number;
  navigationTimeoutMs: number;
  viewport: { width: number; height: number };
  /** How long, after a scenario finishes, to keep its browser context open before closing it. */
  postScenarioWaitMs: number;
  /** Launch the browser window maximized (Chromium only) and let pages use the full window size. */
  maximized: boolean;
  /** Auto-open DevTools for each page (Chromium only; meaningless headless). */
  devtools: boolean;
  /** Record a video per scenario (saved under `${artifactsDir}/videos`). */
  recordVideo: boolean;
  /** Record a Playwright trace per scenario (saved under `${artifactsDir}/traces`). */
  recordTrace: boolean;
  /** Screenshot after every step (failed steps are always captured). */
  captureScreenshots: boolean;
  /** Where report.json and index.html are written. */
  reportDir: string;
  /** Where videos/traces are written. A dashboard run points this at its own run folder. */
  artifactsDir: string;
}

function readBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  return raw.toLowerCase() === 'true' || raw === '1';
}

function readInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export const config: FrameworkConfig = {
  baseUrl: process.env.BASE_URL ?? 'https://www.cricbuzz.com',
  browserName: (process.env.BROWSER as BrowserName) ?? 'chromium',
  headless: readBool('HEADLESS', false),
  slowMoMs: readInt('SLOW_MO_MS', 0),
  defaultTimeoutMs: readInt('DEFAULT_TIMEOUT_MS', 30_000),
  navigationTimeoutMs: readInt('NAVIGATION_TIMEOUT_MS', 45_000),
  viewport: {
    width: readInt('VIEWPORT_WIDTH', 1280),
    height: readInt('VIEWPORT_HEIGHT', 720),
  },
  postScenarioWaitMs: readInt('POST_SCENARIO_WAIT_MS', 0),
  maximized: readBool('MAXIMIZED', false),
  devtools: readBool('DEVTOOLS', false),
  recordVideo: readBool('RECORD_VIDEO', false),
  recordTrace: readBool('RECORD_TRACE', false),
  captureScreenshots: readBool('CAPTURE_SCREENSHOTS', false),
  reportDir: path.resolve(process.env.REPORT_DIR || 'reports/latest'),
  artifactsDir: process.env.ARTIFACTS_DIR
    ? path.resolve(process.env.ARTIFACTS_DIR)
    : path.resolve(process.cwd(), 'reports/artifacts'),
};
