import type { Activity, ScenarioReport, StepReport, TestReport } from './types';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(2)}s`;
}

function badge(status: string): string {
  return `<span class="badge ${status}">${status}</span>`;
}

function renderActivity(activity: Activity): string {
  return `<li class="${activity.status}">
  <span class="kind">${activity.kind}</span>
  <span><b>${escapeHtml(activity.title)}</b> ${escapeHtml(activity.detail ?? '')}
  ${activity.error ? `<em>${escapeHtml(activity.error)}</em>` : ''}</span>
  <span class="time">${activity.durationMs === undefined ? '' : `${activity.durationMs} ms`}</span>
</li>`;
}

/** A thumbnail that enlarges in place. Native popover: Escape and outside clicks close it, no script. */
function renderScreenshot(src: string, id: string): string {
  const image = `<img src="${src}" alt="Screenshot after step" loading="lazy">`;
  return `<button type="button" class="thumb" popovertarget="${id}">${image}</button>
<div id="${id}" class="viewer" popover>
<button type="button" class="close" popovertarget="${id}" popovertargetaction="hide">Close ✕</button>
${image}
</div>`;
}

function renderStep(step: StepReport, artifactsPath: string, id: string): string {
  const shot = step.screenshot ? `${artifactsPath}/screenshots/${encodeURIComponent(step.screenshot)}` : null;
  return `<details${step.status === 'failed' ? ' open' : ''}>
<summary>${badge(step.status)} <b>${escapeHtml(step.keyword)}</b> ${escapeHtml(step.text)}
<span class="time">${step.activities.length} activities · ${seconds(step.durationMs)}</span></summary>
<ul>${step.activities.map(renderActivity).join('')}</ul>
${step.url ? `<p class="url">Page: ${escapeHtml(step.url)}</p>` : ''}
${step.error ? `<pre>${escapeHtml(step.error)}</pre>` : ''}
${shot ? renderScreenshot(shot, id) : ''}
</details>`;
}

function renderScenario(scenario: ScenarioReport, artifactsPath: string, index: number): string {
  const link = (folder: string, file: string | undefined, label: string): string =>
    file ? `<a href="${artifactsPath}/${folder}/${encodeURIComponent(file)}">${label}</a>` : '';
  return `<section>
<h2>${badge(scenario.status)} ${escapeHtml(scenario.name)}</h2>
<p class="url">${escapeHtml(scenario.feature)} · ${escapeHtml(scenario.uri)}:${scenario.line} ·
${escapeHtml(scenario.tags.join(' '))} · ${seconds(scenario.durationMs)}
${link('videos', scenario.video, 'Video')} ${link('traces', scenario.trace, 'Trace')}</p>
${scenario.error ? `<pre>${escapeHtml(scenario.error)}</pre>` : ''}
${scenario.steps.map((step, i) => renderStep(step, artifactsPath, `shot-${index}-${i}`)).join('')}
</section>`;
}

/** A self-contained page: no scripts, no external assets other than this run's artifacts. */
export function renderHtml(report: TestReport): string {
  const count = (status: string): number => report.scenarios.filter((s) => s.status === status).length;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cricbuzz Live Scores — Execution Report</title>
<style>
body{font:14px/1.5 -apple-system,'Segoe UI',sans-serif;background:#0f1115;color:#e4e6eb;max-width:1000px;margin:24px auto;padding:0 16px}
section{background:#171a21;border:1px solid #272b35;border-radius:10px;padding:14px 16px;margin-bottom:14px}
h1{font-size:19px}h2{font-size:15px;margin:0}
details{border-top:1px solid #272b35;padding:8px 0}summary{cursor:pointer}
ul{list-style:none;margin:8px 0;padding:0 0 0 18px}
li{display:grid;grid-template-columns:70px 1fr 70px;gap:8px;padding:3px 0;font-size:13px;overflow-wrap:anywhere}
.kind,.time,.url{color:#8b90a0;font-size:12px}summary .time{float:right}
em{display:block;color:#ef5b5b}li.failed b{color:#ef5b5b}
pre{white-space:pre-wrap;color:#ef5b5b;font-size:12px}
img{display:block;border:1px solid #272b35;border-radius:6px}
button{font:inherit;cursor:pointer}
.thumb{background:none;border:0;padding:0;cursor:zoom-in}.thumb img{max-width:360px}
.viewer{background:#171a21;color:#e4e6eb;border:1px solid #272b35;border-radius:10px;padding:12px;max-width:92vw;max-height:92vh}
.viewer::backdrop{background:rgba(0,0,0,.8)}
.viewer img{max-width:100%;max-height:calc(92vh - 70px)}
.close{display:block;margin:0 0 8px auto;background:#272b35;color:#e4e6eb;border:0;border-radius:6px;padding:6px 14px}
a{color:#4f8cff}
.badge{font-size:11px;text-transform:uppercase;border-radius:999px;padding:1px 8px;border:1px solid currentColor;color:#e0b23c}
.badge.passed{color:#35c470}.badge.failed{color:#ef5b5b}
</style></head><body>
<h1>Cricbuzz Live Scores — Execution Report</h1>
<p class="url">Generated ${escapeHtml(report.generatedAt)} · ${report.scenarios.length} scenario(s) ·
${count('passed')} passed · ${count('failed')} failed · ${count('skipped')} skipped · ${count('undefined')} undefined</p>
${report.scenarios.map((s, i) => renderScenario(s, report.artifactsPath, i)).join('')}
</body></html>`;
}
