/** Re-renders index.html from a report.json: `npm run report:html [-- <reportDir>]`. */
import fs from 'node:fs';
import path from 'node:path';
import { logger } from './logger';
import type { TestReport } from './types';
import { writeHtml } from './writeReport';

const reportDir = path.resolve(process.argv[2] ?? 'reports/latest');

try {
  const report = JSON.parse(fs.readFileSync(path.join(reportDir, 'report.json'), 'utf8')) as TestReport;
  logger.info(`HTML report generated at ${writeHtml(reportDir, report)}`);
} catch (error) {
  logger.error(`Failed to generate HTML report: ${(error as Error).message}`);
  process.exitCode = 1;
}
