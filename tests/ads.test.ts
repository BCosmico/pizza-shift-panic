import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdController, createSimulatedProvider, nullProvider } from '../src/ads.ts';
import type { AdGrant, AdHooks, AdOutcome, AdRequest } from '../src/ads.ts';

const MINUTE = 60_000;

function fixture(options: Partial<Parameters<typeof createAdController>[0]> & { ready?: boolean; throwOnShow?: boolean } = {}) {
  let clock = 0;
  const calls = { pause: 0, resume: 0 };
  const grants: AdGrant[] = [];
  const outcomes: { outcome: AdOutcome; request: AdRequest }[] = [];
  const hooks: AdHooks = {
    pause: () => { calls.pause += 1; },
    resume: () => { calls.resume += 1; },
    grant: (grant) => { grants.push(grant); },
    settled: (outcome, request) => { outcomes.push({ outcome, request }); },
  };
  const provider = options.provider ?? createSimulatedProvider({ ready: options.ready, throwOnShow: options.throwOnShow });
  const controller = createAdController({ ...options, provider, hooks, now: () => clock });
  return {
    controller,
    provider: provider as ReturnType<typeof createSimulatedProvider>,
    calls,
    grants,
    outcomes,
    advance: (ms: number) => { clock += ms; },
  };
}

test('ad-free null provider declines every placement without pausing the game', () => {
  const { controller, calls, grants } = fixture({ provider: nullProvider });
  assert.deepEqual(controller.request('results-tip-boost', 10 * MINUTE), { status: 'declined', reason: 'unavailable' });
  assert.deepEqual(controller.request('results-interstitial', 10 * MINUTE), { status: 'declined', reason: 'unavailable' });
  controller.tick();
  assert.equal(controller.isBusy(), false);
  assert.deepEqual(calls, { pause: 0, resume: 0 });
  assert.deepEqual(grants, []);
});

test('a provider that is not ready declines immediately and never pauses', () => {
  const { controller, provider, calls } = fixture({ ready: false });
  assert.equal(controller.request('results-tip-boost', 0).status, 'declined');
  assert.equal(provider.ads.length, 0);
  assert.deepEqual(calls, { pause: 0, resume: 0 });
  assert.equal(controller.shownThisShift('results-tip-boost'), 0);
});

test('a ready check that throws is treated as unavailable', () => {
  const throwing = { ready: () => { throw new Error('sdk missing'); }, show() {} };
  const { controller, calls } = fixture({ provider: throwing });
  assert.deepEqual(controller.request('results-tip-boost', 0), { status: 'declined', reason: 'unavailable' });
  assert.deepEqual(calls, { pause: 0, resume: 0 });
});

test('a completed rewarded ad pauses once, grants once and resumes once', () => {
  const { controller, provider, calls, grants, outcomes } = fixture();
  const result = controller.request('results-tip-boost', 0);
  assert.equal(result.status, 'requested');
  assert.equal(calls.pause, 1);
  const [ad] = provider.ads;
  assert.equal(ad.request.adId, result.adId);
  ad.report('started');
  assert.equal(controller.isBusy(), true);
  ad.report('completed');
  assert.equal(controller.isBusy(), false);
  assert.deepEqual(grants, [{ adId: ad.request.adId, placement: 'results-tip-boost' }]);
  assert.deepEqual(calls, { pause: 1, resume: 1 });
  assert.deepEqual(outcomes.map(o => o.outcome), ['completed']);
});

test('duplicate completion callbacks grant and resume only once', () => {
  const { controller, provider, calls, grants } = fixture();
  controller.request('results-tip-boost', 0);
  const [ad] = provider.ads;
  ad.report('started');
  ad.report('completed');
  ad.report('completed');
  ad.report('started');
  ad.report('completed');
  assert.equal(grants.length, 1);
  assert.deepEqual(calls, { pause: 1, resume: 1 });
});

test('a cancelled rewarded ad grants nothing, resumes, and still counts as shown', () => {
  const { controller, provider, calls, grants, outcomes } = fixture();
  controller.request('results-tip-boost', 0);
  const [ad] = provider.ads;
  ad.report('started');
  ad.report('cancelled');
  ad.report('completed'); // A late completion after cancel must not pay.
  assert.deepEqual(grants, []);
  assert.deepEqual(calls, { pause: 1, resume: 1 });
  assert.deepEqual(outcomes.map(o => o.outcome), ['cancelled']);
  assert.equal(controller.shownThisShift('results-tip-boost'), 1);
});

test('an error before the ad starts grants nothing and does not consume the cap', () => {
  const { controller, provider, calls, grants } = fixture();
  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal(controller.request('results-tip-boost', 0).status, 'requested');
    provider.ads[attempt].report('error');
  }
  assert.deepEqual(grants, []);
  assert.deepEqual(calls, { pause: 5, resume: 5 });
  assert.equal(controller.shownThisShift('results-tip-boost'), 0);
  assert.equal(controller.request('results-tip-boost', 0).status, 'requested');
});

test('a provider that throws on show resumes immediately and grants nothing', () => {
  const { controller, calls, grants, outcomes } = fixture({ throwOnShow: true });
  assert.equal(controller.request('results-tip-boost', 0).status, 'requested');
  assert.equal(controller.isBusy(), false);
  assert.deepEqual(calls, { pause: 1, resume: 1 });
  assert.deepEqual(grants, []);
  assert.deepEqual(outcomes.map(o => o.outcome), ['error']);
});

