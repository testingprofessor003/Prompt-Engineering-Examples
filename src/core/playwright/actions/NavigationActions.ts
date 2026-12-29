import type { Page, Response } from 'playwright';
import { config } from '../config';

/** Resolves a possibly-relative path against the configured base URL. */
export function resolveUrl(pathOrUrl: string): string {
  return new URL(pathOrUrl, config.baseUrl).toString();
}

export async function goto(page: Page, pathOrUrl: string): Promise<Response | null> {
  return page.goto(resolveUrl(pathOrUrl), { waitUntil: 'domcontentloaded' });
}

export async function goBack(page: Page): Promise<void> {
  await page.goBack({ waitUntil: 'domcontentloaded' });
}

export async function goForward(page: Page): Promise<void> {
  await page.goForward({ waitUntil: 'domcontentloaded' });
}

export function currentUrl(page: Page): string {
  return page.url();
}
