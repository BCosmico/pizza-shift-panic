# Recorded courses for tests

Status — Done, 2026-12-23, merged to `main` (no version release: tests and a test hook only).

Browser tests pinned seeds, so any change to course generation broke them: adding the Slice Trail bonus ramp broke ten tests across five spec files. More layout changes are planned (Cloud Hop, further mega events). Tests about the HUD, delivery, tips, combos and effects now drive **recorded courses**: courses saved as data, which generation changes cannot reach.

## Decisions

- **Record whole courses, not switches.** A `?slices=0` switch would cover only Slice Trail, and each later layout feature would need another one. A recording also survives new sections, hazard changes and event placement changes.
- **Recordings come from today's generator**, so scripted routes, scores and assertions stay unchanged.
- `tests/fixtures/courses/<name>.json` holds one seed's courses. `npm run test:record` writes only missing files, so a routine run cannot replace a recording with a newly generated layout.
- The game loads recordings only in an automated browser (`navigator.webdriver`), and such a run counts as a playtest, like `?eventAt=`.
- A course stores its road profile (`Course.shape`), from which the road's functions are rebuilt. Frozen recordings keep their curves and hills when section profiles change.
- A new field on `Course` must be optional for the simulation and renderer, or the recordings need it added. A Node test enforces the choice.

## Scope

Recorded:

- `ads.spec.ts`, the complete keyboard delivery in `browser.spec.ts`, `combo.spec.ts`, `delivery-overhaul.spec.ts` and `visual-polish.spec.ts`.
- The replay and touchdown checks in `visual-polish.test.ts`, which test that the simulation is unchanged, not the layout.

Still generated, on purpose, so generation stays exercised: the bridge, crane, train, beach, orders, garage, unlocks, portal and results specs, the event sighting tests in `browser.spec.ts`, and the Node layout, route and golden layout tests.

Broad sweeps: the customer entry sweep (about 60 s in each of four files) samples two courses of every district, bay side and bay kind from seeds 0 to 100 instead of all 202 courses. Entries, speeds and limits are unchanged.

## Dependency on Slice Trail

Slice Trail is on the unmerged branch `dev-team/slice-trail-7f3a`, which re-seeded the failing tests in `3f971bf`. This change does not need it to land first. Whichever lands second resolves the conflicts this way:

- `tests/ads.spec.ts`, `browser.spec.ts`, `combo.spec.ts`, `delivery-overhaul.spec.ts`, `visual-polish.spec.ts` and `tests/golden/replays.json`: take the recorded versions.
- `src/main.ts`: keep both hooks, and count recordings as a playtest next to `?slices=`.
- `src/stage.ts`: keep the Slice Trail block, then `RoadShape`, `roadShape`, the recorded-course wrapper and `generateCourse`.

## Execution slices

| Slice | Tier | Files | Goal | Done check | Status |
| --- | --- | --- | --- | --- | --- |
| S1 Recording format and loader | planner | src/stage.ts, src/course-fixture.ts, src/main.ts, tests/support/courses.ts, tests/record-courses.ts | A recorded course equals the generated one | Node test compares them; golden replays unchanged | done |
| S2 Move the specs | planner | the five specs, visual-polish.test.ts | No seed-dependent layout in them | `npm test`, `npm run test:e2e` | done |
| S3 Cap the customer sweep | planner | tests/support/customer-ride.ts | Each shard under 20 s | `npm test` timings | done |

## Acceptance

- [x] All suites pass with no assertion, score or scripted route changed.
- [x] The converted specs pass with Slice Trail merged in, without re-seeding.

## Checks

Windows 11, Node 24, 2026-12-23.

- `npm test` 446/446 and `npm run build`. The golden replay hashes match the recorded courses without re-recording.
- `npm run test:e2e`: 70 passed, 5 skipped in two full runs on the final code.
- Scratch merge with `3f971bf`, resolved as above: `npm test` 470/470, and the five converted spec files 37/37 in Chromium.
- Customer sweep: each file takes 10 to 16 s inside `npm test`, down from about 60 s.

## Still open

Real-time browser tests are flaky when the machine is busy, here while another session ran Playwright:

- `ads.spec.ts` waits 5 s for a 2.5 s countdown. Load and countdown times match `main` with a recording loaded.
- The coin poll in `delivery-overhaul.spec.ts` ("driving gains") failed 13 of 20 repeats here and 14 of 20 on `main`.
- Full runs under load also failed other tests, including one this change does not touch.

After merging `main` with Cloud Hop (v0.38.0): `npm test` 473 pass with one `todo` from Cloud Hop, `npm run build`, and `npm run test:e2e` 70 passed, 5 skipped. No recording or assertion changed.

Before that merge, three full runs of `main` passed, against two of five complete runs on this branch. The `main` runs were not made at the same time, so load was not controlled.