test('an ad that never starts times out, resumes, and ignores a late start or completion', () => {
  const { controller, provider, advance, calls, grants, outcomes } = fixture({ startTimeoutMs: 10_000 });
  controller.request('results-tip-boost', 0);
  const [ad] = provider.ads;
  advance(9_999);
  controller.tick();
  assert.equal(controller.isBusy(), true);
  advance(2);
  controller.tick();
  assert.equal(controller.isBusy(), false);
  assert.deepEqual(calls, { pause: 1, resume: 1 });
  ad.report('started');
  ad.report('completed');
  assert.deepEqual(grants, []);
  assert.deepEqual(calls, { pause: 1, resume: 1 });
  assert.deepEqual(outcomes.map(o => o.outcome), ['timeout']);
  assert.equal(controller.shownThisShift('results-tip-boost'), 0);
});

test('a started ad that never settles times out after maxAdMs and counts as shown', () => {
  const { controller, provider, advance, calls, grants } = fixture({ maxAdMs: 60_000 });
  controller.request('results-tip-boost', 0);
  provider.ads[0].report('started');
  advance(60_001);
  controller.tick();
  assert.equal(controller.isBusy(), false);
  provider.ads[0].report('completed');
  assert.deepEqual(grants, []);
  assert.deepEqual(calls, { pause: 1, resume: 1 });
  assert.equal(controller.shownThisShift('results-tip-boost'), 1);
});

test('only one ad is in flight, and a stale report cannot settle the next ad', () => {
  const { controller, provider, calls, grants } = fixture();
  controller.request('results-tip-boost', 0);
  assert.deepEqual(controller.request('results-tip-boost', 0), { status: 'declined', reason: 'busy' });
  assert.deepEqual(controller.request('results-interstitial', 10 * MINUTE), { status: 'declined', reason: 'busy' });
  assert.equal(provider.ads.length, 1);
  const [stale] = provider.ads;
  stale.report('started');
  stale.report('completed');
  assert.equal(grants.length, 1);
  const second = controller.request('results-tip-boost', 0);
  assert.equal(second.status, 'requested');
  assert.notEqual(second.adId, stale.request.adId);
  stale.report('completed'); // Old report, new ad in flight.
  assert.equal(controller.isBusy(), true);
  assert.equal(grants.length, 1);
  assert.deepEqual(calls, { pause: 2, resume: 1 });
});

test('rewarded placement allows three ads per shift without a cooldown and resets on a new shift', () => {
  const { controller, provider, advance, grants } = fixture();
  for (let i = 0; i < 3; i++) {
    assert.equal(controller.request('results-tip-boost', 0).status, 'requested');
    provider.ads[i].report('started');
    provider.ads[i].report('completed');
    advance(1_000);
  }
  assert.deepEqual(controller.request('results-tip-boost', 0), { status: 'declined', reason: 'cap' });
  assert.equal(grants.length, 3);
  controller.beginShift();
  assert.equal(controller.request('results-tip-boost', 0).status, 'requested');
});

test('interstitial needs five minutes of play, a three-minute cooldown and at most two per shift', () => {
  const { controller, provider, advance, grants } = fixture();
  assert.deepEqual(controller.request('results-interstitial', 5 * MINUTE - 1), { status: 'declined', reason: 'too-early' });
  assert.equal(controller.request('results-interstitial', 5 * MINUTE).status, 'requested');
  provider.ads[0].report('started');
  provider.ads[0].report('cancelled');
  assert.deepEqual(controller.request('results-interstitial', 9 * MINUTE), { status: 'declined', reason: 'cooldown' });
  advance(3 * MINUTE);
  assert.equal(controller.request('results-interstitial', 9 * MINUTE).status, 'requested');
  provider.ads[1].report('started');
  provider.ads[1].report('cancelled');
  advance(3 * MINUTE);
  assert.deepEqual(controller.request('results-interstitial', 20 * MINUTE), { status: 'declined', reason: 'cap' });
  assert.equal(grants.length, 0, 'interstitials never grant rewards');
});

test('the cooldown carries across placements and across shifts', () => {
  const { controller, provider, advance } = fixture();
  controller.request('results-tip-boost', 0);
  provider.ads[0].report('started');
  provider.ads[0].report('completed');
  assert.deepEqual(controller.request('results-interstitial', 10 * MINUTE), { status: 'declined', reason: 'cooldown' });
  controller.beginShift();
  assert.deepEqual(controller.request('results-interstitial', 10 * MINUTE), { status: 'declined', reason: 'cooldown' });
  advance(3 * MINUTE);
  assert.equal(controller.request('results-interstitial', 10 * MINUTE).status, 'requested');
});

test('a completion without a start still counts toward the cap', () => {
  const { controller, provider, grants, advance } = fixture();
  for (let i = 0; i < 2; i++) {
    assert.equal(controller.request('results-interstitial', 10 * MINUTE).status, 'requested');
    provider.ads[i].report('completed');
    advance(3 * MINUTE);
  }
  assert.deepEqual(controller.request('results-interstitial', 60 * MINUTE), { status: 'declined', reason: 'cap' });
  assert.equal(grants.length, 0);
});

test('an interrupted attempt followed by a retry grants exactly one reward', () => {
  const { controller, provider, grants, calls } = fixture();
  controller.request('results-tip-boost', 0);
  provider.ads[0].report('started');
  provider.ads[0].report('cancelled');
  controller.request('results-tip-boost', 0);
  provider.ads[1].report('started');
  provider.ads[1].report('completed');
  provider.ads[1].report('completed');
  assert.deepEqual(grants.map(g => g.adId), ['results-tip-boost-2']);
  assert.deepEqual(calls, { pause: 2, resume: 2 });
});
