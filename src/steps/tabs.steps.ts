// spec: specs/features/02-live-scores-tabs.feature
// plan: specs/cricbuzz-live-scores.plan.md (TC06-TC10)
//
// Steps already bound in navigation.steps.ts and intentionally NOT redefined here:
//   'I am on {string}', 'I click the {string} tab', 'the URL should be {string}',
//   /^the "([^"]+)" heading should match \/(.+)\/i$/
import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import type { Page } from 'playwright';
import { ElementActions, NavigationActions } from '../core/playwright';
import { LiveScoresPage } from '../pages/LiveScoresPage';
import type { CustomWorld } from '../support/world';

const LIVE_SCORES_URL = 'https://www.cricbuzz.com/cricket-match/live-scores';

const TAB_PATH_SUFFIX: Record<string, string> = {
  Live: '',
  Recent: '/recent-matches',
  Upcoming: '/upcoming-matches',
};

/** Parses a plan-note-style "/pattern/flags" string into a real RegExp (local copy; not exported by navigation.steps.ts). */
function toRegExp(slashPattern: string): RegExp {
  const match = /^\/(.*)\/([a-z]*)$/.exec(slashPattern);
  if (!match) {
    throw new Error(`Expected a "/pattern/flags" string, got: ${slashPattern}`);
  }
  const [, source, flags] = match;
  return new RegExp(source, flags);
}

function normalizeUrl(url: string): string {
  return url.replace(/\/$/, '');
}

interface MatchCard {
  /** Full rendered text of the card's main link (header line, teams, scores, status/time). */
  text: string;
  /** Last line of the card: result / live status on Live & Recent, start day + time on Upcoming. */
  status: string;
  teams: { name: string; score: string }[];
  /** Action link labels below the card, e.g. "Live Score", "Scorecard", "Full Commentary", "News". */
  actions: string[];
}

/**
 * A "match card" is a main link to /live-cricket-scores/... whose immediately following sibling holds the
 * card's action links (always including a /cricket-match-news/... "News" link). This excludes the header
 * ticker chips and the duplicate "Live Score" action links that LiveScoresPage.matchCardLinks() also matches.
 * Verified live on Live (20 cards), Recent (163) and Upcoming (8) on 2026-12-21.
 */
