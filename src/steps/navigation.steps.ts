import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { ElementActions, NavigationActions } from '../core/playwright';
import { LiveScoresPage } from '../pages/LiveScoresPage';
import { resolveMaybeRelative, urlPatternToRegex } from '../support/cardReader';
import { openLiveScoresFromHome, type LiveScoresTab } from '../support/fromHome';
import type { CustomWorld } from '../support/world';

const LIVE_SCORES_URL = 'https://www.cricbuzz.com/cricket-match/live-scores';

const TAB_PATH_SUFFIX: Record<string, string> = {
  Live: '',
  Recent: '/recent-matches',
  Upcoming: '/upcoming-matches',
};

/** Parses a plan-note-style "/pattern/flags" string into a real RegExp. */
function toRegExp(slashPattern: string): RegExp {
  const match = /^\/(.*)\/([a-z]*)$/.exec(slashPattern);
  if (!match) {
    throw new Error(`Expected a "/pattern/flags" string, got: ${slashPattern}`);
  }
  const [, source, flags] = match;
  return new RegExp(source, flags);
}

Given('I am a guest user with a fresh browser session and no cookies', async function (this: CustomWorld) {
  const cookies = await this.page.context().cookies();
  expect(cookies).toHaveLength(0);
});

Given('I am on the Live Scores page, reached from the home page', async function (this: CustomWorld) {
  await openLiveScoresFromHome(this);
});

Given('I am on the {string} tab, reached from the home page', async function (this: CustomWorld, tab: LiveScoresTab) {
  await openLiveScoresFromHome(this, tab);
});

When('I open the Cricbuzz homepage {string}', async function (this: CustomWorld, url: string) {
  this.lastResponse = await NavigationActions.goto(this.page, url);
});

When('I navigate directly to {string}', async function (this: CustomWorld, url: string) {
  this.lastResponse = await NavigationActions.goto(this.page, url);
});

Then('the homepage title should contain {string}', async function (this: CustomWorld, expected: string) {
  const title = await ElementActions.getTitle(this.page);
  expect(title).toContain(expected);
});

Then('the page title should contain {string} case-insensitively', async function (this: CustomWorld, expected: string) {
  const title = await ElementActions.getTitle(this.page);
  expect(title.toLowerCase()).toContain(expected.toLowerCase());
});

When('I click the {string} link in the global header navigation', async function (this: CustomWorld, name: string) {
  await ElementActions.clickLink(this.page, name);
  await this.page.waitForLoadState('domcontentloaded');
});

When('I click the {string} link in the header ticker', async function (this: CustomWorld, name: string) {
  await ElementActions.clickLink(this.page, name);
  await this.page.waitForLoadState('domcontentloaded');
});

Then('the URL should be {string}', async function (this: CustomWorld, expectedUrl: string) {
  // 01's scenarios pass full, literal URLs (exact match). 05/07 reuse this same step text with
  // either a site-relative path ("/cricket-videos") or a "{matchId}/..." pattern checked against
  // a match ID a prior step recorded with this.remember('matchId', ...).
  if (/\{\w+\}|\.\.\./.test(expectedUrl)) {
    const placeholders: Record<string, string> = {};
    if (this.data.has('matchId')) placeholders.matchId = this.recall<string>('matchId');
    const regex = urlPatternToRegex(expectedUrl, placeholders);
    expect(this.page.url(), `expected URL to match pattern "${expectedUrl}"`).toMatch(regex);
    return;
  }
  expect(this.page.url().replace(/\/$/, '')).toBe(resolveMaybeRelative(expectedUrl).replace(/\/$/, ''));
});

Then('the URL should become {string}', async function (this: CustomWorld, expectedUrl: string) {
  expect(this.page.url().replace(/\/$/, '')).toBe(expectedUrl.replace(/\/$/, ''));
});

Then('the URL should contain {string}', async function (this: CustomWorld, fragment: string) {
  expect(this.page.url()).toContain(fragment);
});

Then(/^the "([^"]+)" heading should match \/(.+)\/i$/, async function (this: CustomWorld, _tag: string, pattern: string) {
  const headingText = await ElementActions.getHeadingText(this.page, 1);
  const regex = toRegExp(`/${pattern}/i`);
  expect(regex.test(headingText)).toBe(true);
});

