import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchCatalog, fetchRun, fetchRuns, startRun, stopRun, streamRun } from './api'
import { CatalogPanel } from './components/CatalogPanel'
import { ConsolePanel } from './components/ConsolePanel'
import { HistoryPanel } from './components/HistoryPanel'
import { RunControls } from './components/RunControls'
import { SchedulerPanel } from './components/SchedulerPanel'
import type { Catalog, RunMeta, RunOptions } from './types'

function App() {
  const [activeTab, setActiveTab] = useState<'run' | 'history' | 'scheduler'>('run')
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState<string | null>(null)

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [options, setOptions] = useState<RunOptions>({ browser: 'chromium', headless: false })

  // null until the first successful load, so that "no runs" is never guessed.
  const [runs, setRuns] = useState<RunMeta[] | null>(null)
  const [runsFailed, setRunsFailed] = useState(false)
  const [viewingId, setViewingId] = useState<string | null>(null)
  const [viewingMeta, setViewingMeta] = useState<RunMeta | null>(null)
  const [viewingLog, setViewingLog] = useState<string[]>([])
  const [isLive, setIsLive] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)

  const stopStreamRef = useRef<() => void>(() => undefined)
  const reportRef = useRef<HTMLDivElement>(null)
  const scenarioIndex = useRef(new Map<string, { uri: string; line: number }>())

  const loadCatalog = useCallback(() => {
    setCatalogLoading(true)
    setCatalogError(null)
    fetchCatalog()
      .then((data) => {
        setCatalog(data)
        const index = new Map<string, { uri: string; line: number }>()
        for (const feature of data.features) {
          for (const scenario of feature.scenarios) {
            index.set(scenario.id, { uri: scenario.uri, line: scenario.line })
          }
        }
        scenarioIndex.current = index
      })
      .catch((err: Error) => setCatalogError(err.message))
      .finally(() => setCatalogLoading(false))
  }, [])

  const loadRuns = useCallback(() => {
    setRunsFailed(false)
    fetchRuns()
      .then(({ runs: list }) => setRuns(list))
      .catch(() => setRunsFailed(true))
  }, [])

  const watchRun = useCallback((id: string) => {
    stopStreamRef.current()
    setViewingId(id)
    setViewingLog([])
    setIsLive(true)
    stopStreamRef.current = streamRun(id, {
      onLog: (line) => setViewingLog((prev) => [...prev, line]),
      onDone: (meta) => {
        setViewingMeta(meta)
        setIsLive(false)
        loadRuns()
      },
    })
  }, [loadRuns])

  useEffect(() => {
    loadCatalog()
    loadRuns()
    fetchRuns()
      .then(({ activeRunId }) => {
        if (activeRunId) watchRun(activeRunId)
      })
      .catch(() => undefined) // loadRuns reports the failure
    return () => stopStreamRef.current()
  }, [loadCatalog, loadRuns, watchRun])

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

  const handleRun = async () => {
    setRunError(null)
    const selection = Array.from(selected)
      .map((id) => scenarioIndex.current.get(id))
      .filter((item): item is { uri: string; line: number } => Boolean(item))

    if (selection.length === 0) return

    try {
      const meta = await startRun(selection, options)
      setViewingMeta(meta)
      watchRun(meta.id)
      loadRuns()
    } catch (err) {
      setRunError((err as Error).message)
    }
  }

  const handleStop = async () => {
    if (!viewingId) return
    try {
      await stopRun(viewingId)
    } catch (err) {
      setRunError((err as Error).message)
    }
  }

  const openHistory = () => {
    setActiveTab('history')
    loadRuns()
  }

  const handleSelectHistory = (id: string) => {
    // On narrow screens the report sits below the list, out of view.
    if (window.matchMedia('(max-width: 900px)').matches) reportRef.current?.scrollIntoView()

    // A run still in progress is followed live rather than shown as a frozen snapshot.
    const running = runs?.find((run) => run.id === id && run.status === 'running')
    if (running) {
      setViewingMeta(running)
      watchRun(id)
      return
    }
    stopStreamRef.current()
    setIsLive(false)
    setViewingId(id)
    fetchRun(id).then(({ meta, log }) => {
      setViewingMeta(meta)
      setViewingLog(log.split('\n').filter((line) => line.length > 0))
    })
  }

  const backToHistory = () => {
    const target = document.querySelector('.history-run.active') ?? document.querySelector('.history-panel')
    target?.scrollIntoView({ block: 'center' })
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Cricbuzz Live Scores — Test Execution Dashboard</h1>
        <nav className="tab-nav">
          <button
            type="button"
            className={`tab-button ${activeTab === 'run' ? 'active' : ''}`}
            onClick={() => setActiveTab('run')}
          >
            Run
          </button>
          <button
            type="button"
            className={`tab-button ${activeTab === 'history' ? 'active' : ''}`}
            onClick={openHistory}
          >
            History
          </button>
          <button
            type="button"
            className={`tab-button ${activeTab === 'scheduler' ? 'active' : ''}`}
            onClick={() => setActiveTab('scheduler')}
          >
            Scheduler
          </button>
        </nav>
        <button type="button" className="link-button" onClick={loadCatalog}>
          Refresh catalog
        </button>
      </header>

      {activeTab === 'run' && (
        <main className="app-main">
          <CatalogPanel
            catalog={catalog}
            loading={catalogLoading}
            error={catalogError}
            selected={selected}
            disabled={isLive}
            onToggleScenario={toggleScenario}
            onSetMany={setMany}
          />

          <div className="main-right">
            <RunControls
              selectedCount={selected.size}
              options={options}
              onOptionsChange={setOptions}
              isRunning={isLive}
              onRun={handleRun}
              onStop={handleStop}
              errorMessage={runError}
            />
            <ConsolePanel meta={viewingMeta} log={viewingLog} isLive={isLive} />
          </div>
        </main>
      )}

      {activeTab === 'history' && (
        <main className="app-main history-view">
          <HistoryPanel
            runs={runs}
            loadFailed={runsFailed}
            onRetry={loadRuns}
            selected={selected}
            catalog={catalog}
            viewingId={viewingId}
            onSelect={handleSelectHistory}
          />
          <div className="main-right" ref={reportRef}>
            <button type="button" className="link-button history-back" onClick={backToHistory}>
              ← Back to history
            </button>
            <ConsolePanel
              meta={viewingMeta}
              log={viewingLog}
              isLive={isLive}
              emptyMessage="Pick a run from the history to see its report."
            />
          </div>
        </main>
      )}

      {activeTab === 'scheduler' && (
        <main>
          <SchedulerPanel catalog={catalog} catalogLoading={catalogLoading} catalogError={catalogError} />
        </main>
      )}
    </div>
  )
}

export default App
