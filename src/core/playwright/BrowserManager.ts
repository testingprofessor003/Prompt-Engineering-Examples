import fs from 'node:fs';
import path from 'node:path';
import { type Browser, type BrowserContext, type Page, chromium, firefox, webkit } from 'playwright';
import { config } from './config';

/**
 * Where Playwright writes video files before they're renamed to their final, per-scenario path.
 * Deliberately a sibling of (not nested in) `videos/`, since the dashboard lists every entry of
 * that folder as a recorded video.
 */
const VIDEO_TMP_DIR = path.join(config.artifactsDir, '.video-tmp');

export interface CloseContextOptions {
  /** Final path to save this scenario's video to, if config.recordVideo is on. */
  videoPath?: string;
  /** Final path to save this scenario's trace to, if config.recordTrace is on. */
  tracePath?: string;
}

/**
 * Owns the single Browser instance for the whole test run (expensive to start),
 * while handing out a fresh, cookie-less BrowserContext/Page per scenario so
 * every scenario starts from "a guest user with a fresh browser session".
 */
export class BrowserManager {
  private static browser: Browser | undefined;
  private context: BrowserContext | undefined;
  private page: Page | undefined;

  static async launchShared(): Promise<Browser> {
    if (BrowserManager.browser) return BrowserManager.browser;
    const launcher = { chromium, firefox, webkit }[config.browserName];

    // --start-maximized / --auto-open-devtools-for-tabs are Chromium command-line switches;
    // Playwright has no cross-browser equivalent, so firefox/webkit silently ignore these flags.
    const args: string[] = [];
    if (config.browserName === 'chromium') {
      if (config.maximized) args.push('--start-maximized');
      if (config.devtools) args.push('--auto-open-devtools-for-tabs');
    }

    BrowserManager.browser = await launcher.launch({
      headless: config.headless,
      slowMo: config.slowMoMs,
      ...(args.length > 0 ? { args } : {}),
    });
    return BrowserManager.browser;
  }

  static async closeShared(): Promise<void> {
    await BrowserManager.browser?.close();
    BrowserManager.browser = undefined;
  }

  async openFreshContext(): Promise<Page> {
    if (!BrowserManager.browser) {
      throw new Error('Browser has not been launched yet. Call BrowserManager.launchShared() in a BeforeAll hook.');
    }
    if (config.recordVideo) {
      fs.mkdirSync(VIDEO_TMP_DIR, { recursive: true });
    }
    this.context = await BrowserManager.browser.newContext({
      // viewport: null lets the page use the actual (maximized) window size instead of a fixed one.
      viewport: config.maximized ? null : config.viewport,
      ...(config.recordVideo
        ? { recordVideo: { dir: VIDEO_TMP_DIR, size: config.maximized ? undefined : config.viewport } }
        : {}),
    });
    this.context.setDefaultTimeout(config.defaultTimeoutMs);
    this.context.setDefaultNavigationTimeout(config.navigationTimeoutMs);
    if (config.recordTrace) {
      await this.context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    }
    this.page = await this.context.newPage();
    return this.page;
  }

  getPage(): Page {
    if (!this.page) {
      throw new Error('No page open yet. Call openFreshContext() in a Before hook first.');
    }
    return this.page;
  }

  async closeContext(options: CloseContextOptions = {}): Promise<void> {
    if (config.recordTrace && this.context) {
      fs.mkdirSync(path.dirname(options.tracePath ?? path.join(config.artifactsDir, 'traces')), { recursive: true });
      await this.context.tracing.stop(options.tracePath ? { path: options.tracePath } : undefined);
    }

    // The video file is only finalized once its context closes, and is only reachable through
    // the page's Video handle taken beforehand (Playwright has no other way to address it).
    const video = config.recordVideo ? this.page?.video() : undefined;
    await this.context?.close();
    if (video && options.videoPath) {
      fs.mkdirSync(path.dirname(options.videoPath), { recursive: true });
      await video.saveAs(options.videoPath);
      await video.delete().catch(() => undefined);
    }

    this.context = undefined;
    this.page = undefined;
  }
}
