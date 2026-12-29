import { useMemo, useRef, useState } from 'react'
import type { Catalog, ScenarioEntry } from '../types'

interface CatalogPanelProps {
  catalog: Catalog | null
  loading: boolean
  error: string | null
  selected: Set<string>
  disabled: boolean
  onToggleScenario: (id: string) => void
  onSetMany: (ids: string[], checked: boolean) => void
}

function splitName(name: string): { code: string | null; title: string } {
  const match = /^(TC\d+)\s*[-–:]\s*(.+)$/i.exec(name)
  return match ? { code: match[1], title: match[2] } : { code: null, title: name }
}

/** Outline examples share one name, so number them. Uses the unfiltered list to stay stable. */
function exampleLabel(all: ScenarioEntry[], scenario: ScenarioEntry): string | null {
  if (scenario.type !== 'Scenario Outline') return null
  const siblings = all.filter((s) => s.type === scenario.type && s.name === scenario.name)
  return `Example ${siblings.indexOf(scenario) + 1} of ${siblings.length} · line ${scenario.line}`
}

function FeatureCheckbox({
  scenarios,
  selected,
  disabled,
  onChange,
}: {
  scenarios: ScenarioEntry[]
  selected: Set<string>
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const selectedCount = scenarios.filter((s) => selected.has(s.id)).length
  const allSelected = scenarios.length > 0 && selectedCount === scenarios.length
  const someSelected = selectedCount > 0 && !allSelected

  if (ref.current) ref.current.indeterminate = someSelected

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={allSelected}
      disabled={disabled || scenarios.length === 0}
      onChange={(e) => onChange(e.target.checked)}
      aria-label="Select all scenarios in this feature"
    />
  )
}

export function CatalogPanel({
  catalog,
  loading,
  error,
  selected,
  disabled,
  onToggleScenario,
  onSetMany,
}: CatalogPanelProps) {
  const [search, setSearch] = useState('')
  const [tag, setTag] = useState('all')
  const [automatedOnly, setAutomatedOnly] = useState(false)

  const allTags = useMemo(() => {
    const tags = new Set<string>()
    for (const feature of catalog?.features ?? []) {
      for (const scenario of feature.scenarios) {
        for (const t of scenario.tags) tags.add(t)
      }
    }
    return Array.from(tags).sort()
  }, [catalog])

  const automatedIds = useMemo(() => {
    const ids = new Set<string>()
    for (const feature of catalog?.features ?? []) {
      for (const scenario of feature.scenarios) {
        if (scenario.automated) ids.add(scenario.id)
      }
    }
    return ids
  }, [catalog])

  const matches = (scenario: ScenarioEntry): boolean => {
    if (automatedOnly && !scenario.automated) return false
    if (tag !== 'all' && !scenario.tags.includes(tag)) return false
    if (search.trim() && !scenario.name.toLowerCase().includes(search.trim().toLowerCase())) return false
    return true
  }

  const visibleFeatures = (catalog?.features ?? []).map((feature) => ({
    feature,
    scenarios: feature.scenarios.filter(matches),
  }))

  const allVisibleIds = visibleFeatures.flatMap(({ scenarios }) => scenarios.map((s) => s.id))

  const totalCount = catalog?.features.reduce((n, f) => n + f.scenarios.length, 0) ?? 0
  const automatedCount =
    catalog?.features.reduce((n, f) => n + f.scenarios.filter((s) => s.automated).length, 0) ?? 0
  const coveragePct = totalCount > 0 ? Math.round((automatedCount / totalCount) * 100) : 0

  return (
    <div className="panel catalog-panel">
      <div className="panel-header">
        <h2>Scenarios</h2>
        {catalog && <span className="muted small">{totalCount} total</span>}
      </div>

      {catalog && (
        <div className="coverage">
          <div className="coverage-bar">
            <div className="coverage-bar-fill" style={{ width: `${coveragePct}%` }} />
          </div>
          <span className="muted small">
            {automatedCount}/{totalCount} automated ({coveragePct}%)
          </span>
        </div>
      )}

      <div className="catalog-filters">
        <input
          type="search"
          placeholder="Search scenario name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="all">All tags</option>
          {allTags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={automatedOnly}
            onChange={(e) => setAutomatedOnly(e.target.checked)}
          />
          Automated only
        </label>
      </div>

      <div className="catalog-actions">
        <button
          type="button"
          className="link-button"
          disabled={disabled || allVisibleIds.length === 0}
          onClick={() => onSetMany(allVisibleIds, true)}
        >
          Select visible ({allVisibleIds.length})
        </button>
        <button
          type="button"
          className="link-button"
          disabled={disabled || automatedCount === 0}
          onClick={() => onSetMany(allVisibleIds.filter((id) => automatedIds.has(id)), true)}
        >
          Select automated ({automatedCount})
        </button>
        <button
          type="button"
          className="link-button"
          disabled={disabled || selected.size === 0}
          onClick={() => onSetMany(Array.from(selected), false)}
        >
          Clear selection
        </button>
      </div>

      <div className="catalog-list">
        {loading && <p className="muted">Loading catalog…</p>}
        {error && <p className="error">{error}</p>}
        {!loading &&
          !error &&
          visibleFeatures.map(({ feature, scenarios }) => (
            <div className="feature-group" key={feature.uri}>
              <div className="feature-header">
                <FeatureCheckbox
                  scenarios={scenarios}
                  selected={selected}
                  disabled={disabled}
                  onChange={(checked) => onSetMany(scenarios.map((s) => s.id), checked)}
                />
                <span className="feature-name" title={feature.uri}>
                  {feature.name || feature.uri}
                </span>
                <span className="muted small">
                  {feature.parseError ? 'parse error' : `${scenarios.length}/${feature.scenarios.length}`}
                </span>
              </div>

              {feature.parseError ? (
                <p className="error small">{feature.parseError.split('\n')[0]}</p>
              ) : (
                <ul className="scenario-list">
                  {scenarios.map((scenario) => {
                    const { code, title } = splitName(scenario.name)
                    const example = exampleLabel(feature.scenarios, scenario)
                    return (
                      <li key={scenario.id} className="scenario-row">
                        <label>
                          <input
                            type="checkbox"
                            disabled={disabled}
                            checked={selected.has(scenario.id)}
                            onChange={() => onToggleScenario(scenario.id)}
                          />
                          <span className="scenario-body">
                            <span className="scenario-name">
                              {code && <span className="scenario-code">{code}</span>}
                              {title}
                            </span>
                            {example && <span className="scenario-example">{example}</span>}
                            <span className="scenario-meta">
                              <span
                                className={`scenario-status ${scenario.automated ? 'is-automated' : 'is-manual'}`}
                              >
                                {scenario.automated ? 'Automated' : 'Not automated'}
                              </span>
                              {scenario.type === 'Scenario Outline' && (
                                <span className="chip chip-outline">outline</span>
                              )}
                              {scenario.tags.map((t) => (
                                <span className="chip chip-tag" key={t}>
                                  {t}
                                </span>
                              ))}
                            </span>
                          </span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          ))}
      </div>
    </div>
  )
}
