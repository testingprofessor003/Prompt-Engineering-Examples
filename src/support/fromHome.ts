// Reaches pages the way a user does: open the home page, then click through. Direct page.goto to a
// deeper URL is left to the scenarios that are testing the URL itself.
import { expect } from '@playwright/test';
import type { Locator, Response } from 'playwright';
import { NavigationActions, config } from '../core/playwright';
import { LiveScoresPage } from '../pages/LiveScoresPage';
import type { CustomWorld } from './world';

export type LiveScoresTab = 'Live' | 'Recent' | 'Upcoming';

const TAB_PATH: Record<LiveScoresTab, string> = {
  Live: '/cricket-match/live-scores',
  Recent: '/cricket-match/live-scores/recent-matches',
  Upcoming: '/cricket-match/live-scores/upcoming-matches',
};

/** Clicks a link and waits to arrive at its path. */
export async function clickThrough(world: CustomWorld, link: Locator, path: string): Promise<void> {
  const { page } = world;
  const onResponse = (response: Response): void => {
    if (response.request().isNavigationRequest() && response.frame() === page.mainFrame()) {
      // The site may route in the browser without a new document; lastResponse then stays as it was.
      world.lastResponse = response;
    }
  };
  page.on('response', onResponse);
  try {
    await link.click();
    await expect(page).toHaveURL((url) => url.pathname.replace(/\/$/, '') === path.replace(/\/$/, ''), {
      timeout: config.navigationTimeoutMs,
    });
    await page.waitForLoadState('domcontentloaded');
  } finally {
    page.off('response', onResponse);
  }
}

export async function openTab(world: CustomWorld, tab: LiveScoresTab): Promise<void> {
  const link = new LiveScoresPage(world.page).tabsNav.getByRole('link', { name: tab });
  await clickThrough(world, link, TAB_PATH[tab]);
}

export async function openLiveScoresFromHome(world: CustomWorld, tab: LiveScoresTab = 'Live'): Promise<void> {
  world.lastResponse = await NavigationActions.goto(world.page, '/');
  const headerLink = world.page.getByRole('link', { name: 'Live Scores', exact: true }).filter({ visible: true }).first();
  await clickThrough(world, headerLink, TAB_PATH.Live);
  if (tab !== 'Live') await openTab(world, tab);
}
