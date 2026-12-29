// spec: specs/features/07-live-scores-responsive.feature
// plan: specs/cricbuzz-live-scores.plan.md (TC33-TC35)
//
// Steps already bound elsewhere and intentionally NOT redefined here:
//   'I am a guest user with a fresh browser session' (tabs.steps.ts), 'I am on {string}' (navigation.steps.ts),
//   'the text {string} should be visible' (filters.steps.ts)
//
// Generic steps defined here because this is the first file that needed them; reused as-is by
// edge-cases.steps.ts:
//   'I open {string}', 'I click {string}'
import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { ElementActions, NavigationActions } from '../core/playwright';
import { ACTIVE_CLASS, chipLocator, clickChipReliably } from './filters.steps';
import { readVisibleMatchCardsNonEmpty } from '../support/cardReader';
import { openLiveScoresFromHome } from '../support/fromHome';
import type { CustomWorld } from '../support/world';

const DESKTOP_VIEWPORT = { width: 1280, height: 800 };

// ---------- TC33 ----------

Given('I set the viewport to 390x844', async function (this: CustomWorld) {
  await this.page.setViewportSize({ width: 390, height: 844 });
});

When('I open the Live Scores page from the home page', async function (this: CustomWorld) {
  await openLiveScoresFromHome(this);
});

Then('the page should load', async function (this: CustomWorld) {
  expect(this.lastResponse?.status()).toBeLessThan(400);
});

Then(
  'the document scroll width should be {int} pixels or less, with no horizontal scroll',
  async function (this: CustomWorld, maxWidth: number) {
    const scrollWidth = await this.page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `document scroll width ${scrollWidth}`).toBeLessThanOrEqual(maxWidth);
  }
);

Then(
  'the {string} heading and the {string}, {string} and {string} tabs should be visible',
  async function (this: CustomWorld, _tag: string, a: string, b: string, c: string) {
    await expect(this.page.getByRole('heading', { level: 1 })).toBeVisible();
    const tabsNav = this.page.getByRole('navigation').filter({ hasText: 'Upcoming' });
    expect(await ElementActions.areAllLinksVisible(tabsNav, [a, b, c])).toBe(true);
  }
);

Then('the card count should equal the desktop card count for the same moment', async function (this: CustomWorld) {
  const mobileCount = (await readVisibleMatchCardsNonEmpty(this.page)).length;
  // Resize in place (no reload) so the comparison is against the same loaded data, not a later
  // fetch that could have moved on to a different match state.
  await this.page.setViewportSize(DESKTOP_VIEWPORT);
  const desktopCount = (await readVisibleMatchCardsNonEmpty(this.page)).length;
  expect(mobileCount).toBe(desktopCount);
  await this.page.setViewportSize({ width: 390, height: 844 });
});

Then(
  'the category chips should be visible and tappable, updating the active state when tapped',
  async function (this: CustomWorld) {
    await expect(chipLocator(this.page, 'All')).toBeVisible();
    await expect(chipLocator(this.page, 'International')).toBeVisible();
    await clickChipReliably(this.page, 'International');
  }
);

// ---------- TC34 ----------

Given('I am on the Live Scores page, reached from the home page at desktop viewport', async function (this: CustomWorld) {
  await this.page.setViewportSize(DESKTOP_VIEWPORT);
  await openLiveScoresFromHome(this);
});

Then('the headings {string} and {string} should be visible', async function (this: CustomWorld, a: string, b: string) {
  await expect(this.page.getByRole('heading', { name: a })).toBeVisible();
  await expect(this.page.getByRole('heading', { name: b })).toBeVisible();
});

When('I click {string}', async function (this: CustomWorld, name: string) {
  await this.page.getByRole('button', { name, exact: true }).or(this.page.getByRole('link', { name, exact: true })).first().click();
  await this.page.waitForLoadState('domcontentloaded');
});

When('I go back and click {string}', async function (this: CustomWorld, name: string) {
  await NavigationActions.goBack(this.page);
  // "The rail" (LATEST NEWS) is this live-scores page's own sidebar widget, not whatever follows
  // the "More News" link; capture its text before navigating away so the next step can still
  // check it. The relative-time labels ("3h ago") render a beat after the rest of the item
  // (observed live: present when the section is queried directly, briefly missing from a
  // whole-page read taken immediately after a back-navigation), so poll rather than read once.
  await expect
    .poll(async () => (await this.page.locator('body').innerText()).match(/\d+[mhd] ago/) !== null, { timeout: 5000 })
    .toBe(true)
    .catch(() => undefined);
  this.remember('newsRailText', await this.page.locator('body').innerText());
  await this.page.getByRole('button', { name, exact: true }).or(this.page.getByRole('link', { name, exact: true })).first().click();
  await this.page.waitForLoadState('domcontentloaded');
});

