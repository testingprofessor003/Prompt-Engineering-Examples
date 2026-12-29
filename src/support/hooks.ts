import path from 'node:path';
import { After, AfterAll, Before, BeforeAll, setDefaultTimeout } from '@cucumber/cucumber';
import type { ITestCaseHookParameter } from '@cucumber/cucumber';
import { BrowserManager, config } from '../core/playwright';
import { installRecorder, watchPage } from '../core/reporting';
import { beginScenario, endScenario } from './reportHooks';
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
  installRecorder(await BrowserManager.launchShared());
});

Before(async function (this: CustomWorld, scenario) {
  beginScenario(scenario);
  watchPage(await this.browserManager.openFreshContext());
});

// The hook's own timeout must cover Cucumber's usual step-timeout budget plus the configured
// post-scenario wait, or a large POST_SCENARIO_WAIT_MS would make Cucumber time out the hook itself.
After({ timeout: config.navigationTimeoutMs + 15_000 + config.postScenarioWaitMs }, async function (
  this: CustomWorld,
  scenario,
) {
  if (config.postScenarioWaitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, config.postScenarioWaitMs));
  }

  const baseName = artifactBaseName(scenario);
  const videoPath = config.recordVideo ? path.join(config.artifactsDir, 'videos', `${baseName}.webm`) : undefined;
  const tracePath = config.recordTrace ? path.join(config.artifactsDir, 'traces', `${baseName}.zip`) : undefined;
  let teardownError: Error | undefined;
  try {
    await this.browserManager.closeContext({ videoPath, tracePath });
  } catch (error) {
    teardownError = error as Error;
    throw error;
  } finally {
    endScenario(scenario, { video: videoPath, trace: tracePath, teardownError });
  }
});

AfterAll(async function () {
  await BrowserManager.closeShared();
});
