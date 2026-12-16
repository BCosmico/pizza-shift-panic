<!-- project-plans:handoff -->
## Resume here

**003 · P2 · completed · unassigned**

Blockers — -

Next step or outcome — C6 complete. All 16 local ad tests passed on 2026-12-16. ADS_ENABLED remains false.

Successor — -

The December 15 decision supersedes earlier proposals below. Rewarded tips only, once per shift. Ads remain disabled. Live SDK integration and portal QA belong to 001 C7. No live ads tested or enabled.
<!-- /project-plans:handoff -->

# Advertising integration plan

This plan covers task C6 in [001-v1-roadmap.md](001-v1-roadmap.md). The browser-independent policy lives in [src/ads.ts](../src/ads.ts) and is tested by [tests/ads.test.ts](../tests/ads.test.ts). No ad SDK is loaded, no ad runs, and [src/main.ts](../src/main.ts) and [src/progression.ts](../src/progression.ts) are not wired yet. The ad-free build is the default and must remain fully playable.

The CrazyGames adapter is deferred to C7. It will implement the `AdProvider` interface and nothing else.

## Principles

- Never interrupt a delivery, a countdown or a live run. Ads appear only on the results screen, where a player has chosen to stop.
- Retry, Play Again and the garage stay available without waiting for an ad. An ad is always optional or follows a short, skippable break.
- Competitive records, daily results and achievements are unaffected by ads. A rewarded tip boost changes only the tips banked for that shift.
- The simulation stays deterministic. Ads never change the seed, the course or the clock.

## Placements

| Placement ID | Where | Type | Eligibility | Effect |
| --- | --- | --- | --- | --- |
| `results-interstitial` | Results screen, after the shift ends, before the Play Again button is active. | Interstitial | At least 5 minutes of total play this session. Not within 3 minutes of the last ad start from any placement. | None. |
| `results-tip-boost` | Results screen, as an optional button beside the tip breakdown. | Rewarded | Always eligible, subject to caps. | Doubles the tips banked for that shift once. |

Rejected placements:

- Between deliveries or on the tally: the roadmap says never interrupt a delivery.
- Mid-run or on a countdown: never.
- A continue after a crash: deferred. The roadmap lists it as a possible rewarded option, but it would need a separate run-state design and would have to keep continued runs out of competitive records.
- Start screen: deferred until the first session data shows the impact on retries.

## Frequency caps and cooldowns

Values are in [src/ads.ts](../src/ads.ts) as `adPolicy`. They are starting values for playtesting, not measured results.

| Placement | Per shift | Cooldown | Minimum play |
| --- | --- | --- | --- |
| `results-interstitial` | 2 | 3 minutes after any ad started | 5 minutes |
| `results-tip-boost` | 3 | None | None |

- A shift is counted from `beginShift()`. Cooldowns are wall-clock and carry across shifts and placements.
- An ad counts against the cap and the cooldown once it starts. Errors and timeouts before the ad starts count for nothing.
- Interstitials never pay.

## Pause and resume

- `pause` runs when a request is accepted, before the provider is called. It stops the simulation, the timers, the engine audio and the music.
- `resume` runs exactly once when the ad settles, whether it completed, was cancelled, errored or timed out. It also runs when the provider throws on show.
- An unavailable provider never triggers `pause`, so the game continues with no visible change.
- While an ad is in flight, the host must not start a run, change the seed or send steering input. The controller rejects a second request while one is in flight.
- Page visibility changes during an ad are the host's responsibility. A hidden page should settle or time out the ad through the normal `tick` path.

## Reward confirmation

- Each request gets a unique ad id, `<placement>-<sequence>`.
- A reward is granted only when the provider reports `completed` for the current in-flight id. The grant hook fires at most once per id, and only for rewarded placements.
- Duplicate `completed` events, late events after a cancel or timeout, and events from an earlier ad are ignored.
- The grant is delivered through a hook. The host applies it to the tip total through progression, which owns saving. The ad module never writes to storage.

## Failure recovery

| Condition | Detected by | Result |
| --- | --- | --- |
| Provider not ready, SDK missing or check throws | `ready()` | Request declined as `unavailable`. Nothing paused, nothing consumed. |
| Provider throws on show | `show()` exception | Outcome `error`, resumed immediately, no reward. |
| Error reported before start | `error` event | Outcome `error`, resumed, no reward, cap not consumed. |
| Error after start | `error` event | Outcome `error`, resumed, no reward. The ad counts as shown. |
| Cancelled by the player | `cancelled` event | Outcome `cancelled`, resumed, no reward. The ad counts as shown. |
| Never starts | `tick()` after `startTimeoutMs` (10 s) | Outcome `timeout`, resumed, no reward, cap not consumed. |
| Started but never settles | `tick()` after `maxAdMs` (90 s) | Outcome `timeout`, resumed, no reward. The ad counts as shown. |

After any failure the player can retry, or continue to Play Again. A failed rewarded attempt does not block the next request, because the cap counts only ads that started.

## Testing

`npm test` runs [tests/ads.test.ts](../tests/ads.test.ts), which covers:

- The null provider declines everything and never pauses.
- Completed, duplicate, cancelled, error, throwing, never-started and never-settled ads.
- A stale report cannot settle a later ad, and only one ad can be in flight.
- Caps per shift, cooldowns across placements and shifts, and minimum play.
- A completion without a start still counts toward the cap.
- An interrupted attempt followed by a retry grants exactly one reward.

These tests use a simulated provider and a fake clock. They do not check the real SDK, real timing or audio behaviour. Those checks belong to C7 and need a browser run with the actual adapter.

## Open decisions

- Whether to ship interstitials at all before the first playtest data.
- The reward size. The plan doubles tips, but the amount may change after C1 data.
- Whether a cancelled interstitial should count toward the cooldown. The current rule says yes.
- Whether to allow a second rewarded boost after one has completed in the same results screen. The current caps allow it.
- The SDK's own ad-blocked and geography behaviour, which C7 must document.

## Decision (2026-12-15)

Rewarded only. No interstitials. The tip boost is wired behind `ADS_ENABLED = false` in `src/adsConfig.ts`. The ad-free path is the default. One boost per shift. Turning ads on requires the C7 CrazyGames adapter plus flipping the flag.
