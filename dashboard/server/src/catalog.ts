import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CUCUMBER_BIN, REPO_ROOT } from './paths';
import type { Catalog, FeatureEntry, ScenarioEntry } from './types';

const FEATURES_DIR = path.join(REPO_ROOT, 'specs/features');
// cucumber-js joins this onto `cwd` (REPO_ROOT) rather than resolving it as an
// absolute path, so it must be given relative to REPO_ROOT.
const DRY_RUN_CONFIG = path.relative(REPO_ROOT, path.join(__dirname, '..', 'dry-run.cucumber.cjs'));

async function listFeatureFiles(): Promise<string[]> {
  const entries = await fs.readdir(FEATURES_DIR, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.feature'))
    .map((entry) => path.posix.join('specs/features', entry.name))
    .sort();
}

interface DryRunStep {
  keyword: string;
  hidden?: boolean;
  match?: { location: string };
}

interface DryRunElement {
  id: string;
  keyword: 'Scenario' | 'Scenario Outline' | string;
  line: number;
  name: string;
  tags?: { name: string }[];
  steps: DryRunStep[];
  type?: string;
}

interface DryRunFeature {
  uri: string;
  name: string;
  tags?: { name: string }[];
  elements: DryRunElement[];
}

function isAutomated(element: DryRunElement): boolean {
  return element.steps
    .filter((step) => !step.hidden)
    .every((step) => Boolean(step.match));
}

async function dryRunOneFile(uri: string): Promise<FeatureEntry> {
  const tmpJson = path.join(os.tmpdir(), `cucumber-dry-run-${randomUUID()}.json`);

  const exitInfo = await new Promise<{ code: number | null; stderr: string }>((resolve) => {
    const child = spawn(
      CUCUMBER_BIN,
      [
        uri,
        '--config',
        DRY_RUN_CONFIG,
        '--require-module',
        'tsx/cjs',
        '--require',
        'src/support/**/*.ts',
        '--require',
        'src/steps/**/*.ts',
        '--dry-run',
        '--format',
        `json:${tmpJson}`,
      ],
      { cwd: REPO_ROOT, env: { ...process.env, FORCE_COLOR: '0' } },
    );

    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('close', (code) => resolve({ code, stderr }));
  });

  let raw = '';
  try {
    raw = await fs.readFile(tmpJson, 'utf8');
  } catch {
    // file wasn't written at all (e.g. cucumber crashed before the formatter ran)
  } finally {
    await fs.unlink(tmpJson).catch(() => undefined);
  }

  if (!raw.trim()) {
    const message = exitInfo.stderr.trim() || `cucumber-js exited with code ${exitInfo.code}`;
    return { uri, name: uri, tags: [], scenarios: [], parseError: message };
  }

  let parsed: DryRunFeature[];
  try {
    parsed = JSON.parse(raw) as DryRunFeature[];
  } catch (error) {
    return { uri, name: uri, tags: [], scenarios: [], parseError: (error as Error).message };
  }

  const feature = parsed[0];
  if (!feature) {
    return { uri, name: uri, tags: [], scenarios: [] };
  }

  const scenarios: ScenarioEntry[] = feature.elements.map((element) => ({
    id: `${feature.uri}:${element.line}`,
    uri: feature.uri,
    line: element.line,
    name: element.name,
    type: element.keyword === 'Scenario Outline' ? 'Scenario Outline' : 'Scenario',
    tags: (element.tags ?? []).map((tag) => tag.name),
    automated: isAutomated(element),
  }));

  return {
    uri: feature.uri,
    name: feature.name,
    tags: (feature.tags ?? []).map((tag) => tag.name),
    scenarios,
  };
}

export async function buildCatalog(): Promise<Catalog> {
  const files = await listFeatureFiles();
  const features = await Promise.all(files.map((file) => dryRunOneFile(file)));
  return { generatedAt: new Date().toISOString(), features };
}
