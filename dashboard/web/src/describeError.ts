/**
 * A plain-language summary of a failed step's error. It only restates what the error says: the raw
 * text stays available under "Technical details".
 */
export function describeError(error: string): string {
  const lines = error.split('\n').map((line) => line.trim())
  const after = (pattern: RegExp): string | undefined =>
    lines.map((line) => pattern.exec(line)?.[1]).find(Boolean)

  // A message the step author wrote comes before Playwright's "expect(…)" line, and reads best.
  const first = (lines[0] ?? '').replace(/^(\w*Error: )+/, '')
  const authored = first && !/^(expect\(|\w+\.\w+: )|function timed out/.test(first) ? first : null

  const expected = after(/^Expected(?: \w+)?:\s*(.+)$/)
  const received = after(/^Received(?: \w+)?:\s*(.+)$/)
  if (expected) {
    const short = (value: string): string => (value.length > 120 ? `${value.slice(0, 120)}…` : value)
    // A "not" check fails because the unwanted value was there, and Playwright may print no "Received" line.
    const unwanted = /^not (.+)$/.exec(expected)?.[1]
    const comparison = unwanted
      ? `The value should not have been ${short(unwanted)}, but it was.`
      : received
        ? `Expected ${short(expected)}, but found ${short(received)}.`
        : `Expected ${short(expected)}, but did not find it.`
    return authored ? `${authored}: ${comparison}` : comparison
  }

  const timeout = /(?:Timeout (\d+)ms exceeded|timed out.*?(\d+) milliseconds)/i.exec(error)
  if (timeout) {
    const seconds = Math.round(Number(timeout[1] ?? timeout[2]) / 1000)
    const action = /^\w+\.(\w+): /.exec(first)?.[1]
    const what = action === 'click' ? 'A click' : action === 'goto' ? 'Opening the page' : 'This step'
    return `${what} did not finish within ${seconds} seconds.`
  }

  if (authored) return authored
  if (/^page\.goto: .*net::/.test(first)) return 'The page could not be opened.'
  if (error.includes('expect(')) return 'A check in this step did not give the expected result.'
  return 'The browser could not complete an action in this step.'
}
