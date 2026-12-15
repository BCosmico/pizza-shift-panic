import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdController, createSimulatedProvider } from '../src/ads.ts';
import { createRun } from '../src/game.ts';
import { createProgression, profileKey } from '../src/progression.ts';
import { totalTips } from '../src/tips.ts';

function memory() {
  let saved: string | null = null;
  return {
    store: {
      getItem: () => saved,
      setItem(key: string, value: string) {
        assert.equal(key, profileKey);
        saved = value;
      },
    },
    read: () => saved,
  };
}

// A shift with a delivery banked, so there are tips to double.
function bankedShift(store: ReturnType<typeof memory>['store']) {
  const progression = createProgression(() => store);
  progression.start(createRun('menu'));
  const base = progression.snapshot().profile.balance;
  const run = createRun('run');
  run.deliveries = 1;
  progression.record(run, 'deliver');
  const { profile, tips } = progression.snapshot();
  assert.equal(profile.balance, base + totalTips(tips));
  return { progression, base, tips: totalTips(tips) };
}

function wire(progression: ReturnType<typeof createProgression>) {
  const counts = { pause: 0, resume: 0 };
  const provider = createSimulatedProvider();
  const ads = createAdController({
    provider,
    hooks: {
      pause: () => { counts.pause += 1; },
      resume: () => { counts.resume += 1; },
      grant: ({ adId }) => { progression.grantTipBoost(adId); },
    },
  });
  return { ads, provider, counts };
}

test('a completed tip boost doubles the banked tips once and saves the balance', () => {
  const { store, read } = memory();
  const { progression, base, tips } = bankedShift(store);
  assert.ok(tips > 0);
  const { ads, provider, counts } = wire(progression);
  assert.equal(ads.request('results-tip-boost', 0).status, 'requested');
  const [ad] = provider.ads;
  ad.report('started');
  ad.report('completed');
  ad.report('completed');
  assert.deepEqual(counts, { pause: 1, resume: 1 });
  const snapshot = progression.snapshot();
  assert.equal(snapshot.boosted, true);
  assert.equal(snapshot.profile.balance, base + 2 * tips);
  assert.equal(JSON.parse(read()!).balance, base + 2 * tips);
  // A second ad in the same shift, even with a new id, pays nothing more.
  assert.equal(progression.grantTipBoost('results-tip-boost-99'), false);
  assert.equal(progression.grantTipBoost(ad.request.adId), false);
  assert.equal(progression.snapshot().profile.balance, base + 2 * tips);
});

test('duplicate completion reports and a repeated grant for the same id are ignored', () => {
  const { store } = memory();
  const { progression, base, tips } = bankedShift(store);
  const { ads, provider } = wire(progression);
  ads.request('results-tip-boost', 0);
  const [ad] = provider.ads;
  ad.report('started');
  ad.report('completed');
  ad.report('completed');
  ad.report('started');
  assert.equal(progression.snapshot().profile.balance, base + 2 * tips);
  assert.equal(progression.grantTipBoost(ad.request.adId), false);
});

test('a cancelled tip boost grants nothing and leaves the controller ready for another request', () => {
  const { store } = memory();
  const { progression, base, tips } = bankedShift(store);
  const { ads, provider, counts } = wire(progression);
  ads.request('results-tip-boost', 0);
  provider.ads[0].report('started');
  provider.ads[0].report('cancelled');
  provider.ads[0].report('completed');
  assert.deepEqual(counts, { pause: 1, resume: 1 });
  assert.equal(progression.snapshot().boosted, false);
  assert.equal(progression.snapshot().profile.balance, base + tips);
  assert.equal(ads.isBusy(), false);
  assert.equal(ads.request('results-tip-boost', 0).status, 'requested');
});

test('an error before the ad starts grants nothing', () => {
  const { store } = memory();
  const { progression, base, tips } = bankedShift(store);
  const { ads, provider } = wire(progression);
  ads.request('results-tip-boost', 0);
  provider.ads[0].report('error');
  assert.equal(progression.snapshot().profile.balance, base + tips);
  assert.equal(progression.snapshot().boosted, false);
});

test('the boost resets for the next shift and a reload keeps the doubled balance', () => {
  const { store } = memory();
  const { progression, base, tips } = bankedShift(store);
  progression.grantTipBoost('results-tip-boost-1');
  const reloaded = createProgression(() => store).snapshot().profile.balance;
  assert.equal(reloaded, base + 2 * tips);
  progression.start(createRun('menu'));
  assert.equal(progression.snapshot().boosted, false);
  assert.equal(progression.grantTipBoost('results-tip-boost-2'), true);
});
