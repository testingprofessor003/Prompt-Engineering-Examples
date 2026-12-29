import type { Page } from 'playwright';

/** Minimal shape of what a Cucumber World's `this.attach` needs; avoids a hard dependency here. */
export interface Attachable {
  attach(data: Buffer | string, mediaType?: string): void;
}

export async function attachScreenshot(world: Attachable, page: Page, label: string): Promise<void> {
  const buffer = await page.screenshot({ fullPage: true });
  world.attach(buffer, 'image/png');
  world.attach(`Screenshot captured: ${label}`, 'text/plain');
}

export async function attachPageUrl(world: Attachable, page: Page): Promise<void> {
  world.attach(`Current URL: ${page.url()}`, 'text/plain');
}
