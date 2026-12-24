# Verifying a UI task against the design

Unit tests of DOM text do not show a screen. A UI task is done when screenshots of every state match the approved frames and the user has seen them.

## Setup (once per project, ask before adding dependencies)
- `@playwright/test` as a dev dependency, plus `npx playwright install chromium`. Optional: `@axe-core/playwright` for an accessibility scan. Tests in `tests/visual/`, run with `npx playwright test`.
- Playwright starts the app itself (`webServer` in `playwright.config.ts`, the dev command) and drives it like a user: `setInputFiles` for a file picker, `page.route` to stub the network, clicks and keys for the flow. No demo route in the app.
- Screenshots go to `test-results/` or `screenshots/` (git-ignored); only approved baselines, if any, are committed (`tests/visual/*-snapshots/`).

## Per UI task
1. Read the task's frames in `design/` and DESIGN.md (tokens, states, microcopy).
2. Write a Playwright test that reaches **every state the task covers** (first visit, loading, populated, empty, error, the edge cases) at **each width in DESIGN.md**, and saves a screenshot per state.
3. Look at each screenshot yourself next to the matching `design/` frame (read both images) and list differences: hierarchy, spacing, type, colour, copy, overflow, focus ring. Fix until none matter. Say what you compared; never say "matches" without having looked.
4. Keyboard check: tab through the screen, confirm a visible focus on every control and a sensible order; with the axe scan, no serious or critical violations.
5. Put the screenshots in the PR (or a path in the PR body) and **ask the user to approve the UI** before the PR is merged. A UI task is not Done on passing tests alone.

## Acceptance checks to add to every UI task
- [ ] Screenshots of each state at each width, taken by Playwright, compared with `design/<frame>.png`; differences listed and resolved or accepted by the user
- [ ] Keyboard path and focus visible; no serious axe violations
- [ ] The user approved the screenshots

## Reviewing agents
The `review` agents cannot see a screen. Give them the screenshots' paths only as context; they check the code and tests, and the author (or the user) judges the pixels.
