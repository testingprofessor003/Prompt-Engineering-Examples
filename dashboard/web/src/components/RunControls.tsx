import type { RunOptions } from '../types'

interface RunControlsProps {
  selectedCount: number
  options: RunOptions
  onOptionsChange: (options: RunOptions) => void
  isRunning: boolean
  onRun: () => void
  onStop: () => void
  errorMessage: string | null
}

function clampNonNegative(raw: string): number {
  return Math.max(0, Number(raw) || 0)
}

export function RunControls({
  selectedCount,
  options,
  onOptionsChange,
  isRunning,
  onRun,
  onStop,
  errorMessage,
}: RunControlsProps) {
  const isChromium = (options.browser ?? 'chromium') === 'chromium'
  const isMaximized = options.maximized ?? false

  return (
    <div className="run-controls">
      <div className="run-controls-row">
        <label className="field">
          Browser
          <select
            value={options.browser ?? 'chromium'}
            disabled={isRunning}
            onChange={(e) => onOptionsChange({ ...options, browser: e.target.value as RunOptions['browser'] })}
          >
            <option value="chromium">Chromium</option>
            <option value="firefox">Firefox</option>
            <option value="webkit">WebKit</option>
          </select>
        </label>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={options.headless ?? false}
            disabled={isRunning}
            onChange={(e) => onOptionsChange({ ...options, headless: e.target.checked })}
          />
          Headless
        </label>

        <label
          className="checkbox-inline"
          title={isChromium ? undefined : 'Maximized start-up only applies to Chromium'}
        >
          <input
            type="checkbox"
            checked={isMaximized}
            disabled={isRunning || !isChromium}
            onChange={(e) => onOptionsChange({ ...options, maximized: e.target.checked })}
          />
          Maximized
        </label>

        <label
          className="checkbox-inline"
          title={isChromium ? undefined : 'DevTools auto-open only applies to Chromium'}
        >
          <input
            type="checkbox"
            checked={options.devtools ?? false}
            disabled={isRunning || !isChromium || (options.headless ?? false)}
            onChange={(e) => onOptionsChange({ ...options, devtools: e.target.checked })}
          />
          DevTools
        </label>

        <span className="muted selected-count">{selectedCount} selected</span>

        <div className="spacer" />

        {isRunning ? (
          <button type="button" className="btn btn-stop" onClick={onStop}>
            Stop
          </button>
        ) : (
          <button type="button" className="btn btn-run" disabled={selectedCount === 0} onClick={onRun}>
            Run selected
          </button>
        )}
      </div>

      <div className="run-controls-row run-controls-row-secondary">
        <label className="field">
          Slow mo (ms)
          <input
            type="number"
            min={0}
            step={50}
            value={options.slowMoMs ?? 0}
            disabled={isRunning}
            onChange={(e) => onOptionsChange({ ...options, slowMoMs: clampNonNegative(e.target.value) })}
          />
        </label>

        <label className="field" title={isMaximized ? 'Ignored while Maximized is checked' : undefined}>
          Viewport
          <input
            type="number"
            min={1}
            step={10}
            value={options.viewportWidth ?? 1280}
            disabled={isRunning || isMaximized}
            onChange={(e) => onOptionsChange({ ...options, viewportWidth: clampNonNegative(e.target.value) })}
          />
          ×
          <input
            type="number"
            min={1}
            step={10}
            value={options.viewportHeight ?? 720}
            disabled={isRunning || isMaximized}
            onChange={(e) => onOptionsChange({ ...options, viewportHeight: clampNonNegative(e.target.value) })}
          />
        </label>

        <label className="field">
          Wait after run (s)
          <input
            type="number"
            min={0}
            step={1}
            value={options.postRunWaitSeconds ?? 0}
            disabled={isRunning}
            onChange={(e) => onOptionsChange({ ...options, postRunWaitSeconds: clampNonNegative(e.target.value) })}
          />
        </label>
      </div>

      <div className="run-controls-row run-controls-row-secondary">
        <span className="muted small">Artifacts</span>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={options.recordVideo ?? false}
            disabled={isRunning}
            onChange={(e) => onOptionsChange({ ...options, recordVideo: e.target.checked })}
          />
          Record video
        </label>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={options.recordTrace ?? false}
            disabled={isRunning}
            onChange={(e) => onOptionsChange({ ...options, recordTrace: e.target.checked })}
          />
          Record trace
        </label>

        <label className="checkbox-inline" title="After every step. Failed steps are always captured.">
          <input
            type="checkbox"
            checked={options.captureScreenshots ?? false}
            disabled={isRunning}
            onChange={(e) => onOptionsChange({ ...options, captureScreenshots: e.target.checked })}
          />
          Capture screenshots
        </label>
      </div>

      {errorMessage && <p className="error">{errorMessage}</p>}
    </div>
  )
}