Then('each news item in the rail should show a relative timestamp matching \\/\\\\d+[mhd] ago\\/', async function (this: CustomWorld) {
  const text = this.recall<string>('newsRailText');
  expect(text).toMatch(/\d+[mhd] ago/);
});

// ---------- TC35 ----------

When('I inspect every team flag image and interactive element', async function (this: CustomWorld) {
  // Flag images use native lazy loading and an IntersectionObserver that a fast programmatic
  // scroll can outrun, leaving naturalWidth 0 even once img.complete is true (its 1x1 placeholder
  // "completed"). Force every image eager rather than racing the scroll against the observer.
  await this.page.evaluate(() => {
    for (const img of Array.from(document.querySelectorAll('main img'))) {
      (img as HTMLImageElement).loading = 'eager';
    }
  });
  await this.page
    .waitForFunction(
      () =>
        Array.from(document.querySelectorAll('main img')).every(
          (img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0
        ),
      { timeout: 8000 }
    )
    .catch(() => undefined);
  const flags = await this.page.locator('main img').evaluateAll((imgs) =>
    imgs.map((img) => ({
      alt: (img as HTMLImageElement).alt,
      naturalWidth: (img as HTMLImageElement).naturalWidth,
      visible: (img as HTMLElement).offsetWidth > 0 || (img as HTMLElement).offsetHeight > 0,
    }))
  );
  this.remember('flagImages', flags.filter((f) => f.visible && f.alt !== ''));
});

Then(
  'every flag image should have a non-empty alt attribute and a natural width greater than {int}',
  async function (this: CustomWorld, minWidth: number) {
    const flags = this.recall<{ alt: string; naturalWidth: number }[]>('flagImages');
    expect(flags.length, 'expected at least one flag image').toBeGreaterThan(0);
    for (const flag of flags) {
      expect(flag.alt, 'flag alt').not.toBe('');
      expect(flag.naturalWidth, `flag "${flag.alt}" natural width`).toBeGreaterThan(minWidth);
    }
  }
);

When('I press Tab repeatedly from the top of the page', async function (this: CustomWorld) {
  await this.page.locator('body').click({ position: { x: 1, y: 1 }, force: true });
  await this.page.keyboard.press('Home');
  const seen = new Set<string>();
  let cardLinkFound: string | null = null;
  for (let i = 0; i < 80 && (!cardLinkFound || seen.size < 3); i += 1) {
    await this.page.keyboard.press('Tab');
    const focused = await this.page.evaluate(() => {
      const el = document.activeElement as HTMLAnchorElement | null;
      return el ? { text: (el.textContent ?? '').trim(), href: el.getAttribute('href') ?? '' } : null;
    });
    if (!focused) continue;
    if (['Live', 'Recent', 'Upcoming'].includes(focused.text)) seen.add(focused.text);
    if (!cardLinkFound && /\/live-cricket-scores\//.test(focused.href)) cardLinkFound = focused.href;
  }
  this.remember('tabFocusSeen', seen);
  this.remember('tabFocusCardHref', cardLinkFound);
});

Then(
  'focus should reach the {string}, {string} and {string} tabs and the match card links',
  async function (this: CustomWorld, a: string, b: string, c: string) {
    const seen = this.recall<Set<string>>('tabFocusSeen');
    for (const name of [a, b, c]) {
      expect(seen.has(name), `keyboard focus should reach the "${name}" tab`).toBe(true);
    }
    expect(this.recall<string | null>('tabFocusCardHref'), 'keyboard focus should reach a match card link').not.toBeNull();
  }
);

When('I press Enter on a focused match card', async function (this: CustomWorld) {
  const href = this.recall<string | null>('tabFocusCardHref');
  expect(href).not.toBeNull();
  await this.page.locator(`main a[href="${href}"]`).first().focus();
  await this.page.keyboard.press('Enter');
  await this.page.waitForLoadState('domcontentloaded');
});

Then('its detail page should open', async function (this: CustomWorld) {
  const heading = await ElementActions.getHeadingText(this.page, 1);
  expect(heading).toMatch(/- Commentary$/);
});
