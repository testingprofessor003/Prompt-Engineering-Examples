import fs from 'node:fs';
import path from 'node:path';
import { renderHtml } from './renderHtml';
import type { ScenarioReport, TestReport } from './types';

export function writeHtml(reportDir: string, report: TestReport): string {
  const htmlPath = path.join(reportDir, 'index.html');
  fs.writeFileSync(htmlPath, renderHtml(report), 'utf8');
  return htmlPath;
}

/** Rewritten after every scenario, so a stopped run still leaves a report of what finished. */
export function writeReport(reportDir: string, artifactsDir: string, scenarios: ScenarioReport[]): void {
  fs.mkdirSync(reportDir, { recursive: true });
  const report: TestReport = {
    generatedAt: new Date().toISOString(),
    artifactsPath: path.relative(reportDir, artifactsDir).split(path.sep).join('/'),
    scenarios,
  };
  fs.writeFileSync(path.join(reportDir, 'report.json'), JSON.stringify(report, null, 2), 'utf8');
  writeHtml(reportDir, report);
}
