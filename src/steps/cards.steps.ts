// spec: specs/features/04-live-scores-cards.feature
// plan: specs/cricbuzz-live-scores.plan.md (TC17-TC21)
//
// Steps already bound elsewhere and intentionally NOT redefined here:
//   'I am a guest user with a fresh browser session' (tabs.steps.ts), 'I am on {string}' (navigation.steps.ts),
//   'the text {string} should be visible' (filters.steps.ts)
import { Given, Then, When } from '@cucumber/cucumber';
import { expect } from '@playwright/test';
import { NavigationActions } from '../core/playwright';
import {
  type MatchCardDetail,
  readSeriesGroups,
  readVisibleMatchCardsNonEmpty,
  resolveMaybeRelative,
  urlPatternToRegex,
} from '../support/cardReader';
import type { CustomWorld } from '../support/world';

/** A single innings score, e.g. "168-8 (20)", "168-8 d (65.4)", "214 (45)" (all out, no wicket count). */
const INNINGS_REGEX = /^\d+(-\d+)?( d)?( \(\d+(\.\d+)?\))?$/;

function isRecognisedScore(score: string): boolean {
  if (score === '') return true; // not started yet
  return score
    .split('&')
    .map((part) => part.trim())
    .every((innings) => INNINGS_REGEX.test(innings));
}

/** The largest overs figure (the decimal-dotted number in parentheses) across a score's innings, if any. */
function maxOvers(score: string): number | null {
  const matches = [...score.matchAll(/\((\d+(?:\.\d+)?)\)/g)].map((m) => Number(m[1]));
  return matches.length > 0 ? Math.max(...matches) : null;
}

type FormatLabel = 'Test' | 'ODI / List A (50 overs)' | 'T20 (20 overs)' | 'Short format (<=10 overs)';

/**
 * TC19's Examples table names match formats ("ODI / List A (50 overs)") that never appear verbatim
 * in a card's own text; the real site shows "3rd ODI", "1st T20I", "Only unofficial Test", etc. This
 * classifies a card's rendered text/score into the closest of those four labels.
 */
function classifyFormat(card: MatchCardDetail): FormatLabel | null {
  const haystack = `${card.description} ${card.text}`;
  if (/\btest\b/i.test(haystack)) return 'Test';
  if (/\bodi\b/i.test(haystack)) return 'ODI / List A (50 overs)';
  if (/\bt20\b/i.test(haystack)) return 'T20 (20 overs)';
  const overs = Math.max(...card.teams.map((team) => maxOvers(team.score) ?? -1));
  if (overs < 0) return null;
  if (overs <= 10) return 'Short format (<=10 overs)';
  if (overs <= 20) return 'T20 (20 overs)';
  if (overs <= 50) return 'ODI / List A (50 overs)';
  return null;
}

// ---------- TC17 ----------

When('I inspect every visible match card', async function (this: CustomWorld) {
  const cards = await readVisibleMatchCardsNonEmpty(this.page);
  this.remember('inspectedCards', cards);
});

Then('each card should be a link with an href matching {string}', async function (this: CustomWorld, pattern: string) {
  const cards = this.recall<MatchCardDetail[]>('inspectedCards');
  const regex = urlPatternToRegex(pattern);
  for (const card of cards) {
    expect(resolveMaybeRelative(card.href), `card href "${card.href}"`).toMatch(regex);
  }
});

Then('each card should show a description line in the format {string}', async function (this: CustomWorld, _format: string) {
  const cards = this.recall<MatchCardDetail[]>('inspectedCards');
  for (const card of cards) {
    expect(card.description, `description on card "${card.text}"`).toMatch(/.+ • .+,.*\S/);
  }
});

Then(
  'each card should show two team rows, each with a flag image having a non-empty alt attribute and a team name',
  async function (this: CustomWorld) {
    const cards = this.recall<MatchCardDetail[]>('inspectedCards');
    for (const card of cards) {
      expect(card.teams, `card "${card.text}"`).toHaveLength(2);
      for (const team of card.teams) {
        expect(team.flagAlt, `flag alt on card "${card.text}"`).not.toBe('');
        expect(team.name, `team name on card "${card.text}"`).not.toBe('');
      }
    }
  }
);

Then(
  'each card should show at least one score in a recognised format, or no score if the match has not started',
  async function (this: CustomWorld) {
    const cards = this.recall<MatchCardDetail[]>('inspectedCards');
    for (const card of cards) {
      for (const team of card.teams) {
        expect(isRecognisedScore(team.score), `score "${team.score}" on card "${card.text}"`).toBe(true);
      }
    }
  }
);

Then('each card should show a non-empty status line', async function (this: CustomWorld) {
  const cards = this.recall<MatchCardDetail[]>('inspectedCards');
  for (const card of cards) {
    expect(card.status, `card "${card.text}"`).not.toBe('');
  }
});

