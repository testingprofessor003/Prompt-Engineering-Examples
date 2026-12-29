import { World, type IWorldOptions, setWorldConstructor } from '@cucumber/cucumber';
import type { Response } from 'playwright';
import { BrowserManager } from '../core/playwright';

/**
 * One CustomWorld instance is created per scenario by Cucumber, which is what
 * gives every scenario its own BrowserManager-backed page (see hooks.ts Before/After).
 */
export class CustomWorld extends World {
  readonly browserManager = new BrowserManager();
  lastResponse: Response | null = null;
  /** Free-form scratch space for values a scenario records and later asserts on (counts, ids, etc). */
  readonly data = new Map<string, unknown>();

  constructor(options: IWorldOptions) {
    super(options);
  }

  get page() {
    return this.browserManager.getPage();
  }

  remember(key: string, value: unknown): void {
    this.data.set(key, value);
  }

  recall<T>(key: string): T {
    if (!this.data.has(key)) {
      throw new Error(`No value recorded for "${key}". A prior step must call remember("${key}", ...) first.`);
    }
    return this.data.get(key) as T;
  }
}

setWorldConstructor(CustomWorld);
