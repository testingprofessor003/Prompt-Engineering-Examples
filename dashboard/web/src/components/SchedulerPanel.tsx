import { useEffect, useState } from 'react'
import { createSchedule, deleteSchedule, fetchSchedules, updateSchedule } from '../api'
import type { Catalog, RunOptions, RunSelectionItem, Schedule, ScheduleFrequency, ScheduleRecurrence } from '../types'
import { CatalogPanel } from './CatalogPanel'
import { StatusBadge } from './StatusBadge'

interface SchedulerPanelProps {
  catalog: Catalog | null
  catalogLoading: boolean
  catalogError: string | null
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function describeRecurrence(r: ScheduleRecurrence): string {
  switch (r.frequency) {
    case 'once':
      return `Once at ${r.runAt ? new Date(r.runAt).toLocaleString() : '—'}`
    case 'daily':
      return `Daily at ${r.time}`
    case 'weekly':
      return `Weekly on ${(r.daysOfWeek ?? [])
        .slice()
        .sort()
        .map((d) => DAY_LABELS[d])
        .join(', ')} at ${r.time}`
    case 'interval':
      return `Every ${r.intervalMinutes} min`
    default:
      return '—'
  }
}

function formatNextRun(iso: string | null): string {
  if (!iso) return '—'
  const diffMs = new Date(iso).getTime() - Date.now()
  const label = new Date(iso).toLocaleString()
  if (diffMs <= 0) return `${label} (due)`
  return label
}

export function SchedulerPanel({ catalog, catalogLoading, catalogError }: SchedulerPanelProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [listError, setListError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [frequency, setFrequency] = useState<ScheduleFrequency>('once')
  const [runAt, setRunAt] = useState('')
  const [time, setTime] = useState('09:00')
  const [daysOfWeek, setDaysOfWeek] = useState<Set<number>>(new Set())
  const [intervalMinutes, setIntervalMinutes] = useState(60)
  const [browser, setBrowser] = useState<RunOptions['browser']>('chromium')
  const [headless, setHeadless] = useState(true)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const scenarioIndex = new Map<string, RunSelectionItem>()
  for (const feature of catalog?.features ?? []) {
    for (const scenario of feature.scenarios) {
      scenarioIndex.set(scenario.id, { uri: scenario.uri, line: scenario.line })
    }
  }

  const loadSchedules = () => {
    fetchSchedules()
      .then(({ schedules: list }) => setSchedules(list))
      .catch((err: Error) => setListError(err.message))
  }

  useEffect(() => {
    loadSchedules()
    const interval = setInterval(loadSchedules, 15_000)
    return () => clearInterval(interval)
  }, [])

  const toggleScenario = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const setMany = (ids: string[], checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of ids) {
        if (checked) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }

  const toggleDay = (day: number) => {
    setDaysOfWeek((prev) => {
      const next = new Set(prev)
      if (next.has(day)) next.delete(day)
      else next.add(day)
      return next
    })
  }

  const buildRecurrence = (): ScheduleRecurrence | null => {
    if (frequency === 'once') {
      if (!runAt) return null
      return { frequency: 'once', runAt: new Date(runAt).toISOString() }
    }
    if (frequency === 'daily') {
      return { frequency: 'daily', time }
    }
    if (frequency === 'weekly') {
      if (daysOfWeek.size === 0) return null
      return { frequency: 'weekly', time, daysOfWeek: Array.from(daysOfWeek) }
    }
    return { frequency: 'interval', intervalMinutes }
  }

  const handleCreate = async () => {
    setFormError(null)

    const selection = Array.from(selected)
      .map((id) => scenarioIndex.get(id))
      .filter((item): item is RunSelectionItem => Boolean(item))

    if (!name.trim()) {
      setFormError('Name is required.')
      return
    }
    if (selection.length === 0) {
      setFormError('Select at least one scenario.')
      return
    }
    const recurrence = buildRecurrence()
    if (!recurrence) {
      setFormError(
        frequency === 'once'
          ? 'Pick a date/time.'
          : frequency === 'weekly'
            ? 'Pick at least one day of the week.'
            : 'Invalid schedule.',
      )
      return
    }
    if (recurrence.frequency === 'once' && new Date(recurrence.runAt as string).getTime() <= Date.now()) {
      setFormError('Scheduled time must be in the future.')
      return
    }

    setSubmitting(true)
    try {
      await createSchedule({ name: name.trim(), selection, options: { browser, headless }, recurrence })
      setName('')
      setSelected(new Set())
      loadSchedules()
    } catch (err) {
      setFormError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleEnabled = async (schedule: Schedule) => {
    await updateSchedule(schedule.id, { enabled: !schedule.enabled })
    loadSchedules()
  }

  const handleDelete = async (schedule: Schedule) => {
    await deleteSchedule(schedule.id)
    loadSchedules()
  }

  return (
    <div className="app-main">
      <CatalogPanel
        catalog={catalog}
        loading={catalogLoading}
        error={catalogError}
        selected={selected}
        disabled={false}
        onToggleScenario={toggleScenario}
        onSetMany={setMany}
      />

      <div className="main-right">
        <div className="panel schedule-form">
          <div className="panel-header">
            <h2>New schedule</h2>
            <span className="muted small">{selected.size} scenario(s) selected</span>
          </div>

          <div className="run-controls-row">
            <label className="field schedule-name-field">
              Name
              <input
                type="text"
                placeholder="e.g. Nightly smoke pack"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>

            <label className="field">
              Browser
              <select value={browser} onChange={(e) => setBrowser(e.target.value as RunOptions['browser'])}>
                <option value="chromium">Chromium</option>
                <option value="firefox">Firefox</option>
                <option value="webkit">WebKit</option>
              </select>
            </label>

            <label className="checkbox-inline">
              <input type="checkbox" checked={headless} onChange={(e) => setHeadless(e.target.checked)} />
              Headless
            </label>
          </div>

          <div className="run-controls-row run-controls-row-secondary">
            <label className="field">
              Frequency
              <select value={frequency} onChange={(e) => setFrequency(e.target.value as ScheduleFrequency)}>
                <option value="once">Once</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="interval">Every N minutes</option>
              </select>
            </label>

            {frequency === 'once' && (
              <label className="field">
                Date &amp; time
                <input type="datetime-local" value={runAt} onChange={(e) => setRunAt(e.target.value)} />
              </label>
            )}

            {(frequency === 'daily' || frequency === 'weekly') && (
              <label className="field">
                Time
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </label>
            )}

            {frequency === 'interval' && (
              <label className="field">
                Minutes
                <input
                  type="number"
                  min={1}
                  value={intervalMinutes}
                  onChange={(e) => setIntervalMinutes(Math.max(1, Number(e.target.value) || 1))}
                />
              </label>
            )}
          </div>

          {frequency === 'weekly' && (
            <div className="run-controls-row run-controls-row-secondary schedule-days">
              {DAY_LABELS.map((label, day) => (
                <label className="checkbox-inline" key={label}>
                  <input type="checkbox" checked={daysOfWeek.has(day)} onChange={() => toggleDay(day)} />
                  {label}
                </label>
              ))}
            </div>
          )}

          <div className="run-controls-row run-controls-row-secondary">
            <div className="spacer" />
            <button type="button" className="btn btn-run" disabled={submitting} onClick={handleCreate}>
              {submitting ? 'Creating…' : 'Create schedule'}
            </button>
          </div>

          {formError && <p className="error">{formError}</p>}
        </div>

        <div className="panel schedule-list-panel">
          <div className="panel-header">
            <h2>Scheduled runs</h2>
            <span className="muted small">{schedules.length}</span>
          </div>

          {listError && <p className="error">{listError}</p>}
          {schedules.length === 0 && !listError && <p className="muted">No schedules yet.</p>}

          <ul className="schedule-list">
            {schedules.map((schedule) => (
              <li key={schedule.id} className={`schedule-item ${schedule.enabled ? '' : 'schedule-item-disabled'}`}>
                <div className="schedule-item-row">
                  <span className="schedule-name">{schedule.name}</span>
                  <span className="chip chip-tag">{schedule.selection.length} scenario(s)</span>
                  {schedule.lastRunStatus && <StatusBadge status={schedule.lastRunStatus} />}
                </div>
                <div className="schedule-item-row muted small">
                  <span>{describeRecurrence(schedule.recurrence)}</span>
                  <span>Next: {formatNextRun(schedule.nextRunAt)}</span>
                  {schedule.lastRunAt && <span>Last: {new Date(schedule.lastRunAt).toLocaleString()}</span>}
                </div>
                <div className="schedule-item-row">
                  <label className="checkbox-inline">
                    <input
                      type="checkbox"
                      checked={schedule.enabled}
                      onChange={() => handleToggleEnabled(schedule)}
                    />
                    Enabled
                  </label>
                  <div className="spacer" />
                  <button type="button" className="link-button" onClick={() => handleDelete(schedule)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
