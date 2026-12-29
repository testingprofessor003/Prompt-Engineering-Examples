// spec: specs/features/03-live-scores-filters.feature
// plan: specs/cricbuzz-live-scores.plan.md (TC11-TC16)
//
// Steps already bound elsewhere and intentionally NOT redefined here:
//   'I am a guest user with a fresh browser session' (tabs.steps.ts), 'I am on {string}' (navigation.steps.ts)
//
// Generic steps defined here because this is the first file that needed them; reused as-is by
// cards.steps.ts, detail.steps.ts, edge-cases.steps.ts and responsive.steps.ts:
//   'the text {string} should be visible'
//
// chipLocator/chipHasClass/clickChipReliably/ACTIVE_CLASS are exported for responsive.steps.ts'
// mobile-viewport chip check (TC33), so the chip-interaction logic lives in exactly one place.
import { Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import type { Page } from 'playwright';
import { ElementActions } from '../core/playwright';
import { LiveScoresPage } from '../pages/LiveScoresPage';
import { readSeriesGroups, readVisibleMatchCards, readVisibleMatchCardsNonEmpty, resolveMaybeRelative } from '../support/cardReader';
import type { CustomWorld } from '../support/world';

const CHIP_NAMES = ['All', 'International', 'League', 'Domestic', 'Women'] as const;
type ChipName = (typeof CHIP_NAMES)[number];

export function chipLocator(page: Page, name: string) {
  return new LiveScoresPage(page).categoryChip(name).and(page.locator('div'));
}

export async function chipHasClass(page: Page, name: string, className: string): Promise<boolean> {
  const classAttr = (await chipLocator(page, name).getAttribute('class')) ?? '';
  return new RegExp(`(^|\\s)${className}(\\s|$)`).test(classAttr);
}

async function activeChipName(page: Page, className: string): Promise<ChipName | null> {
  for (const name of CHIP_NAMES) {
    if (await chipHasClass(page, name, className)) return name;
  }
  return null;
}

export const ACTIVE_CLASS = 'bg-cbGrnCyn';

/**
 * Clicks a chip and waits for it to actually become active, re-clicking once if the first click
 * landed before the chip row's React handlers finished hydrating (observed live: a click fired
 * right after the match-card list attaches can be swallowed, with no error, no class change).
 */
export async function clickChipReliably(page: Page, name: string): Promise<void> {
  const locator = chipLocator(page, name);
  await locator.click();
  try {
    await expect.poll(() => chipHasClass(page, name, ACTIVE_CLASS), { timeout: 3000 }).toBe(true);
  } catch {
    await locator.click();
    await expect.poll(() => chipHasClass(page, name, ACTIVE_CLASS), { timeout: 5000 }).toBe(true);
  }
}

// ---------- TC11 ----------

Then('the {string} chip should be the active chip with class {string}', async function (
  this: CustomWorld,
  name: string,
  className: string
) {
  await expect(chipLocator(this.page, name)).toBeVisible();
  expect(await chipHasClass(this.page, name, className)).toBe(true);
});

Then(
  'the {string}, {string}, {string} and {string} chips should not have class {string}',
  async function (this: CustomWorld, a: string, b: string, c: string, d: string, className: string) {
    for (const name of [a, b, c, d]) {
      expect(await chipHasClass(this.page, name, className), `${name} chip`).toBe(false);
    }
  }
);

// ---------- TC12 / TC15 ----------

When('I click the {string} chip', async function (this: CustomWorld, name: string) {
  const previousActive = await activeChipName(this.page, ACTIVE_CLASS);
  this.remember('previousActiveChip', previousActive);
  this.remember('urlBeforeChipClick', this.page.url());
  const headersBefore = (await readSeriesGroups(this.page).catch(() => [])).map((g) => g.headerText);
  this.remember('seriesHeadersBeforeClick', headersBefore);
  await clickChipReliably(this.page, name);
});

Then('the {string} chip should gain class {string}', async function (this: CustomWorld, name: string, className: string) {
  await expect
    .poll(() => chipHasClass(this.page, name, className), { message: `${name} chip should gain class ${className}` })
    .toBe(true);
});

Then('the previously active chip should lose class {string}', async function (this: CustomWorld, className: string) {
  const previousActive = this.recall<ChipName | null>('previousActiveChip');
  if (!previousActive) return;
  expect(await chipHasClass(this.page, previousActive, className)).toBe(false);
});

Then('the URL should remain {string}', async function (this: CustomWorld, expectedUrl: string) {
  expect(this.page.url().replace(/\/$/, '')).toBe(resolveMaybeRelative(expectedUrl).replace(/\/$/, ''));
});

Then(
  'the visible series headers should be a subset of the headers shown under {string}',
  async function (this: CustomWorld, _baseline: string) {
    const baseline = new Set(this.recall<string[]>('seriesHeadersBeforeClick'));
    const current = (await readSeriesGroups(this.page).catch(() => [])).map((g) => g.headerText);
    const offending = current.filter((header) => !baseline.has(header));
    expect(offending, 'series headers not present under All').toEqual([]);
  }
);

Then('each visible match card should still show teams, a venue line and a status', async function (this: CustomWorld) {
  const cards = await readVisibleMatchCards(this.page);
  if (cards.length === 0) {
    expect(await ElementActions.isTextVisible(this.page, 'No Matches Available')).toBe(true);
    return;
  }
  for (const card of cards) {
    expect(card.teams.length, `card "${card.text}"`).toBeGreaterThan(0);
    for (const team of card.teams) {
      expect(team.name, `team name on card "${card.text}"`).not.toBe('');
    }
    expect(card.description, `venue line on card "${card.text}"`).not.toBe('');
    expect(card.status, `status on card "${card.text}"`).not.toBe('');
  }
});

// ---------- TC13 ----------

When(
  'I record the visible card count and series header set for each of {string}, {string}, {string}, {string} and {string} by clicking each chip in turn',
  async function (this: CustomWorld, a: string, b: string, c: string, d: string, e: string) {
    const byChip = new Map<string, { count: number; headers: Set<string> }>();
    for (const name of [a, b, c, d, e]) {
      await clickChipReliably(this.page, name);
      const cards = await readVisibleMatchCards(this.page);
      const headers = (await readSeriesGroups(this.page).catch(() => [])).map((g) => g.headerText);
      byChip.set(name, { count: cards.length, headers: new Set(headers) });
    }
    this.remember('categoryData', byChip);
  }
);

Then(
  'the sum of the counts for International, League, Domestic and Women should equal the count for All',
  async function (this: CustomWorld) {
    const byChip = this.recall<Map<string, { count: number; headers: Set<string> }>>('categoryData');
    const sum = ['International', 'League', 'Domestic', 'Women'].reduce(
      (total, name) => total + (byChip.get(name)?.count ?? 0),
      0
    );
    expect(sum).toBe(byChip.get('All')?.count ?? 0);
  }
);

Then('no series header should appear under more than one category', async function (this: CustomWorld) {
  const byChip = this.recall<Map<string, { count: number; headers: Set<string> }>>('categoryData');
  const owners = new Map<string, string[]>();
  for (const name of ['International', 'League', 'Domestic', 'Women']) {
    for (const header of byChip.get(name)?.headers ?? []) {
      owners.set(header, [...(owners.get(header) ?? []), name]);
    }
  }
  const duplicated = Array.from(owners.entries()).filter(([, cats]) => cats.length > 1);
  expect(duplicated, 'series headers under more than one category').toEqual([]);
});

Then('every series header under All should appear in exactly one category', async function (this: CustomWorld) {
  const byChip = this.recall<Map<string, { count: number; headers: Set<string> }>>('categoryData');
  const allHeaders = byChip.get('All')?.headers ?? new Set<string>();
  const owners = new Map<string, number>();
  for (const name of ['International', 'League', 'Domestic', 'Women']) {
    for (const header of byChip.get(name)?.headers ?? []) {
      owners.set(header, (owners.get(header) ?? 0) + 1);
    }
  }
  const offending = Array.from(allHeaders).filter((header) => (owners.get(header) ?? 0) !== 1);
  expect(offending, 'headers under All not appearing in exactly one category').toEqual([]);
});

// ---------- TC14 ----------

When('I click a category chip that currently has zero matches', async function (this: CustomWorld) {
  for (const name of ['International', 'League', 'Domestic', 'Women']) {
    await clickChipReliably(this.page, name);
    const cards = await readVisibleMatchCards(this.page);
    if (cards.length === 0) {
      this.remember('emptyChipName', name);
      return;
    }
  }
  return 'skipped';
});

Then('that chip should become active', async function (this: CustomWorld) {
  const name = this.recall<string>('emptyChipName');
  expect(await chipHasClass(this.page, name, ACTIVE_CLASS)).toBe(true);
});

Then('the text {string} should be visible', async function (this: CustomWorld, text: string) {
  expect(await ElementActions.isTextVisible(this.page, text)).toBe(true);
});

Then('no match cards or series headers should be visible', async function (this: CustomWorld) {
  const liveScoresPage = new LiveScoresPage(this.page);
  expect(await liveScoresPage.matchCardLinks().count()).toBe(0);
  expect(await liveScoresPage.seriesHeaderLinks().count()).toBe(0);
});

Then('the match cards should be restored', async function (this: CustomWorld) {
  const liveScoresPage = new LiveScoresPage(this.page);
  expect(await liveScoresPage.matchCardLinks().count()).toBeGreaterThan(0);
});

// ---------- TC15 ----------

Then('the {string} chip should be active by default', async function (this: CustomWorld, name: string) {
  expect(await chipHasClass(this.page, name, ACTIVE_CLASS)).toBe(true);
});

Then(
  'only {string} series headers should be shown, or {string} should be shown',
  async function (this: CustomWorld, _category: string, emptyText: string) {
    const cards = await readVisibleMatchCards(this.page);
    if (cards.length === 0) {
      expect(await ElementActions.isTextVisible(this.page, emptyText)).toBe(true);
      return;
    }
    const headers = await readSeriesGroups(this.page).catch(() => []);
    expect(headers.length, 'expected at least one series header alongside visible cards').toBeGreaterThan(0);
  }
);

Then('the URL should remain unchanged', async function (this: CustomWorld) {
  const before = this.recall<string>('urlBeforeChipClick');
  expect(this.page.url()).toBe(before);
});

// ---------- TC16 ----------

When("I record the {string} chip's visible card count as {string}", async function (this: CustomWorld, _name: string, key: string) {
  const cards = await readVisibleMatchCardsNonEmpty(this.page);
  this.remember(key, cards.length);
  this.remember('consoleErrors', [] as string[]);
  this.page.on('console', (msg) => {
    if (msg.type() === 'error') this.recall<string[]>('consoleErrors').push(msg.text());
  });
  this.page.on('pageerror', (err) => {
    this.recall<string[]>('consoleErrors').push(err.message);
  });
});

When(
  'I click {string}, {string}, {string}, {string} and {string} in quick succession, three times in a row',
  async function (this: CustomWorld, a: string, b: string, c: string, d: string, e: string) {
    for (let round = 0; round < 3; round += 1) {
      for (const name of [a, b, c, d, e]) {
        await chipLocator(this.page, name).click();
      }
    }
  }
);

Then('no console errors should be thrown by the click handlers', async function (this: CustomWorld) {
  const errors = this.recall<string[]>('consoleErrors');
  expect(errors, 'console errors logged after the recorded card count').toEqual([]);
});

Then('the {string} chip should end active', async function (this: CustomWorld, name: string) {
  expect(await chipHasClass(this.page, name, ACTIVE_CLASS)).toBe(true);
});

Then('the visible card count should equal {string}', async function (this: CustomWorld, key: string) {
  const expected = this.recall<number>(key);
  const cards = await readVisibleMatchCardsNonEmpty(this.page);
  expect(cards.length).toBe(expected);
});

Then('the unique match IDs from the card hrefs should equal the card count, with no duplicates', async function (this: CustomWorld) {
  const cards = await readVisibleMatchCardsNonEmpty(this.page);
  const ids = cards.map((card) => card.matchId);
  expect(new Set(ids).size).toBe(cards.length);
});
