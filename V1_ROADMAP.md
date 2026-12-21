# Pizza Panic Shift v1.0 release roadmap

Based on the v0.17.0 review, 14 December 2026. This is the working checklist for the first commercial browser release.

**Goal** — Get 100 unfamiliar players to try the game, measure voluntary retries and returns, and learn whether continued development can pay for itself. Start testing now. The first milestone is five uncoached players, then 20 independent testers before commercial submission.

The strongest pitch is simple steering through spectacular chaos. The truck and Street Collapse are the most distinctive moments. At review time, results showed shift statistics and offered a retry, but players had little permanent progress to come back to. Prioritize a satisfying second shift and a reason to return tomorrow.

## How to use this file

1. Read [AGENTS.md](AGENTS.md) and [GAME_SYNTAX.md](GAME_SYNTAX.md). Check the current implementation before starting. The baseline above will age.
2. Pick a task ID within the requested scope. Start with **C1** for playtesting and use the [local session report](README.md#local-playtest-report). Work on onboarding, device checks and measurement alongside progression.
3. Keep the simulation deterministic and independent of browser storage, dates, network calls and platform SDKs. Preserve steering-only controls, ordinary random shifts and fast retries.
4. Check a box once its acceptance criteria are verified. Add a row to the [evidence log](#evidence-log) with the task ID, build, checks, result and remaining gaps. Leave partially verified items open. Keep player identities out of the repository.
5. Treat the proposed tuning values, milestones and business scenarios as hypotheses. Record changes and their rationale. Preparing a submission is separate from publishing it.

## Release checklist

### Gameplay

- [ ] **G1 · First delivery without coaching.** Teach automatic acceleration, steering, cyan escape ramps, gold bay alignment, crash penalties and the next delivery through brief contextual cues. Observe first-time players during the opening 30 seconds, including the truck. Aim for four of five to deliver by attempt three. Repeat after tuning.
- [x] **G2 · Four distinct major events.** Count the truck and Street Collapse toward four. Add two encounters with different decisions, visible warnings and recoverable failures. Candidates include a rising drawbridge, runaway tram, swinging cargo, flooding, a rolling pizza sign or a train crossing. Document activation by delivery and test success, failure and retry for each. Preserve existing odd/even encounters unless explicitly redesigning them.
- [ ] **G3 · Two visually distinct neighborhoods.** Keep Downtown and add a recognizable second district, such as a neon night market with carts or industrial docks with cranes. Reuse course generation. Check both districts in different conditions, the connector, hazard contrast and mobile performance. A third district can follow.
- [x] **G4 · Fast, satisfying retry.** Measure from retry input to responsive steering, including countdown. Target under two seconds. Verify keyboard, touch and gamepad, fresh clock, cleared transient effects and a fresh ordinary seed. Daily retries keep their seed.
- [ ] **G5 · Fair collisions.** Verify visible geometry against actual collision bounds at road edges, ramps, traffic, gaps and the bay. Make it clear what caused a hit, how much time was lost and where control resumes. Reproduce reported failures using seed, delivery, variant and input sequence.

### Retention and progression

2026-12-20 local verification for G1 and R1–R6. The [progression plan](plans/PROGRESSION_REPLAYABILITY_PLAN.md) adds six optional orders from delivery two, two helmets, two boxes and eight shift titles. Steering replays on seeds 14, 4 and 2 win all six order types. Tests cover daily and order payouts together, a single 75 to 150 tip boost, legacy inventory and award priority. Chromium and Firefox checks cover purchases, canceled previews, reload, matching scores with equipped gear, and results at 360×640 and 640×320. First-time player observations remain open.

- [x] **R1 · Persistent personal records.** Save high score, most consecutive deliveries, biggest jump, longest shift, fastest completed delivery, lifetime pizzas and perfect escapes. Define timing and tie rules. Test reloads, manual restarts, invalid or unavailable storage and repeated results rendering. Count each completed event once.
- [x] **R2 · Earnable tips.** Award tips for deliveries, shortcuts, clean escapes, close calls and achievements. Show a breakdown. Define when tips are banked and test that retrying, reloading or reopening results cannot duplicate rewards. Aim for a first unlock within five minutes of typical play.
- [x] **R3 · Eight unlockable cosmetics.** Provide at least eight earned items in addition to the starter scooter. Preview, buy, equip and persist selections. Extend R6 to show the tip gap to the next cosmetic and handle a complete collection. Verify insufficient funds, duplicate purchases and identical handling, visibility and scoring across cosmetics.
- [x] **R4 · Daily seeded challenge.** Give everyone the same daily route sequence and objective for a given build. Derive a seed from a documented UTC date and rules version outside the simulation. Keep an active shift stable across midnight. Test same-seed retries through all G4 controls, day rollover, local daily records and one-time rewards. Example goal — five deliveries without crashing for 500 tips.
- [x] **R5 · Fifteen achievements.** Define at least 15 testable conditions covering first successes, mastery and lifetime totals. Test boundaries and one-time awards. Show earned and upcoming achievements. Avoid incentives to deliberately crash during ordinary playtests.
- [x] **R6 · Results show progress.** Show pizzas, score, personal bests, biggest jump, tips earned and the amount remaining to the next unlock. Keep Play Again immediately accessible. Verify zero deliveries, new records, all items unlocked and small screens.

### Presentation

- [x] **P1 · Original soundtrack.** Add a recognizable menu theme and arcade driving music. Try a low-time variation and delivery or record jingles. Preserve audible warnings, mute controls and pause/resume behavior. Verify looping across course changes.
- [x] **P2 · Polished menu and garage.** Keep starting a normal shift obvious and quick. Make daily play, records and cosmetic selection discoverable. Verify focus, touch targets, orientation changes and returning from the garage with a controller.
- [x] **P3 · Record celebrations.** Compare against the previous best before saving. Trigger a brief visual and audio response once per milestone. Respect reduced motion and mute, keep hazards readable and show the final improvement on the results screen.
- [ ] **P4 · Commercial thumbnail.** Produce a small-size-readable image with the courier and scooter in front, flying pizza, truck or collapsing road behind, and strong orange, yellow and cyan contrast. Check at actual portal tile size. Save source, export and usage rights.
- [ ] **P5 · Short gameplay trailer.** Record representative gameplay. Open with the truck or collapse, then show steering, a risky jump and a successful delivery. Prepare a 10–20 second vertical cut for short-form video. Verify readability without sound and rights to the audio.

- [x] **P6 · Arcade HUD redesign.** Angled Time and Score plates with centered labels, a dial-style speedometer, one segmented Delivery strip and a red low-time state with a reduced-motion fallback. The boost meter and score leading zeros are gone. Presentation only. Plan in [HUD_REDESIGN_PLAN.md](plans/HUD_REDESIGN_PLAN.md), concepts in [art/hud/concepts](art/hud/concepts/README.md).

- [x] **P7 · Delivery overhaul.** Longer, visible delivery bay with an overshoot hint, a shorter delivery beat, a customer who catches the pizza, three rider win poses chosen from the seed, and a tips plate under the score with a coin shower for delivery tips once the scooter stops. Perfect-landing bonus is out of scope. Plan in [DELIVERY_OVERHAUL_PLAN.md](plans/DELIVERY_OVERHAUL_PLAN.md), mock in [art/delivery/tips-burst-mock.html](art/delivery/tips-burst-mock.html). Supports G1 and G5.

### Commercial readiness

- [ ] **C1 · At least 20 independent playtesters.** Begin with the five-player protocol in [TASKS.md](TASKS.md). Record the first point of confusion, route, contacts, missed bays, finish times and retries. Fix the biggest issue and repeat with fresh players. Include touch and desktop. Separate prompted attempts from voluntary retries.
- [x] **C2 · Initial gameplay analytics.** Define the events and denominators below. Verify a complete session, including timeout, retry and tab hiding, against the expected counts. Document data collected, retention, privacy choices and platform restrictions before enabling collection.
- [ ] **C3 · Device performance.** Target stable 60 FPS at 1080p on a representative desktop and at least 30 FPS on representative lower-end phones. Record frame pacing during both major events and transitions. Test Android Chrome, iPhone Safari, both orientations, slower connections, Sharp and Retro, and two physical controller families. Consider suggesting Retro after sustained frame drops.
- [x] **C4 · Commercial rights review.** Inventory models, textures, fonts, generated assets, music, sound, libraries and marketing materials. Record origin, applicable license, commercial permissions and required attribution. Check the game name and publisher requirements. Flag unclear rights for resolution.
- [ ] **C5 · Portal-compatible build.** Verify embedded sizing, focus, audio, pause, storage fallback, loading and restart in the target portal's QA environment. Let CrazyGames handle fullscreen in its build. Preserve standalone behavior and relative asset URLs for GitHub Pages.
- [x] **C6 · Advertising integration plan.** Document eligible placements, frequency limits, pause/resume handling, reward confirmation and failure recovery. Test with simulated callbacks, including duplicate, cancelled and unavailable ads. Preserve a playable ad-free path.
- [ ] **C7 · CrazyGames submission prepared.** Recheck current requirements, assemble the tested build, title, description, controls, thumbnail, trailer, rights notes and QA results. Record outstanding issues and the submission decision. Track actual launch and results separately.

## Pending before CrazyGames submission (historic, 2026-12-15)

*Historic snapshot taken at v0.23.0 and kept for context. The release in step 1 shipped long ago. Use the checklist above and the evidence log for current status.*

Open checklist items: G1, G3, G5, P4, P5, C1, C3, C5, C7. Done in the working tree and not yet released: C4, C6 and the C5 groundwork.

| Order | Work | Tasks | Blocked by |
| --- | --- | --- | --- |
| 1 | Release the working tree as v0.24.0 (portal pause and audio resume, rewarded tip boost off by default, LICENSE portal grant, notices). | C4, C5, C6 | Your go-ahead to commit |
| 2 | Build the CrazyGames SDK adapter: gameplay start and stop, ad mute and pause, rewarded callbacks, optional data module. Then set `ADS_ENABLED`. | C6, C7 | Exclusivity and Basic or Full launch decision |
| 3 | Run the build in the CrazyGames QA tool on desktop and phones. Check focus loss, audio resume on iOS, mobile controls without touch detection, and the GitHub feedback link against Developer Terms 10.2. | C5 | Developer Portal account |
| 4 | Run 20 independent playtests with touch and desktop, fix the biggest issue, repeat. | C1, G1 | Human testers |
| 5 | Measure frame pacing on desktop and lower-end phones, including both major events, then Sharp and Retro. | C3, G3 | Physical devices |
| 6 | Fairness pass on hazard and ramp geometry. Finish the second neighborhood. | G5, G3 | None |
| 7 | Make the thumbnail and a 10 to 20 second trailer, then assemble the submission pack. | P4, P5, C7 | Steps 2 to 5 |

Decisions for the owner: optional two-month CrazyGames exclusivity (50% more compensation) versus staying non-exclusive; launching Basic (no ads, no revenue share) first versus Full; interstitials stay out.

Accepted C4 risks: copyright status of AI output, the music model's training-data claims, a basic-only title search. See [RIGHTS.md](RIGHTS.md).

## Implementation notes

| Area | Start here | Important checks |
| --- | --- | --- |
| Records, tips, achievements | [progression](src/progression.ts), [records](src/records.ts), [tips](src/tips.ts), [achievements](src/achievements.ts), [results](src/results.ts) | Capture outcomes before the course resets or a new run replaces it. Keep the existing versioned save readable when adding garage purchases. |
| Results, garage, onboarding | [index.html](index.html), [src/style.css](src/style.css), [src/main.ts](src/main.ts) | Keep reward calculations out of render loops. Test keyboard, gamepad and touch. |
| Daily routes and events | [src/stage.ts](src/stage.ts), [src/game.ts](src/game.ts), [src/atmosphere.ts](src/atmosphere.ts) | Pass the chosen seed into `createRun`. Check section 0, later deliveries and the flat connector. Keep cues, collision and rendering aligned. |
| Districts, effects and audio | [art guide](art/README.md), [src/world.ts](src/world.ts), [src/wipeout.ts](src/wipeout.ts), [src/audio.ts](src/audio.ts) | Check visibility in adverse weather, streaming cost, reduced motion and cue priority. |
| Verification | [simulation tests](tests/game.test.ts), [browser configuration](playwright.config.ts) | Use Node 24, `npm ci` for setup, `npm test` for gameplay, `npm run build` for types and bundle, and `npm run test:e2e` for rendering, HUD or input. Record physical tests separately. |

### Starting points for balancing

At v0.17.0 the first clock was 32 seconds, falling to 29. Clean automated routes took about 22.4 seconds on the main road and 21.4 through the alley. A wipeout cost two seconds plus lost speed, and missing the bay cost six seconds plus the reapproach. Observe human attempts before changing these values.

The v0.19.0 garage uses eight paint finishes, with prices in [unlocks.ts](src/unlocks.ts). Earlier ideas for future accessories follow. Starter red scooter free. Trial prices in tips — mint scooter 250, racing helmet 500, taxi scooter 1,000, neon scooter 2,000, golden pizza box 5,000 and legendary scooter 10,000. Add at least two more earned items, such as a courier jacket and a checkerboard helmet. Adjust prices against measured time to first unlock.

Achievement ideas include First Slice (first delivery), Still Hot (10 seconds left), Air Delivery (high jump), Rush Hour (five consecutive deliveries), Employee of the Month (100 lifetime pizzas), No Pineapple (finish a shift with a delivery and no vehicle hits) and Unpaid Overtime (15 consecutive deliveries).

## Measurement and launch decisions

Track page or portal entry, start, first steering input, encounter outcome, shortcut choice, wipeout, missed bay, delivery, timeout, retry, unlock and active playtime. Include build, input type, delivery number and relevant variant when available. Use aggregate reporting where possible. Exclude hidden-tab time, automated runs and developer sessions. Report sample sizes and observation windows.

These are internal targets for evaluation. Portal acceptance criteria and actual results may differ.

| Metric | Initial aim | Strong result |
| --- | ---: | ---: |
| Visitors starting gameplay | 80% | 90%+ |
| Mean active session time | 5 min | 10 min+ |
| Players voluntarily starting another shift after their first timeout | 65–70% | 80%+ |
| First-time players delivering on attempt one | 50–70% | Review difficulty if outside range |
| First-time players delivering by attempt three | 80% | 90%+ |
| Players completing at least three shifts in session one | 50% | Track trend |
| New players returning on day 1 | 15% | 25%+ |
| New players returning on day 7 | 5% | 10%+ |
| Sessions without a technical crash | 99% | 99.9%+ |

Use the full first-time cohort for completion rates, including early exits. Count manual restarts separately. For retention, use only cohorts old enough to have reached the measured day and a permitted way to recognize returns. Report unavailable measures as unknown.

Check how many players reach Street Collapse on delivery two. Compare exits by encounter, route, input type and device. If few players reach it, investigate the first truck, steering and bay before adding more late content. If players finish but rarely retry, test the results screen and first reward. If retries are healthy but returns are weak, test the daily challenge.

## Distribution, marketing and profit

Use GitHub Pages for independent testing and consider itch.io for feedback. Prioritize CrazyGames for commercial evaluation and explore Poki publishing terms before making commitments. Revisit mobile stores after browser retention is proven. A larger premium edition could justify Steam later.

At review time, [CrazyGames](https://docs.crazygames.com/) described an unmonetized 7–21 day Basic Launch evaluated on playtime, retention, conversion to gameplay and click-through rate. Full Launch enables monetization if selected. Recheck the [gameplay requirements](https://docs.crazygames.com/requirements/gameplay/) and current terms before submission.

Try short clips with hooks such as “The road disappeared, but the pizza must arrive” or “Can you deliver 10 pizzas without crashing?” Compare thumbnail clicks with actual starts and playtime. Show the real game in the first seconds.

### Monetization experiments after baseline testing

- Start with optional rewarded ads for double tips, a temporary cosmetic or a daily bonus. A possible continue grants eight seconds at a safe position once per shift. Keep continued runs out of competitive records.
- Consider interstitials only at natural breaks after several minutes of play. Protect the first session and measure the effect on retries. Never interrupt a delivery.
- Consider paid cosmetics or an ad-free edition only after demand and platform support are clear. Keep competitive performance independent of spending.

### Revenue assumptions

Budget for zero income until measured. Monthly developer ad revenue equals daily active players × monetized impressions per player per day × 30 × developer revenue per 1,000 impressions ÷ 1,000. Use actual paid impressions and the developer share after platform deductions.

At an illustrative two paid impressions per player daily and $2 developer revenue per 1,000 impressions, 1,000 daily players yield $120/month, 5,000 yield $600 and 10,000 yield $1,200. These are arithmetic examples. Geography, ad availability, session length, seasonality and terms can materially change results.

Track operating costs, asset purchases, promotion, development hours and taxes separately. Calculate profit after costs. Treat €500 and then €1,000 monthly revenue as milestones to investigate, with currency conversion documented. Avoid paid acquisition until measured player value supports it.

## Suggested sequence and scope

The original milestone sketch below is historical. Check the evidence log for what actually shipped. Follow [release instructions](AGENTS.md#versioning) when preparing actual versions.

| Proposed milestone | Focus |
| --- | --- |
| v0.18 | R1, R6 and first C1 sessions |
| v0.19 | R2, R3 and P2 |
| v0.20 | R4 and R5 |
| v0.21 | P1 and P3 |
| v0.22 | G2 and G3 |
| v0.23 | G1, G4 and G5 tuning based on playtests |
| v0.24 | C3 device verification and optimization |
| v0.25 | P4, P5 and C1–C7 commercial review |
| v1.0 | Review evidence, unresolved risks and distribution decision |

Start measurement, rights checks and device testing early. Suggested effort split — 35% progression and replayability, 25% playtesting and refinement, 15% visual variety and events, 15% distribution and marketing, 10% monetization preparation.

Defer multiplayer, open-world driving, complex physics, extensive campaigns, account infrastructure, online leaderboards, large batches of variants, paid advertising and console ports until player demand justifies them.

## Evidence log

| Date and build | Task IDs | Checks and observed results | Remaining gaps or decisions |
| --- | --- | --- | --- |
| 2026-12-14 · v0.17.0 review | Baseline | 69 simulation tests passed during review. Reviewed recorded Street Collapse footage. | Human retention and profitability remain unverified. |
| 2026-12-14 · v0.18.0 | P1, C4 audio only | [Original score, cue sources and provenance](art/audio/README.md). Two identical renders. Build and 69 simulation tests passed. 10 browser tests passed with 2 Firefox skips. Verified menu signal, mute and tab suspension in both browsers. Chromium seed 1250 played the truck warning, delivery jingle and collapse warning without restarting the backing track. An accelerated loop check confirmed output after the wrap, the low-time layer, timeout and retry. | The broader commercial rights review remains open. |
| 2026-12-14 · local comparison | P1, C4 audio only | Selected Market 1250 for the menu and results. Added tire squeal for harder grounded turns. Build and 69 simulation tests passed. 10 browser tests passed with 2 Firefox skips. Verified switching Coastline and Redline in a local Chromium game. Both music excerpts measured −16.3 LUFS. Both mixes of delivery seed 61 measured −17.1 LUFS. | Choose a driving track and adapt its low-time percussion. Check the generated material during the commercial review. |
| 2026-12-14 · local Redline build | P1, C4 audio only | Selected Redline as the sole driving track and matched its two-bar urgency layer to the 20-bar loop. [Recorded tire source and CC0 credit](art/audio/README.md#sources-and-rights). Production build and 69 simulation tests passed. 10 browser tests passed with 2 Firefox skips. Chromium started no tire sample on the straight, then started and stopped one during a turn. | Commercial review remains open. |
| 2026-12-14 · v0.18.1 | P1, C4 audio only | Added the [Freesound workflow and CC0 source inventory](art/audio/README.md#freesound-workflow). Verified reproducible assets, build, 69 simulation tests and 10 browser tests with 2 Firefox skips. Chromium seed 1250 triggered both recorded horns and tire squeal during the delivery. Seed 61 offline mix measured −17.1 LUFS and −3.8 dB true peak. | Broader commercial review remains open. |
| 2026-12-14 · v0.18.2 | P1 | Crossing car warning reduced 6.02 dB. Halved the collision horn layer and verified identical truck audio and gain. Reproducible audio, build and 69 simulation tests passed. Browser checks of the mix passed 10 tests with 2 Firefox skips. | Redline remains the driving theme. The two new demos are local only. |
| 2026-12-14 · working tree after v0.18.2 | R1, R2, R5 | 86 Node tests passed. Verified local profile reload, blocked and malformed storage, tally restart, one-time achievement payouts, 15 goals and ties. Automated steering earned 260 tips in 143.7 simulated seconds without achievement bonuses. See [save rules](README.md#records-tips-and-achievements). | Validate pacing with C1 testers. Spending arrives with R3. |
| 2026-12-14 · working tree after v0.18.2 | R6 | Production build passed. Chromium and Firefox verified zero pizzas, new records, tip details, portrait and landscape layouts, save stability and Play Again. Firefox also tested all achievements earned. The next unlock shows remaining achievement progress. | Add purchase progress when R3 provides cosmetic prices and ownership. |
| 2026-12-14 · working tree after v0.18.2 | G4 | 0.8 s retry countdown. Fixed slow-frame countdown drift. Full browser run passed 11 checks with 2 intentional Firefox skips and a missed countdown assertion. After observing the first frame directly, all 3 applicable input checks passed in a two-worker rerun. Chromium measured 885 ms keyboard, 845 ms simulated gamepad and 878 ms touch. Firefox measured 872 ms keyboard and 1462 ms simulated gamepad. | Test daily seed preservation with R4. |
| 2026-12-14 · v0.19.0 | R3, R6, P2 | 90 Node tests passed. Checked old saves, insufficient funds, duplicate purchases, re-equipping and full collection text. Chromium rendered nine distinct paint samples on the same panel of the scooter. Only the GLB enamel texture changes. Chromium and Firefox verified purchases, rotation, simulated controller Back, focus and reload. | Tune the prices from C1 observations. |
| 2026-12-14 · v0.19.0 | P3, G1 | Seed 1250 in Chromium produced a combined score and jump banner with one chime, zero chimes when muted and no animation under reduced motion. Tested ties and repeat improvements. The first run explains steering, cyan ramps, gold bays and the clock reset alongside existing hit penalties. | G1 stays open until four of five uncoached players deliver within three attempts. |
| 2026-12-14 · v0.19.0 | R4, G4 | UTC date and rules v1 select the route. Verified local bests, one-time payout, crash disqualification and rollover. Chromium and Firefox kept the original seed across midnight via keyboard, touch and simulated gamepad. See [daily rules](README.md#records-tips-and-achievements). | Local records depend on the browser clock and site storage. Measure completion rate before changing the five-pizza objective. |
| 2026-12-14 · v0.19.0 | C4 partial | Added [proprietary notice](LICENSE). Verified production licenses.txt contains the game notice, Jersey font OFL, Babylon.js notices and Apache 2.0 terms. | Review model outputs, music, asset provenance, title and commercial permissions before submission. |
| 2026-12-14 · v0.19.0 | Release | Node 24, 90 tests passed. Production build passed. Playwright passed 16 tests, with 2 intentional Firefox skips. Chromium retry to steering took 853 ms keyboard, 897 ms simulated gamepad and 1145 ms touch. Firefox measured 851 ms keyboard and simulated gamepad. | C1 needs human evidence. |
| 2026-12-14 · v0.20.0 | C2 | [Local playtest reports](README.md#local-playtest-report) capture one page visit. Verified hidden-time exclusion, one steering event per attempt, connector shortcut deduplication, timeout and retry. Chromium and Firefox downloaded a four-attempt report with three manual restarts and one timeout. | Voluntary exports cannot measure population conversion or cross-day retention. No remote collection. |
| 2026-12-14 · v0.20.0 | G2, G3 | Added cargo drop and closing gates from delivery two. Tested warnings, clear, hit, retry, high-speed alley, seeded scheduling and flat connectors. Chromium drove into Port Electric and reached cargo. Inspected both events in landscape and portrait, including rain at the docks. | Check how early players notice the mint lane. |
| 2026-12-14 · v0.20.0 | G5, C3 | Adjusted clearance for low obstacles and sign height. Added contact labels and suppressed repeated time-loss announcements. Tested drum and barricade boundaries. Review found collisions inside the mint guides on bends. Widened both openings and verified both guide edges at entry, midpoint and exit across 256 seeds for each event. Disabled distant hazard updates and excluded the first frame after tab restoration from FPS measurements. A throttled Chromium touch test verified 2× to 1× rendering and restored Sharp on reload. | Keep G5 open for human review of contacts on bends. A world-space lateral change broke six route checks and was reverted. |
| 2026-12-14 · v0.20.0 | Release | Node 24, 100 tests passed. Browser suite passed 16 with two intentional Firefox skips. Targeted rerun after final edits passed four with two intentional skips, including report export and the added mobile check. | Vite still warns about large chunks. |
| 2026-12-14 · v0.20.0 | Post-review | Chromium passed the three final checks covering suspension, a full delivery into Port Electric and adaptive resolution. | None recorded. |
| 2026-12-14 · v0.20.1 | G2 | Fixed preloaded freight (cargo container, closing gates) appearing at its default position inside the connector before delivery two. Panels now start hidden and are revealed only inside the 165 m range. Extended the Chromium full-delivery test to inspect the Babylon scene: hidden at the connector and at 60 m, visible and placed at 426 m. Confirmed it fails without the fix. Node 24, 100 tests and the production build passed; the browser suite passed 17 with 3 skipped when run with one worker. | Parallel browser runs time out intermittently in Firefox under load; run `npx playwright test --workers=1` for a reliable result. |
| 2026-12-14 · v0.21.0 | G2, P1 | Added Flash Flood and Helicopter Disaster to the opening stretch, with seeded no-repeat selection among four mega events. Audio: ZzFX warning, surge, hit, clear and crash cues plus rotor and water loops in [art/audio/sounds.mjs](art/audio/sounds.mjs), rendered with `npm run audio`. Unit tests cover the new cues, achievements and tips. | Playtest balance of the random rotation. |
| 2026-12-15 · v0.21.1 | G2 | Helicopter Disaster readability: `helicopterPose()` now keeps the container over the lane it will strike before each swing (outward-only sway, never toward the safe lane), so players can read the safe side without the callout. A unit test sweeps 90 m before every swing and asserts the container never leaves its strike lane. Chromium screenshots confirmed the container sits opposite the guide arrow. Node 24, 128 tests and the production build passed. The browser suite passed 20 with 6 skipped when run with one worker. | Playtest whether 24 m of hang (about 0.75 s at top speed) is enough warning. |
| 2026-12-15 · v0.21.2 | G2 | Helicopter Disaster reworked from swings into drops after playtest feedback: the container hangs above the lane it will fall on, drops straight down 9 to 3 m before each drop distance, stays on the road through the collision window, then is dragged into the roadside target and carried high to the next lane. Unit test sweeps every drop for lane, straight fall and landing. Chromium screenshots show the hang, the landing beside the rider and the carry. Node 24, 128 tests and the build passed. Serial browser suite: one run had 19 passed and 1 failure in the full truck-then-flood delivery test, which has no helicopter; a rerun passed 20 with 6 skipped, and that test then passed three times in a row. | Watch the full-delivery test for flakiness. Playtest whether the 6 m drop window reads at top speed. |
| 2026-12-15 · v0.22.0 | G1, G5 | Oven Rush chevrons, moving delivery lights and reduced-motion states. Recorded delivery 1 on seeds 4 (road pad and bay) and 3 (alley ramp). Checked 2,500 pad placements across 768 courses and fitted the 374 m pad to the ramp. Added edge, miss, airborne and ramp-height tests. Node 24 passed 129 tests and the build. After a helicopter visibility assertion ran past the 4 m threshold, moved the initial check to countdown. Final serial browser run passed 20 with 6 intentional skips. | Observe whether new riders recognize the pads and line up with the bay. |
| 2026-12-15 · v0.22.1 | G1, G5 | Checkered ramp arrows and teal Market Alley lane. Checked 2,500 pad placements over 768 seeded courses with no overlap. Seed 3, delivery 1 hit both pads with zero hits after moving them to 368 and 474 m. Seed 4 delivery replay and browser test confirm continuous tally lights. Node 24, 130 unit tests and build passed. Serial browser run passed 20 with 6 intentional skips. | Verify lane readability and merge timing with first-time riders. |
| 2026-12-15 · v0.22.2 | G2 | Helicopter and container now fly together between drops: the load slows into a fixed red outline with a white X on the road, drops straight down, then is dragged off and lifted toward the next lane, lining up 24 m before each strike. Drop timing, collision window and scoring are unchanged. Recorded delivery 1 on seed 1 (`art/mega-events/helicopter.mp4`), all three drops cleared for 300 points. New unit test checks cargo and helicopter never jump or move backward between drops. Node 24, 131 unit tests and build passed from a clean checkout of the release files. Chromium and Firefox suite: helicopter browser tests passed; the truck-and-flood delivery test is timing-flaky in full serial runs (it also fails on the unmodified v0.22.1 build) and passed alone on both. | Confirm with first-time riders that the X marker reads in time at full speed. |
| 2026-12-15 · working tree after v0.23.0 | C4 partial | Added [RIGHTS.md](RIGHTS.md): 21-item inventory, attribution path and eight flags. | Open: written grant so [LICENSE](LICENSE) permits portal hosting, AI model licences for music and art, Freesound CC0 pages, title trademark check, CrazyGames terms, two Apache packages missing from `licenses.txt`. |
| 2026-12-15 · working tree after v0.23.0 | C5 partial | Pause now follows window blur and focus, and audio resumes on the next gesture. [PORTAL.md](PORTAL.md) records the audit. 147 Node tests, build and 17 Chromium Playwright tests passed, including 4 iframe tests at 800x450 and 360x640 with blocked storage. | Real CrazyGames QA environment, Firefox and audible resume are unverified. Headless blur is synthetic. `launch()` still requests fullscreen. |
| 2026-12-15 · working tree after v0.23.0 | C6 partial | Added [ADS.md](ADS.md) and `src/ads.ts`, with null and simulated providers. 16 tests cover duplicate, cancelled, unavailable, timeout and cap cases. 147 Node tests and build passed. | Not wired into the UI. Reward size, interstitial use and caps need decisions and playtest data. SDK adapter belongs to C7. |
| 2026-12-15 · working tree after v0.23.0 | C4, C5, C6 follow-up | [LICENSE](LICENSE) now permits portal hosting of the unmodified build. Babylon loaders and glTF interface notices added to `licenses.txt`. Firefox passed 4 portal tests. Rewarded tip boost wired behind `ADS_ENABLED = false`, with no interstitials. 152 Node tests, build and 18 Chromium tests passed. | C4: AI model licences, Freesound pages, title trademark, CrazyGames terms. C5: real portal QA, audible resume. C6: real SDK adapter and the doubled-tip browser path with non-zero tips. |
| 2026-12-15 · working tree after v0.23.0 | C4 verification | Freesound pages verified as CC0. Model licence tags verified for ACE-Step, Z-Image-Turbo and Qwen. See [RIGHTS.md](RIGHTS.md#verification-update-2026-12-15). | Open: `ae.safetensors` licence, output-use terms, trademark search, CrazyGames terms, reference-image confirmation. |
| 2026-12-15 · working tree after v0.23.0 | C4 complete, C5, C6 | Checked primary sources: Freesound CC0 pages, ACE-Step MIT with a commercial-output statement, Apache-2.0 for Z-Image-Turbo and Qwen, and the FLUX autoencoder hash shared with the Apache-2.0 schnell repo. Read the CrazyGames requirements and Developer Terms. See [RIGHTS.md](RIGHTS.md#verification-update-2026-12-15) and [PORTAL.md](PORTAL.md). Fixes from the rules: the tip boost hides at zero tips, and fullscreen is requested only when standalone. 152 Node tests, build and 19 Chromium tests passed, including the ad flow with real tips. | Accepted C4 risks: copyright status of AI output, the training-data claims of the music model, and the title search being basic. C5 still needs the real CrazyGames QA tool. C7 must check the GitHub feedback link against rule 10.2. |
| 2026-12-15 · v0.24.1 | P2 | Rapid Garage taps advanced paint selection at unchanged zoom in Chromium and Firefox. Mobile Chromium emulation also verified two-finger pinch zoom. All 152 Node tests and 34 browser tests passed with 6 intentional skips. | None recorded. |
| 2026-12-18 · v0.25.0 | P6 | Option 2 (cabinet cluster) chosen from ComfyUI concepts in [art/hud/concepts](art/hud/concepts/README.md). Before and after frames in `art/hud/baseline` and `art/hud/after`. Independent QA measured plate placement, score without leading zeros, boost removal, speed fill and no overlap at five viewports. Fixes: blink and reduced-motion colour, plate height under 14%, contrast 6.3:1. 152 Node tests, build and 34 browser tests passed with 6 intentional skips. | Blink sampled, not recorded. Final state not re-reviewed by a second reviewer. Normal-speed clip not recorded. |
| 2026-12-18 · v0.26.0 | P7 | [Delivery evidence](art/delivery/after/README.md) covers the 928–974 m pad, 996 m miss reset, 2.817 s beat, three celebrations, reduced motion and shift tips. Six layouts checked. At 4× CPU throttle with 50 coins, beat p95 improved from about 50 ms to 33.4 ms. 220 Node tests and 45 browser tests passed with 17 intentional skips. Production build passed. | Emulated mobile profile, silent recordings. The central tip label and tally can briefly obscure a character. |
| 2026-12-18 · v0.26.1 | P7 | Driving tips merge beside the plate for 600 ms. Delivery coins wait for a full stop. Achievement and daily bonuses appear on results. 217 Node tests, production build and 46 browser tests passed with 18 intentional skips. | Scripted delivery checks ran in Chromium. Audio timing tested programmatically, no listening check. |
| 2026-12-18 · v0.26.2 | P7 | Three coins fly from the pizza pack to Tips during driving. The burst stays at the stopped bay. 218 Node tests, production build and four targeted Chromium checks passed for coin rendering, totals, bay and reduced motion. | Full browser suite stopped early. |
| 2026-12-20 · Pizza on Fire | G1, P6, P7, R1 | [Scoring and replay evidence](plans/PIZZA_ON_FIRE_PLAN.md#local-results). Node 24 passed 227 tests. Production build passed. Serial Playwright passed 52 with 24 configured skips. Eight baseline comparisons matched movement and outcomes. Checked muted Inferno in Sharp and Retro at 390 × 844 and 844 × 390. | G1 remains open for five players. Mobile viewport timings are emulated. Listening checks remain open. |
| 2026-12-20 · Neon Night Market | G3 | Third district: seeded random rotation (`districtFor`, no repeats, about one third each over 4,000 picks), Stall Squeeze freight (awnings at 410 and 434 m), runaway food carts and stall kerbs. Downtown and Port Electric courses match v0.28.0 (2,700 courses compared, golden hashes in `tests/market.test.ts`) and render pixel-identical. Node 24 passed 248 tests, production build passed, serial Playwright passed 60 with 24 configured skips. [Clips](art/night-market/README.md#recordings) from the rider's view in daylight, night and rain, landscape and portrait, plus a squeeze hit. At 4× CPU throttle on a 390 × 844 viewport, frames over 34 ms rose from 0.78% (Downtown) to 1.27% (market), within the one-point target. | Listening check of the cart bell and awning cues remains open. Daily routes and existing seeds now draw different districts. |
| 2026-12-21 · Beach Boulevard | G3 | Fourth district in the seeded rotation (`DISTRICT_POOL`, no repeats in 6,000 picks, about a quarter each). Tour bus pull-out freight (angled 2.6 × 11 m box at 420 m, settled by 405 m, hit-tested as drawn on bends), bouncing beach balls (soft hit: 1.5 m shove, streak break, no wipeout or time), sand drifts (80% speed over 0.4 s, sand landing spray). Downtown, Port Electric and Night Market courses unchanged (2,700 compared by the independent reviewer). Node 24 passed 322 tests, production build passed, serial Playwright passed 69 with 31 configured skips, including a Chromium check that the drawn bus and balls match a mirrored simulation and that the connector hides the bus. [Clips](art/beach/README.md#recordings) at dusk, night and rain, landscape and portrait, plus a bus hit and a ball bump. | Frame budget above target on SwiftShader (+1.85 points after the density cut, identical JS time). Ball shadow as timing tell needs a playtest. Seeds and daily routes draw different districts again. |
| 2026-12-21 · Bridge Opening greybox | G2 | Candidate event available with `?events=bridge,truck`. A 1,600-run sweep cleared the opening across all four districts at 32 and 56 m/s. Chromium rider-camera runs recorded a 593-point clear and one fall with zero points. The production build passed. [Bridge plan and evidence](plans/BRIDGE_OPENING_PLAN.md) | Final art, custom audio and candidate release checks remain open. |
| 2026-12-21 · Harbor Works bridge art | G2 | Added blue steel girders, amber warning posts and two moving hydraulic jacks. Tested pin alignment, rod extension, lock and course disposal on both opening profiles and mirrored sides. Chromium recorded the lift and a clean crossing on seed 1002. [Bridge plan and evidence](plans/BRIDGE_OPENING_PLAN.md) | Custom audio and candidate release checks remain open. |
| 2026-12-21 · Bridge receiving leaf | G2 | Added a 9 m wide steel landing span with water on both sides. The bridge clear requires touchdown on the span before the road resumes. Event tests cover a clean landing, a side miss and an overshoot. [Bridge plan and evidence](plans/BRIDGE_OPENING_PLAN.md) | Custom audio and candidate release checks remain open. |
| 2026-12-21 · Bridge splash | G2 | Animated foam, spray and a spreading ripple at canal contact. Reduced motion uses a stationary splash and fading ripple. The production build and 38 event tests passed. [Bridge plan and evidence](plans/BRIDGE_OPENING_PLAN.md) | Custom audio and candidate release checks remain open. |
| 2026-12-21 · Garage free camera | P2 | Mouse drag and one-finger slide orbit the garage camera (pitch 5–55°, glide, per-tab focus on scooter, helmet and pizza box). 344 Node tests including 13 in `tests/garage-camera.test.ts`. Full Playwright run in Chromium and Firefox: 78 passed, 31 skipped, 1 Firefox failure (CDP touch test) fixed by limiting it to Chromium, then `tests/garage.spec.ts` re-run in both. Normal-speed Chromium recordings: [portrait](art/garage-camera/garage-portrait.webm), [landscape](art/garage-camera/garage-landscape.webm). | Gamepad and Escape paths unchanged by inspection, not re-driven. |