Then('the {string} heading should be visible', async function (this: CustomWorld, _tag: string) {
  await expect(new LiveScoresPage(this.page).heading).toBeVisible();
});

Then('the {string}, {string} and {string} tabs should be visible', async function (this: CustomWorld, a: string, b: string, c: string) {
  const tabsNav = new LiveScoresPage(this.page).tabsNav;
  expect(await ElementActions.areAllLinksVisible(tabsNav, [a, b, c])).toBe(true);
});

Then('the HTTP response status should be {int}', async function (this: CustomWorld, status: number) {
  expect(this.lastResponse?.status()).toBe(status);
});

Then(
  'the sub-navigation should show {string}, {string}, {string}, {string} and {string}',
  // Named parameters, not ...names: cucumber validates a step function by its declared arity
  // (fn.length), which a rest parameter reports as 0, throwing at runtime despite dry-run binding.
  async function (this: CustomWorld, a: string, b: string, c: string, d: string, e: string) {
    const subNav = new LiveScoresPage(this.page).subNav;
    await expect(subNav).toBeVisible();
    expect(await ElementActions.areAllLinksVisible(subNav, [a, b, c, d, e])).toBe(true);
  }
);

Then(
  'the category chips {string}, {string}, {string}, {string} and {string} should be visible',
  async function (this: CustomWorld, a: string, b: string, c: string, d: string, e: string) {
    for (const name of [a, b, c, d, e]) {
      expect(await ElementActions.isTextVisible(this.page, name)).toBe(true);
    }
  }
);

Then(
  'at least one series header link matching {string} should be visible, or the text {string} should be visible',
  async function (this: CustomWorld, hrefPattern: string, emptyStateText: string) {
    const hasSeriesLink = await ElementActions.findLinkMatchingHref(this.page, hrefPattern);
    const hasEmptyState = await ElementActions.isTextVisible(this.page, emptyStateText);
    expect(hasSeriesLink || hasEmptyState).toBe(true);
  }
);

Then('no uncaught page error should block rendering', async function (this: CustomWorld) {
  expect(await ElementActions.hasNoUncaughtPageError(this.page)).toBe(true);
});

Then(
  'the header ticker {string} should be visible with match chips in the form {string}',
  async function (this: CustomWorld, tickerName: string, _chipForm: string) {
    const liveScoresPage = new LiveScoresPage(this.page);
    await expect(liveScoresPage.headerMatchesLink).toBeVisible();
    expect(tickerName).toBe('MATCHES');
    const chipTexts = await liveScoresPage.headerMatchChips.allTextContents();
    expect(chipTexts.length).toBeGreaterThan(0);
    expect(chipTexts.some((text) => /.+ vs .+ -.+/i.test(text))).toBe(true);
  }
);

Then('the {string} tab should be the current tab', async function (this: CustomWorld, tabName: string) {
  const suffix = TAB_PATH_SUFFIX[tabName];
  expect(suffix).toBeDefined();
  expect(this.page.url()).toBe(`${LIVE_SCORES_URL}${suffix}`);
});

When('I click the {string} sub-navigation link', async function (this: CustomWorld, name: string) {
  await ElementActions.clickLink(new LiveScoresPage(this.page).subNav, name);
  await this.page.waitForLoadState('domcontentloaded');
});

When('I click the {string} tab', async function (this: CustomWorld, name: string) {
  await ElementActions.clickLink(new LiveScoresPage(this.page).tabsNav, name);
  await this.page.waitForLoadState('domcontentloaded');
});

When('I press the browser Back button', async function (this: CustomWorld) {
  await NavigationActions.goBack(this.page);
});

When('I press the browser Forward button', async function (this: CustomWorld) {
  await NavigationActions.goForward(this.page);
});

Then('Recent match cards should be rendered', async function (this: CustomWorld) {
  const cards = new LiveScoresPage(this.page).matchCardLinks();
  expect(await cards.count()).toBeGreaterThan(0);
  await expect(cards.first()).toBeVisible();
});
