# Server: next version

**Unreleased.**

## For the team

- Server tests no longer fail at random under load: longer hook timeouts where the app is imported, waits on real conditions instead of fixed sleeps, frozen clocks for rate-limit tests, and separate client addresses per test. 8 server suites in parallel all pass. (`adebd1a`)
