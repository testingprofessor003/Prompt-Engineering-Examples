// Shared helpers for the step files that read Live Scores match cards and series headers:
// filters.steps.ts, cards.steps.ts, detail.steps.ts, edge-cases.steps.ts, responsive.steps.ts.
// Lives under src/support (not src/steps) so cucumber.cjs's `require: ['src/steps/**/*.ts']`
// never tries to treat it as a step-definition module.
import { expect } from '@playwright/test';
import type { Page } from 'playwright';
import { config } from '../core/playwright';

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Prefixes a site-relative path ("/foo") with the configured base URL; leaves an absolute URL unchanged. */
export function resolveMaybeRelative(pathOrUrl: string): string {
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl;
  return `${config.baseUrl.replace(/\/$/, '')}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

/**
 * Converts a plan-note-style URL pattern (e.g. "/live-cricket-scores/{matchId}/{slug}" or
 * ".../matches") into a RegExp. Named `{token}` placeholders are substituted from `placeholders`
 * when given (compared literally); any placeholder left unsubstituted, and any literal "...",
 * become a `.*` wildcard. The pattern is resolved against the base URL first if it looks relative.
 * A trailing slash is always optional.
 */
export function urlPatternToRegex(pattern: string, placeholders: Record<string, string> = {}): RegExp {
  const resolved = resolveMaybeRelative(pattern);
  const parts = resolved.split(/(\{\w+\}|\.\.\.)/);
  const source = parts
    .map((part) => {
      const placeholder = /^\{(\w+)\}$/.exec(part);
      if (placeholder) {
        const name = placeholder[1];
        return name in placeholders ? escapeRegex(placeholders[name]) : '.*';
      }
      if (part === '...') return '.*';
      return escapeRegex(part);
    })
    .join('');
  return new RegExp(`^${source}\\/?$`);
}

export interface MatchCardDetail {
  href: string;
  matchId: string;
  slug: string;
  /** First line of the card, e.g. "1st T20I • Rajkot, Niranjan Shah Stadium, Khandheri". */
  description: string;
  /** Full rendered text of the card's main link. */
  text: string;
  /** Last line of the card: result / live status, or start day + time on Upcoming. */
  status: string;
  teams: { name: string; score: string; flagAlt: string }[];
  /** Action link labels below the card, e.g. "Live Score", "Scorecard", "Full Commentary", "News". */
  actions: { label: string; href: string }[];
}

/**
 * A "match card" is a main link to /live-cricket-scores/... whose immediately following sibling
 * holds the card's action links (always including a /cricket-match-news/... "News" link). Mirrors
 * the detection used in tabs.steps.ts's readVisibleMatchCards, extended with href/matchId/slug,
 * per-team flag alt text and action hrefs for the card-content and detail-navigation checks.
 */
export async function readVisibleMatchCards(page: Page): Promise<MatchCardDetail[]> {
  // Wait for the list to settle into EITHER state, rather than requiring a card: a genuinely
  // empty category (0 cards) renders "No Matches Available" instead, with no news link at all.
  await Promise.race([
    page.locator('a[href^="/cricket-match-news/"]').first().waitFor({ state: 'attached', timeout: 10_000 }),
    page.getByText('No Matches Available').first().waitFor({ state: 'visible', timeout: 10_000 }),
  ]).catch(() => undefined);
  // No named helper function is declared inside this callback (not even a `const clean = ...`):
  // Playwright serialises the callback's source text to run it in the page, and tsx/esbuild's
  // "keep names" transform rewrites any named function/const-arrow in this file into
  // `__name(fn, "fn")`, calling a helper that does not exist in that serialised, standalone copy
  // ("ReferenceError: __name is not defined"). Only fully inline, unnamed logic is safe here.
  return page.locator('a[href*="/live-cricket-scores/"]').evaluateAll((links) =>
    links
      .filter((link) => {
        const actionBar = link.nextElementSibling;
        const isVisible = (link as HTMLElement).offsetWidth > 0 || (link as HTMLElement).offsetHeight > 0;
        return isVisible && !!actionBar?.querySelector('a[href^="/cricket-match-news/"]');
      })
      .map((link) => {
        const href = (link as HTMLAnchorElement).getAttribute('href') ?? '';
        const hrefMatch = /\/live-cricket-scores\/(\d+)\/([^/?#]+)/.exec(href);
        const descriptionEl = link.children[0];
        const teamsContainer = link.children[1];
        // .innerText (not .textContent): the site renders a hidden responsive duplicate (e.g. a
        // short code alongside the full name) for some fields, and .textContent concatenates both
        // regardless of which is actually visible, while .innerText respects layout/visibility.
        const teams = Array.from(teamsContainer?.children ?? []).map((row) => ({
          name: ((row.firstElementChild as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim(),
          score:
            row.children.length > 1
              ? ((row.lastElementChild as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim()
              : '',
          flagAlt: row.querySelector('img')?.getAttribute('alt') ?? '',
        }));
        const actions = Array.from(link.nextElementSibling?.querySelectorAll('a') ?? []).map((a) => ({
          label: ((a as HTMLElement).innerText ?? '')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\|$/, '')
            .trim(),
          href: a.getAttribute('href') ?? '',
        }));
        return {
          href,
          matchId: hrefMatch?.[1] ?? '',
          slug: hrefMatch?.[2] ?? '',
          description: ((descriptionEl as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim(),
          text: ((link as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim(),
          status: ((link.lastElementChild as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim(),
          teams,
          actions,
        };
      })
  );
}

export async function readVisibleMatchCardsNonEmpty(page: Page): Promise<MatchCardDetail[]> {
  const cards = await readVisibleMatchCards(page);
  expect(cards.length, 'expected at least one visible match card').toBeGreaterThan(0);
  return cards;
}

export const RESULT_STATUS = /won by|drawn|tied|No result|abandoned/i;
export const IN_PROGRESS_STATUS = /opt to (bat|bowl)|need|trail|lead|require|Day \d|Stumps|Innings Break|CRR/i;
/** Incomplete overs, e.g. "70-5 (8.2)" in a limited-overs innings that has no result yet. */
export const INCOMPLETE_OVERS = /\(\d+\.[1-5]\)/;
export const HAS_DIGITS = /\d/;

export type CardPartition = 'result' | 'in-progress' | 'upcoming-only' | 'unclassified';

export function classifyCard(card: Pick<MatchCardDetail, 'status' | 'text' | 'teams'>): CardPartition {
  const hasAnyScore = card.teams.some((team) => HAS_DIGITS.test(team.score));
  if (RESULT_STATUS.test(card.status)) return 'result';
  if (IN_PROGRESS_STATUS.test(card.status) || INCOMPLETE_OVERS.test(card.text) || hasAnyScore) return 'in-progress';
  if (!hasAnyScore) return 'upcoming-only';
  return 'unclassified';
}

/** A series group's header link plus the cards rendered directly beneath it, in page order. */
export interface SeriesGroup {
  headerText: string;
  headerHref: string;
  cards: MatchCardDetail[];
}

/**
 * Reads series header links (a[href^="/cricket-series/"][href$="/matches"]) and groups each
 * visible card under the nearest preceding header in document order.
 */
export async function readSeriesGroups(page: Page): Promise<SeriesGroup[]> {
  const cards = await readVisibleMatchCardsNonEmpty(page);

  // No named inner helpers here either, for the same __name-under-serialisation reason as
  // readVisibleMatchCards above.
  const marks = await page.evaluate(() => {
    const result: { kind: 'header' | 'card'; href: string; text: string }[] = [];
    for (const el of Array.from(document.querySelectorAll('a'))) {
      const visible = (el as HTMLElement).offsetWidth > 0 || (el as HTMLElement).offsetHeight > 0;
      if (!visible) continue;
      const href = el.getAttribute('href') ?? '';
      const isHeaderLink = /^\/cricket-series\/.*\/matches$/.test(href);
      const isCardLink =
        /\/live-cricket-scores\//.test(href) && !!el.nextElementSibling?.querySelector('a[href^="/cricket-match-news/"]');
      if (isHeaderLink) {
        result.push({ kind: 'header', href, text: ((el as HTMLElement).innerText ?? '').trim() });
      } else if (isCardLink) {
        result.push({ kind: 'card', href, text: '' });
      }
    }
    return result;
  });

  const cardsByHref = new Map(cards.map((card) => [card.href, card]));
  const groups: SeriesGroup[] = [];
  let current: SeriesGroup | null = null;
  for (const mark of marks) {
    if (mark.kind === 'header') {
      current = { headerText: mark.text.replace(/\s+/g, ' ').trim(), headerHref: mark.href, cards: [] };
      groups.push(current);
    } else if (current) {
      const card = cardsByHref.get(mark.href);
      if (card) current.cards.push(card);
    }
  }
  return groups;
}
