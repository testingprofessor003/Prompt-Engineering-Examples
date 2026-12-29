import path from 'node:path';

// dashboard/server/src -> dashboard/server -> dashboard -> repo root
export const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');
export const CUCUMBER_BIN = path.join(REPO_ROOT, 'node_modules', '.bin', 'cucumber-js');
export const RUNS_DIR = path.join(REPO_ROOT, 'reports', 'runs');
export const SCHEDULES_FILE = path.join(REPO_ROOT, 'reports', 'schedules.json');
