import type { Catalog, RunMeta, RunOptions, RunSelectionItem, Schedule, ScheduleRecurrence, TestReport } from './types'

async function asJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(body.error ?? `Request failed with ${res.status}`)
  }
  return res.json() as Promise<T>
}

export function fetchCatalog(): Promise<Catalog> {
  return fetch('/api/catalog').then((res) => asJson<Catalog>(res))
}

export function fetchRuns(): Promise<{ runs: RunMeta[]; activeRunId: string | null }> {
  return fetch('/api/runs').then((res) => asJson(res))
}

export function fetchRun(id: string): Promise<{ meta: RunMeta; log: string }> {
  return fetch(`/api/runs/${id}`).then((res) => asJson(res))
}

export function fetchReport(id: string): Promise<TestReport> {
  return fetch(`/runs/${id}/report/report.json`).then((res) => asJson<TestReport>(res))
}

export function startRun(selection: RunSelectionItem[], options: RunOptions): Promise<RunMeta> {
  return fetch('/api/runs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ selection, options }),
  }).then((res) => asJson<RunMeta>(res))
}

export function stopRun(id: string): Promise<{ stopped: boolean }> {
  return fetch(`/api/runs/${id}/stop`, { method: 'POST' }).then((res) => asJson(res))
}

export function fetchSchedules(): Promise<{ schedules: Schedule[] }> {
  return fetch('/api/schedules').then((res) => asJson(res))
}

export function createSchedule(input: {
  name: string
  selection: RunSelectionItem[]
  options: RunOptions
  recurrence: ScheduleRecurrence
}): Promise<Schedule> {
  return fetch('/api/schedules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }).then((res) => asJson<Schedule>(res))
}

export function updateSchedule(
  id: string,
  patch: Partial<Pick<Schedule, 'name' | 'enabled' | 'selection' | 'options' | 'recurrence'>>,
): Promise<Schedule> {
  return fetch(`/api/schedules/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  }).then((res) => asJson<Schedule>(res))
}

export async function deleteSchedule(id: string): Promise<void> {
  const res = await fetch(`/api/schedules/${id}`, { method: 'DELETE' })
  if (!res.ok && res.status !== 204) {
    const body = await res.json().catch(() => ({ error: res.statusText }))
    throw new Error(body.error ?? `Request failed with ${res.status}`)
  }
}

export function streamRun(
  id: string,
  handlers: { onLog: (line: string) => void; onDone: (meta: RunMeta) => void; onError?: () => void },
): () => void {
  const source = new EventSource(`/api/runs/${id}/stream`)

  source.addEventListener('log', (event) => {
    const data = JSON.parse((event as MessageEvent).data) as { line: string }
    handlers.onLog(data.line)
  })
  source.addEventListener('done', (event) => {
    const meta = JSON.parse((event as MessageEvent).data) as RunMeta
    handlers.onDone(meta)
    source.close()
  })
  source.addEventListener('error', () => {
    handlers.onError?.()
  })

  return () => source.close()
}
