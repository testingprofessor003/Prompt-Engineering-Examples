/* eslint-disable no-console */
const prefix = (level: string) => `[${new Date().toISOString()}] [${level}]`;

export const logger = {
  info: (message: string): void => console.log(`${prefix('INFO')} ${message}`),
  warn: (message: string): void => console.warn(`${prefix('WARN')} ${message}`),
  error: (message: string): void => console.error(`${prefix('ERROR')} ${message}`),
};
