import path from 'node:path';
import { logger } from './logger';

const jsonDir = path.resolve(process.cwd(), 'reports/json');
const reportPath = path.resolve(process.cwd(), 'reports/html');

async function main(): Promise<void> {
  const { generate } = await import('multiple-cucumber-html-reporter');

  generate({
    jsonDir,
    reportPath,
    openReportInBrowser: false,
    metadata: {
      browser: { name: process.env.BROWSER ?? 'chromium', version: 'latest' },
      device: 'Local test machine',
      platform: { name: process.platform, version: process.version },
    },
    customData: {
      projectName: 'Cricbuzz Live Scores E2E',
      environment: process.env.BASE_URL ?? 'https://www.cricbuzz.com',
    },
  });

  logger.info(`HTML report generated at ${reportPath}`);
}

main().catch((error) => {
  logger.error(`Failed to generate HTML report: ${(error as Error).message}`);
  process.exitCode = 1;
});
