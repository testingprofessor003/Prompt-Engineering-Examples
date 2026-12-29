import fs from 'node:fs/promises';
import path from 'node:path';
import { After, AfterAll, Before, BeforeAll, Status, setDefaultTimeout } from '@cucumber/cucumber';
import type { ITestCaseHookParameter } from '@cucumber/cucumber';
import { BrowserManager, config } from '../core/playwright';
import { attachScreenshot } from '../core/reporting';
import type { CustomWorld } from './world';

// Cucumber's own default step timeout (5s) is too short for real navigation to a live site.
setDefaultTimeout(config.navigationTimeoutMs + 15_000);

/** A short, filesystem-safe name for this scenario's artifacts, unique even across identically-named outline examples. */
function artifactBaseName(scenario: ITestCaseHookParameter): string {
  const slug = scenario.pickle.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${slug}-${scenario.pickle.id.slice(0, 8)}`;
}

BeforeAll(async function () {
  await BrowserManager.launchShared();
});

Before(async function (this: CustomWorld) {
  await this.browserManager.openFreshContext();
});

// The hook's own timeout must cover Cucumber's usual step-timeout budget plus the configured
// post-scenario wait, or a large POST_SCENARIO_WAIT_MS would make Cucumber time out the hook itself.
After({ timeout: config.navigationTimeoutMs + 15_000 + config.postScenarioWaitMs }, async function (
  this: CustomWorld,
  scenario,
) {
  if (scenario.result?.status === Status.FAILED) {
    await attachScreenshot(this, this.page, scenario.pickle.name);
  }
  if (config.postScenarioWaitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, config.postScenarioWaitMs));
  }

  const baseName = artifactBaseName(scenario);
  const videoPath = config.recordVideo ? path.join(config.artifactsDir, 'videos', `${baseName}.webm`) : undefined;
  const tracePath = config.recordTrace ? path.join(config.artifactsDir, 'traces', `${baseName}.zip`) : undefined;
  await this.browserManager.closeContext({ videoPath, tracePath });

  if (videoPath) {
    try {
      this.attach(await fs.readFile(videoPath), 'video/webm');
    } catch {
      // Video wasn't produced (e.g. Playwright's ffmpeg is unavailable) — don't fail the
      // scenario over a missing recording.
    }
  }
  if (tracePath) {
    // Relative to <reportPath>/features/<id>.html, assuming the HTML report and the artifacts
    // dir are siblings under the same parent (true for both the dashboard's per-run layout and
    // the default reports/html + reports/artifacts layout).
    const relativeLink = `../../artifacts/traces/${path.basename(tracePath)}`;
    this.attach(
      `<a href="${relativeLink}" download>Download trace: ${path.basename(tracePath)} ` +
        `(open with <code>npx playwright show-trace &lt;file&gt;</code>)</a>`,
      'text/html',
    );
  }
});

AfterAll(async function () {
  await BrowserManager.closeShared();
});
