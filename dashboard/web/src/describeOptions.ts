import type { RunOptions } from './types'

/** Short, human-readable tags describing the configuration a run used, e.g. "Chromium", "Headed". */
export function describeOptions(options: RunOptions): string[] {
  const tags: string[] = []
  tags.push(options.browser ? options.browser[0].toUpperCase() + options.browser.slice(1) : 'Chromium')
  tags.push(options.headless ? 'Headless' : 'Headed')
  if (options.maximized) tags.push('Maximized')
  if (options.devtools) tags.push('DevTools')
  if (options.slowMoMs) tags.push(`Slow-mo ${options.slowMoMs}ms`)
  if (options.postRunWaitSeconds) tags.push(`+${options.postRunWaitSeconds}s wait`)
  if (options.recordVideo) tags.push('Video')
  if (options.recordTrace) tags.push('Trace')
  if (options.captureScreenshots) tags.push('Screenshots')
  return tags
}
