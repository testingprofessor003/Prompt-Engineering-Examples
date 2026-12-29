import type { Page } from 'playwright';

/**
 * On /cricket-match/live-scores (and its /recent-matches, /upcoming-matches siblings) the page
 * renders two separate <nav role="navigation"> landmarks that both contain a link named "Teams",
 * so plain getByRole('link', { name: 'Teams' }) is ambiguous. These locators disambiguate by
 * filtering on text that is unique to each landmark.
 */
export class LiveScoresPage {
  constructor(private readonly page: Page) {}

  get subNav() {
    return this.page.getByRole('navigation').filter({ hasText: 'Current Matches' });
  }

  get tabsNav() {
    return this.page.getByRole('navigation').filter({ hasText: 'Upcoming' });
  }

  get heading() {
    return this.page.getByRole('heading', { level: 1 });
  }

  /**
   * Without `exact: true` this also matches the page's "More Matches" link (Playwright's
   * accessible-name matching is substring/case-insensitive by default), causing a strict-mode
   * violation when the locator must resolve to one element.
   */
  get headerMatchesLink() {
    return this.page.getByRole('link', { name: 'MATCHES', exact: true });
  }

  get headerMatchChips() {
    return this.headerMatchesLink.locator('xpath=following-sibling::*[1]').getByRole('link');
  }

  categoryChip(name: string) {
    return this.page.getByText(name, { exact: true });
  }

  matchCardLinks() {
    return this.page.locator('a[href*="/live-cricket-scores/"]');
  }

  seriesHeaderLinks() {
    return this.page.locator('a[href^="/cricket-series/"][href$="/matches"]');
  }

  get footerCopyright() {
    return this.page.getByText(/©.*Cricbuzz/i);
  }

  /** The "ALL" label next to the header MATCHES ticker that toggles its All / Live Now / Today filter. */
  get headerTickerFilterTrigger() {
    return this.page.getByText('ALL', { exact: true });
  }

  headerTickerFilterButton(name: 'All' | 'Live Now' | 'Today') {
    return this.page.getByRole('button', { name, exact: true });
  }
}
