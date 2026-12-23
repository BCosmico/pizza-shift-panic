# Recorded courses for tests

Status — In progress, 2026-12-23.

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

Slice Trail is on the unmerged branch `dev-team/slice-trail-7f3a`. Recordings do not need it to land first: they carry no `sliceTrail`, which is what those tests expect. When it lands, the re-seeded seeds, scores and `?slices=0` additions in the five spec files should be dropped in favor of the recorded versions.

## Execution slices

| Slice | Tier | Files | Goal | Done check | Status |
| --- | --- | --- | --- | --- | --- |
| S1 Recording format and loader | planner | src/stage.ts, src/course-fixture.ts, src/main.ts, tests/support/fixtures.ts, tests/record-courses.ts | A recorded course equals the generated one | Node test compares them; golden replays unchanged | todo |
| S2 Move the specs | planner | the five specs, visual-polish.test.ts | No seed-dependent layout in them | `npm test`, `npm run test:e2e` | todo |
| S3 Cap the customer sweep | planner | tests/support/customer-ride.ts | Each shard under 20 s | `npm test` timings | todo |

## Acceptance

- [ ] All suites pass with no assertion, score or route changed.
- [ ] The converted specs pass with Slice Trail merged in, without re-seeding.
