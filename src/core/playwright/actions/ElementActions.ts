import type { Locator, Page } from 'playwright';

type Scope = Page | Locator;

export async function getTitle(page: Page): Promise<string> {
  return page.title();
}

/** Clicks the first link (by accessible name) within the given scope (a Page, or a Locator to disambiguate same-named links). */
export async function clickLink(scope: Scope, name: string): Promise<void> {
  await scope.getByRole('link', { name }).first().click();
}

export async function getHeadingText(page: Page, level = 1): Promise<string> {
  return (await page.getByRole('heading', { level }).first().innerText()).trim();
}

export async function isLinkVisible(scope: Scope, name: string): Promise<boolean> {
  return scope.getByRole('link', { name }).first().isVisible();
}

export async function areAllLinksVisible(scope: Scope, names: string[]): Promise<boolean> {
  for (const name of names) {
    if (!(await isLinkVisible(scope, name))) return false;
  }
  return true;
}

export async function isTextVisible(page: Page, text: string): Promise<boolean> {
  return page.getByText(text, { exact: false }).first().isVisible();
}

/** Finds the first link whose href matches the given glob-ish pattern, e.g. "/cricket-series/{id}/matches" with "*" as wildcard. */
export async function findLinkMatchingHref(page: Page, hrefPattern: string): Promise<boolean> {
  const regex = new RegExp('^' + hrefPattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  const hrefs = await page.locator('a[href]').evaluateAll((els) => els.map((el) => (el as HTMLAnchorElement).getAttribute('href') ?? ''));
  return hrefs.some((href) => regex.test(href));
}

export async function hasNoUncaughtPageError(page: Page): Promise<boolean> {
  const errorBanner = page.getByText(/application error|something went wrong|unexpected error/i);
  return !(await errorBanner.first().isVisible().catch(() => false));
}
