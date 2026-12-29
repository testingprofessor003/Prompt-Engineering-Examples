import type { Activity } from './types'

/** "role=link[name="Teams"]" → 'the "Teams" link'; anything unrecognised stays generic. */
function describeTarget(detail: string): string {
  const selector = /selector: (.+?)(?: \| |$)/.exec(detail)?.[1] ?? ''
  const role = /role=(\w+)\[name="(.+?)"/.exec(selector)
  if (role) return `the "${role[2]}" ${role[1]}`
  const text = /(?:has-)?text="?([^"›\]]+)"?/.exec(selector)
  if (text) return `"${text[1].trim()}"`
  const heading = /^h[1-6]\b/.test(selector)
  if (heading) return 'the page heading'
  return 'an element on the page'
}

const EXPECTATIONS: Record<string, string> = {
  toBeVisible: 'is visible',
  toBeHidden: 'is hidden',
  toHaveText: 'shows the expected text',
  toContainText: 'contains the expected text',
  toHaveURL: 'has the expected address',
  toHaveTitle: 'has the expected title',
  toHaveCount: 'appears the expected number of times',
  toHaveAttribute: 'has the expected property',
}

/** A plain-language sentence for one recorded browser call. */
export function describeActivity(activity: Activity): string {
  const detail = activity.detail ?? ''
  const url = /url: (\S+)/.exec(detail)?.[1]
  const value = /value: (.+?)(?: \| |$)/.exec(detail)?.[1]
  const method = activity.title.split('.').pop() ?? activity.title
  const expected = /^Expect "(\w+)"/.exec(activity.title)?.[1]

  if (expected) {
    const subject = describeTarget(detail)
    return `Checked that ${subject} ${EXPECTATIONS[expected] ?? 'matches what was expected'}`
  }
  if (activity.title === 'Page navigated') return `Arrived at ${detail}`
  if (activity.title === 'Uncaught page error') return `The website reported an error: ${detail}`
  if (activity.title.startsWith('Step check')) return 'Verified the result of this step'

  switch (method) {
    case 'goto':
      return `Opened ${url ?? 'a page'}`
    case 'goBack':
      return 'Went back to the previous page'
    case 'goForward':
      return 'Went forward to the next page'
    case 'reload':
      return 'Reloaded the page'
    case 'click':
      return `Clicked ${describeTarget(detail)}`
    case 'fill':
      return `Typed ${value ? `"${value}"` : 'text'} into ${describeTarget(detail)}`
    case 'press':
      return 'Pressed a key'
    case 'hover':
      return `Hovered over ${describeTarget(detail)}`
    case 'setViewportSize':
      return 'Set the browser window size'
    case 'waitFor':
    case 'waitForLoadState':
    case 'waitForURL':
      return 'Waited for the page to be ready'
    case 'cookies':
    case 'clearCookies':
      return method === 'cookies' ? 'Checked the browser cookies' : 'Cleared the browser cookies'
    case 'title':
      return 'Read the page title'
    case 'count':
    case 'queryCount':
      return 'Counted items on the page'
  }
  return activity.kind === 'read' ? 'Read information from the page' : activity.title
}