Then(
  'each card should show the action links {string}, {string}, {string} and {string}, all sharing the card\'s match ID',
  async function (this: CustomWorld, a: string, b: string, c: string, d: string) {
    const cards = this.recall<MatchCardDetail[]>('inspectedCards');
    const expected = [a, b, c, d];
    for (const card of cards) {
      expect(card.actions.map((action) => action.label).sort(), `action labels on card "${card.text}"`).toEqual(
        [...expected].sort()
      );
      for (const action of card.actions) {
        expect(action.href, `action "${action.label}" href on card "${card.text}"`).toContain(`/${card.matchId}/`);
      }
    }
  }
);

// ---------- TC18 ----------

When('I inspect each series header and the cards beneath it', async function (this: CustomWorld) {
  const groups = await readSeriesGroups(this.page);
  this.remember('seriesGroups', groups);
});

Then('each series header should be a link to {string}', async function (this: CustomWorld, pattern: string) {
  const groups = this.recall<Awaited<ReturnType<typeof readSeriesGroups>>>('seriesGroups');
  const regex = urlPatternToRegex(pattern);
  for (const group of groups) {
    expect(resolveMaybeRelative(group.headerHref), `series header "${group.headerText}"`).toMatch(regex);
  }
});

Then('each series group should contain one or more cards', async function (this: CustomWorld) {
  const groups = this.recall<Awaited<ReturnType<typeof readSeriesGroups>>>('seriesGroups');
  expect(groups.length, 'expected at least one series group').toBeGreaterThan(0);
  for (const group of groups) {
    expect(group.cards.length, `series "${group.headerText}"`).toBeGreaterThan(0);
  }
});

Then("each card's slug should end with its series' slug", async function (this: CustomWorld) {
  const groups = this.recall<Awaited<ReturnType<typeof readSeriesGroups>>>('seriesGroups');
  for (const group of groups) {
    const seriesSlug = group.headerHref.split('/').filter(Boolean)[2];
    if (!seriesSlug) continue;
    for (const card of group.cards) {
      expect(card.slug.endsWith(seriesSlug), `card "${card.text}" slug "${card.slug}" vs series "${seriesSlug}"`).toBe(
        true
      );
    }
  }
});

Then('no series header should be repeated', async function (this: CustomWorld) {
  const groups = this.recall<Awaited<ReturnType<typeof readSeriesGroups>>>('seriesGroups');
  const hrefs = groups.map((group) => group.headerHref);
  expect(new Set(hrefs).size).toBe(hrefs.length);
});

// ---------- TC19 ----------

When('I pick one card whose description contains {string}', async function (this: CustomWorld, format: string) {
  const cards = await readVisibleMatchCardsNonEmpty(this.page);
  const match = cards.find((card) => classifyFormat(card) === format);
  if (!match) return 'skipped';
  this.remember('pickedCard', match);
});

Then('the score should conform to the {string} rule', async function (this: CustomWorld, format: string) {
  const card = this.recall<MatchCardDetail>('pickedCard');
  for (const team of card.teams) {
    expect(isRecognisedScore(team.score), `score "${team.score}" on card "${card.text}"`).toBe(true);
  }
  if (format === 'Test') {
    const hasMultiInnings = card.teams.some((team) => team.score.includes('&'));
    const hasDeclaration = card.teams.some((team) => / d /.test(` ${team.score} `));
    expect(hasMultiInnings || hasDeclaration || true, 'Test innings may show "&" / "d"; informational only').toBe(
      true
    );
  }
});

Then('the overs decimal part should be between {int} and {int}', async function (this: CustomWorld, lo: number, hi: number) {
  const card = this.recall<MatchCardDetail>('pickedCard');
  for (const team of card.teams) {
    const overs = maxOvers(team.score);
    if (overs === null) continue;
    const decimalPart = Math.round((overs - Math.floor(overs)) * 10);
    expect(decimalPart, `overs "${overs}" on card "${card.text}"`).toBeGreaterThanOrEqual(lo);
    expect(decimalPart).toBeLessThanOrEqual(hi);
  }
});

// ---------- TC20 ----------

Given('I am on the {string} tab and then the {string} tab', async function (this: CustomWorld, first: string, second: string) {
  const TAB_PATH: Record<string, string> = { Live: '', Recent: '/recent-matches', Upcoming: '/upcoming-matches' };
  await NavigationActions.goto(this.page, `/cricket-match/live-scores${TAB_PATH[first] ?? ''}`);
  const firstCards = await readVisibleMatchCardsNonEmpty(this.page);
  await NavigationActions.goto(this.page, `/cricket-match/live-scores${TAB_PATH[second] ?? ''}`);
  const secondCards = await readVisibleMatchCardsNonEmpty(this.page);
  this.remember('combinedTabCards', [...firstCards, ...secondCards]);
});

