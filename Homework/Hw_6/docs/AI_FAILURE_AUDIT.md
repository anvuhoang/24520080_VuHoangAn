# AI_FAILURE_AUDIT.md — Lab 6 · Homework 6

| # | Where | What went wrong | How found | Fix |
| - | ----- | --------------- | --------- | --- |
| C1 | Tests of `relegationGap`, API seed test | Two expectations assumed a table order that the code (correctly) did not produce: "second from the bottom" was counted from the wrong end of a hand-written table. | Failing unit and API tests. | The tests were corrected, not the rule; the rule's own tests (position, tie on points, we are that team, fewer than three teams) stayed. |
| C2 | `useLiveState` | `open = () => new EventSource(...)` as a default parameter is a new function on every render; the effect depends on it, so the stream would be closed and reopened on each render. | Reading the effect's dependencies against `react-hooks/exhaustive-deps`. | A module-level function; a test asserts one source for two renders. |
| C3 | End-to-end tests | One server serves all tests and the streak follows the dates; a "reset" win dated before earlier defeats did not reset anything. Two tests failed. | First Playwright run. | Every recorded result gets a later day than the one before. |
| C4 | Production build | The first build was one 790 kB script, uncompressed: Lighthouse performance 0.70 (LCP 4.9 s). | Lighthouse report. | Sentry is imported dynamically only with a DSN; the API compresses responses except the event stream (tested). Performance 1.00. |
| C5 | Design | A dashed "relegation line" in the table implied a rule the brief never gave. | Review. | Removed; only the gap to the team second from the bottom is shown. |
| C6 | `.github/workflows/ci.yml` | The job name `${{ matrix.project }}: typecheck, …` has a `: ` inside an unquoted YAML value. GitHub could not read the file, so the run failed with no job at all. | The run on GitHub (0 jobs); then a YAML parser on the committed file (error: bad indentation of a mapping entry). | The name is quoted; the fixed file parses. Lesson: parse a workflow before pushing it. |
| C7 | Render deploy | The Lighthouse score on the live URL (performance 98) is lower than the local one (100): network and a sleeping free service. | Lighthouse on the live URL. | Recorded as is, not rounded up. |

## Not proven

- The deployed site, and a real event arriving in Sentry.
- Behaviour under many visitors: every stream holds one connection; there is no limit.

## Mutation check of the rules

Six one-line changes to `contracts/src/football.ts` (streak breaks on a win instead of a defeat; same-day tie-break by id removed; wrong end of the table for "second from the bottom"; delta reversed; goals-scored tie-break removed; streak counts by 2) were each made and the contract tests run. All six were caught (8, 1, 5, 3, 1 and 7 failing tests). The file was restored; 25 tests pass.
