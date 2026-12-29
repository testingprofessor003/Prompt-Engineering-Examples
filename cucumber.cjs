/**
 * Cucumber.js profile configuration.
 * - "default": only the navigation feature, which has real step definitions wired up.
 *   This is what `npm test` runs, and is expected to go green.
 * - "full": every feature file under specs/features, for visibility into which
 *   scenarios still need step definitions (run with --dry-run; see package.json's
 *   "test:dry-run:all" script). Most of these are NOT yet automated.
 * - "ui": used by the dashboard server (dashboard/server) to run a caller-chosen
 *   set of scenarios. The report folder is per-run, taken from REPORT_DIR, so
 *   history runs don't overwrite each other.
 */
const common = {
  requireModule: ['tsx/cjs'],
  require: ['src/support/**/*.ts', 'src/steps/**/*.ts'],
  // Console output only: the report is this project's own (src/support/reportHooks.ts).
  format: ['progress-bar', 'summary'],
  formatOptions: { snippetInterface: 'async-await' },
};

module.exports = {
  default: {
    ...common,
    paths: ['specs/features/01-live-scores-navigation.feature'],
  },
  full: {
    ...common,
    paths: ['specs/features/**/*.feature'],
    format: ['progress-bar'],
  },
  ui: {
    requireModule: common.requireModule,
    require: common.require,
    formatOptions: common.formatOptions,
    // "progress" (not "progress-bar", which needs a TTY) so the dashboard gets
    // incremental output as steps run, instead of only a block at the end.
    format: ['progress', 'summary'],
  },
};