async function readVisibleMatchCards(page: Page): Promise<MatchCard[]> {
  await expect(page.locator('a[href^="/cricket-match-news/"]').first()).toBeAttached();
  // No named helper (not even a `const clean = ...`) inside this callback: Playwright serialises
  // the callback's source text to run it in the page, and tsx/esbuild's "keep names" transform
  // rewrites any named function/const-arrow in this file into `__name(fn, "fn")`, calling a
  // helper that doesn't exist in that serialised, standalone copy ("__name is not defined").
  return new LiveScoresPage(page).matchCardLinks().evaluateAll((links) =>
    links
      .filter((link) => {
        const actionBar = link.nextElementSibling;
        const isVisible = (link as HTMLElement).offsetWidth > 0 || (link as HTMLElement).offsetHeight > 0;
        return isVisible && !!actionBar?.querySelector('a[href^="/cricket-match-news/"]');
      })
      .map((link) => {
        // .innerText (not .textContent): the site renders a hidden responsive duplicate (e.g. a
        // short code alongside the full name) for some fields, and .textContent concatenates both
        // regardless of which is actually visible, while .innerText respects layout/visibility.
        const teamsContainer = link.children[1];
        const teams = Array.from(teamsContainer?.children ?? []).map((row) => ({
          name: ((row.firstElementChild as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim(),
          score:
            row.children.length > 1
              ? ((row.lastElementChild as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim()
              : '',
        }));
        const actions = Array.from(link.nextElementSibling?.querySelectorAll('a') ?? []).map((a) =>
          ((a as HTMLElement).innerText ?? '')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\|$/, '')
            .trim()
        );
        return {
          text: ((link as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim(),
          status: ((link.lastElementChild as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim(),
          teams,
          actions,
        };
      })
  );
}

async function readVisibleMatchCardsNonEmpty(page: Page): Promise<MatchCard[]> {
  const cards = await readVisibleMatchCards(page);
  expect(cards.length, 'expected at least one visible match card').toBeGreaterThan(0);
  return cards;
}

const RESULT_STATUS = /won by|drawn|tied|No result|abandoned/i;
const IN_PROGRESS_STATUS = /opt to (bat|bowl)|need|trail|lead|require|Day \d|Stumps|Innings Break|CRR/i;
/** Incomplete overs, e.g. "70-5 (8.2)" in a limited-overs innings that has no result yet. */
const INCOMPLETE_OVERS = /\(\d+\.[1-5]\)/;
const HAS_DIGITS = /\d/;

function classifyCard(card: MatchCard): string {
  const hasAnyScore = card.teams.some((team) => HAS_DIGITS.test(team.score));
  if (RESULT_STATUS.test(card.status)) return 'result';
  if (IN_PROGRESS_STATUS.test(card.status) || INCOMPLETE_OVERS.test(card.text) || hasAnyScore) return 'in-progress';
  if (!hasAnyScore) return 'upcoming-only';
  return 'unclassified';
}

// ---------- Background ----------

Given('I am a guest user with a fresh browser session', async function (this: CustomWorld) {
  // In TC10 this runs again after the Background already loaded the site, so clear rather than assert.
  await this.page.context().clearCookies();
  expect(await this.page.context().cookies()).toHaveLength(0);
});

// ---------- TC06 / TC07 ----------

When('I click the {string} tab link', async function (this: CustomWorld, name: string) {
  const suffix = TAB_PATH_SUFFIX[name];
  expect(suffix, `unknown tab "${name}"`).toBeDefined();
  await ElementActions.clickLink(new LiveScoresPage(this.page).tabsNav, name);
  await expect(this.page).toHaveURL(`${LIVE_SCORES_URL}${suffix}`);
});

Then('the page title should contain {string}', async function (this: CustomWorld, expected: string) {
  const title = await ElementActions.getTitle(this.page);
  expect(title).toContain(expected);
});

Then(
  'every visible match card should show two team names with a score for both teams',
  async function (this: CustomWorld) {
    const cards = await readVisibleMatchCardsNonEmpty(this.page);
    for (const card of cards) {
      expect(card.teams, `card "${card.text}"`).toHaveLength(2);
      for (const team of card.teams) {
        expect(team.name, `team name on card "${card.text}"`).not.toBe('');
      }
      // Live site: abandoned / no-result matches (e.g. "Match abandoned due to rain") legitimately have no score.
      if (/abandoned|No result/i.test(card.status)) continue;
      for (const team of card.teams) {
        expect(HAS_DIGITS.test(team.score), `score for "${team.name}" on card "${card.text}"`).toBe(true);
      }
    }
  }
);

Then(/^every visible match card's status line should match \/(.+)\/i$/, async function (this: CustomWorld, pattern: string) {
  const regex = toRegExp(`/${pattern}/i`);
  const cards = await readVisibleMatchCardsNonEmpty(this.page);
  const offending = cards.filter((card) => !regex.test(card.status)).map((card) => card.status);
  expect(offending, `status lines not matching ${regex}`).toEqual([]);
});

Then(
  'every visible match card should show the links {string}, {string}, {string} and {string}',
  // Cucumber validates step functions by declared arity (fn.length), which a rest parameter
  // reports as 0; it must be named parameters, not ...names, or this throws at runtime despite
  // looking bound in a dry-run.
  async function (this: CustomWorld, a: string, b: string, c: string, d: string) {
    const cards = await readVisibleMatchCardsNonEmpty(this.page);
    for (const card of cards) {
      expect(card.actions, `action links on card "${card.text}"`).toEqual(expect.arrayContaining([a, b, c, d]));
    }
  }
);

Then(
  /^every visible match card should show two team names with no score matching \/(.+)\/$/,
  async function (this: CustomWorld, pattern: string) {
    const regex = toRegExp(`/${pattern}/`);
    const cards = await readVisibleMatchCardsNonEmpty(this.page);
    for (const card of cards) {
      expect(card.teams, `card "${card.text}"`).toHaveLength(2);
      for (const team of card.teams) {
        expect(team.name, `team name on card "${card.text}"`).not.toBe('');
      }
      expect(regex.test(card.text), `card "${card.text}" should not match ${regex}`).toBe(false);
    }
  }
);

Then(
  'every visible match card should show a start time with both a {string} and a {string} representation',
  async function (this: CustomWorld, first: string, second: string) {
    const cards = await readVisibleMatchCardsNonEmpty(this.page);
    for (const card of cards) {
      expect(card.text, `card start time`).toContain(first);
      expect(card.text, `card start time`).toContain(second);
    }
  }
);

Then(
  "every visible match card's action links should be {string} and {string} only",
  async function (this: CustomWorld, first: string, second: string) {
    const cards = await readVisibleMatchCardsNonEmpty(this.page);
    for (const card of cards) {
      expect([...card.actions].sort(), `action links on card "${card.text}"`).toEqual([first, second].sort());
    }
  }
);

Then('no {string} link should be present on the Upcoming tab', async function (this: CustomWorld, name: string) {
  expect(this.page.url()).toBe(`${LIVE_SCORES_URL}${TAB_PATH_SUFFIX.Upcoming}`);
  await expect(this.page.getByRole('link', { name })).toHaveCount(0);
});

// ---------- TC08 ----------

When('I record the visible match card count as {string}', async function (this: CustomWorld, key: string) {
  const cards = await readVisibleMatchCardsNonEmpty(this.page);
  this.remember(key, cards.length);
});

Then(
  'the visible match card count should equal {string}, allowing a difference of {int} if a match changed state during the run',
  async function (this: CustomWorld, key: string, tolerance: number) {
    const expected = this.recall<number>(key);
    const cards = await readVisibleMatchCardsNonEmpty(this.page);
    expect(Math.abs(cards.length - expected), `count now ${cards.length}, recorded ${expected}`).toBeLessThanOrEqual(tolerance);
  }
);

Then(
  'the {string} category chip should be active with class {string}',
  async function (this: CustomWorld, name: string, className: string) {
    // categoryChip('All') also matches a separate <button>All</button>; the category chip itself is a <div>.
    const chip = new LiveScoresPage(this.page).categoryChip(name).and(this.page.locator('div'));
    await expect(chip).toBeVisible();
    await expect(chip).toHaveClass(new RegExp(`(^|\\s)${className}(\\s|$)`));
  }
);

// ---------- TC09 ----------

When(
  'I classify every visible match card by its status line into {string}, {string} or {string}',
  async function (this: CustomWorld, _inProgress: string, _result: string, _upcomingOnly: string) {
    const cards = await readVisibleMatchCardsNonEmpty(this.page);
    const classified = cards.map((card) => ({ status: card.status, partition: classifyCard(card) }));
    this.remember('classifiedCards', classified);
  }
);

Then('no card should be classified as {string}', async function (this: CustomWorld, partition: string) {
  const classified = this.recall<{ status: string; partition: string }[]>('classifiedCards');
  const offending = classified.filter((c) => c.partition === partition).map((c) => c.status);
  expect(offending, `cards classified as "${partition}"`).toEqual([]);
});

Then(
  'every card should be classified as either {string} or {string}',
  async function (this: CustomWorld, a: string, b: string) {
    const classified = this.recall<{ status: string; partition: string }[]>('classifiedCards');
    expect(classified.length).toBeGreaterThan(0);
    const offending = classified.filter((c) => c.partition !== a && c.partition !== b);
    expect(offending, `cards classified outside "${a}" / "${b}"`).toEqual([]);
  }
);

// ---------- TC10 ----------

When('I navigate to {string}', async function (this: CustomWorld, url: string) {
  this.lastResponse = await NavigationActions.goto(this.page, url);
});

Then('no unhandled server error page should be shown', async function (this: CustomWorld) {
  expect(this.lastResponse, 'expected a navigation response').not.toBeNull();
  expect(this.lastResponse!.status()).toBeLessThan(500);
  expect(await ElementActions.hasNoUncaughtPageError(this.page)).toBe(true);
});

Then('the final URL should be {string}', async function (this: CustomWorld, expectedUrl: string) {
  expect(normalizeUrl(NavigationActions.currentUrl(this.page))).toBe(normalizeUrl(expectedUrl));
});