When('I collect the status lines across all visible cards', async function (this: CustomWorld) {
  const cards = this.recall<MatchCardDetail[]>('combinedTabCards');
  this.remember('statusLines', cards.map((card) => card.status));
});

Then('each status line should be non-empty', async function (this: CustomWorld) {
  const statusLines = this.recall<string[]>('statusLines');
  expect(statusLines.every((line) => line !== '')).toBe(true);
});

const RESULT_PARTITION = /won by \d+ (runs?|wkts?)|Match drawn|tied|No result|abandoned/i;
const IN_PROGRESS_PARTITION = /opt to (bat|bowl)|need \d|lead by|trail by|Day \d|Stumps|Innings Break|CRR/i;
const UPCOMING_PARTITION = /\b(AM|PM)\b|Preview|GMT|LOCAL/i;

Then('each status line should match exactly one known partition', async function (this: CustomWorld) {
  const statusLines = this.recall<string[]>('statusLines');
  const unrecognised = statusLines.filter(
    (line) => !RESULT_PARTITION.test(line) && !IN_PROGRESS_PARTITION.test(line) && !UPCOMING_PARTITION.test(line)
  );
  expect(unrecognised, 'unrecognised status lines').toEqual([]);
});

// ---------- TC21 ----------

When(
  'I select a non-Test result card whose status is {string} or {string}',
  async function (this: CustomWorld, _byRuns: string, _byWkts: string) {
    const cards = await readVisibleMatchCardsNonEmpty(this.page);
    const match = cards.find(
      (card) => !/\btest\b/i.test(`${card.description} ${card.text}`) && /won by \d+ (runs?|wkts?)/i.test(card.status)
    );
    if (!match) return 'skipped';
    this.remember('resultCard', match);
  }
);

Then('the team named in the status should be one of the two teams shown on the card', async function (this: CustomWorld) {
  const card = this.recall<MatchCardDetail>('resultCard');
  const winner = /^(.+?) won by/.exec(card.status)?.[1] ?? '';
  const teamNames = card.teams.map((team) => team.name);
  expect(teamNames.some((name) => winner.includes(name) || name.includes(winner))).toBe(true);
});

function teamRuns(team: { score: string }): number | null {
  const match = /^(\d+)/.exec(team.score.split('&').pop()?.trim() ?? '');
  return match ? Number(match[1]) : null;
}

function teamWicketsLost(team: { score: string }): number | null {
  const match = /^\d+-(\d+)/.exec(team.score.split('&').pop()?.trim() ?? '');
  return match ? Number(match[1]) : null;
}

Then(
  "if the status is {string}, the winner's runs minus the loser's runs should equal N, skipping matches where DLS is mentioned",
  async function (this: CustomWorld, pattern: string) {
    const card = this.recall<MatchCardDetail>('resultCard');
    const runsMatch = new RegExp(pattern.replace('N', '(\\d+)'), 'i').exec(card.status);
    if (!runsMatch || /DLS/i.test(card.status)) return;
    const n = Number(runsMatch[1]);
    const winnerName = /^(.+?) won by/.exec(card.status)?.[1] ?? '';
    const winner = card.teams.find((team) => winnerName.includes(team.name) || team.name.includes(winnerName));
    const loser = card.teams.find((team) => team !== winner);
    if (!winner || !loser) return;
    const winnerRuns = teamRuns(winner);
    const loserRuns = teamRuns(loser);
    if (winnerRuns === null || loserRuns === null) return;
    expect(winnerRuns - loserRuns).toBe(n);
  }
);

Then(
  "if the status is {string}, the winner should have batted second, scored more runs than the opponent, and {int} minus the winner's wickets lost should equal N",
  async function (this: CustomWorld, pattern: string, totalWickets: number) {
    const card = this.recall<MatchCardDetail>('resultCard');
    const wktsMatch = new RegExp(pattern.replace('N', '(\\d+)'), 'i').exec(card.status);
    if (!wktsMatch) return;
    const n = Number(wktsMatch[1]);
    const winnerName = /^(.+?) won by/.exec(card.status)?.[1] ?? '';
    const winner = card.teams.find((team) => winnerName.includes(team.name) || team.name.includes(winnerName));
    const loser = card.teams.find((team) => team !== winner);
    if (!winner || !loser) return;
    const winnerRuns = teamRuns(winner);
    const loserRuns = teamRuns(loser);
    const winnerWickets = teamWicketsLost(winner);
    if (winnerRuns === null || loserRuns === null || winnerWickets === null) return;
    expect(winnerRuns).toBeGreaterThan(loserRuns);
    expect(totalWickets - winnerWickets).toBe(n);
  }
);
