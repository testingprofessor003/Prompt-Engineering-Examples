// Minimal, standalone Cucumber config used only for the dashboard's catalog
// dry-runs, so they never merge with the project's real cucumber.cjs (which
// would otherwise append its own `paths`/`format` and clobber
// reports/json/cucumber-report.json).
module.exports = { default: {} };
