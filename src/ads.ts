// Browser-independent ad policy. Nothing here touches the DOM, storage or an ad SDK.
// The CrazyGames adapter (C7) implements AdProvider; until then the null provider keeps the game ad-free.

export type AdPlacement = 'results-interstitial' | 'results-tip-boost';

export interface AdPolicy {
  // Minimum wall-clock gap after any ad started, before this placement may start another.
  cooldownMs: number;
  // Maximum ads of this placement that may start in one shift.
  perShift: number;
  // Total play time the host must report before this placement is eligible.
  minPlayedMs: number;
  // Only rewarded placements grant something, and only after a completed ad.
  reward: boolean;
}

export const adPolicy: Record<AdPlacement, AdPolicy> = {
  'results-interstitial': { cooldownMs: 180_000, perShift: 2, minPlayedMs: 300_000, reward: false },
  'results-tip-boost': { cooldownMs: 0, perShift: 3, minPlayedMs: 0, reward: true },
};

export interface AdRequest {
  adId: string;
  placement: AdPlacement;
}

// Provider events for one request. `started` means the ad is on screen; `completed` is the only success.
export type AdEvent = 'started' | 'completed' | 'cancelled' | 'error';
export type AdReport = (event: AdEvent) => void;

export interface AdProvider {
  // False means no ad can be shown right now (no fill, blocked, SDK missing).
  ready(): boolean;
  // Starts one ad. The provider may report synchronously or later, and may report more than once.
  show(request: AdRequest, report: AdReport): void;
}

export const nullProvider: AdProvider = {
  ready: () => false,
  show() {},
};

export type AdOutcome = 'completed' | 'cancelled' | 'error' | 'timeout';
export type AdDecline = 'busy' | 'too-early' | 'cap' | 'cooldown' | 'unavailable';
export type AdRequestResult = { status: 'requested'; adId: string } | { status: 'declined'; reason: AdDecline };

export interface AdGrant {
  adId: string;
  placement: AdPlacement;
}

export interface AdHooks {
  // Called once when an ad is requested. The host silences the simulation and audio here.
  pause(): void;
  // Called exactly once after every requested ad settles, whatever the outcome.
  resume(): void;
  // Called at most once per ad id, only for rewarded placements after a completed ad.
  grant(grant: AdGrant): void;
  // Optional: reports every settled ad for session reports.
  settled?(outcome: AdOutcome, request: AdRequest): void;
}

export interface AdControllerOptions {
  provider: AdProvider;
  hooks: AdHooks;
  now?: () => number;
  // An ad requested but not started within this time is treated as a timeout.
  startTimeoutMs?: number;
  // A started ad that has not settled within this time is treated as a timeout.
  maxAdMs?: number;
}

interface ActiveAd {
  request: AdRequest;
  requestedAt: number;
  startedAt?: number;
}

export function createAdController(options: AdControllerOptions) {
  const { provider, hooks } = options;
  const now = options.now ?? Date.now;
  const startTimeoutMs = options.startTimeoutMs ?? 10_000;
  const maxAdMs = options.maxAdMs ?? 90_000;

  const shownThisShift = new Map<AdPlacement, number>();
  const granted = new Set<string>();
  let lastStartedAt: number | undefined;
  let active: ActiveAd | undefined;
  let sequence = 0;

  function ready(): boolean {
    try {
      return provider.ready();
    } catch {
      return false;
    }
  }

  // Settles the in-flight ad. Only the current ad id can settle, so late or duplicate
  // callbacks from earlier requests are ignored.
  function settle(adId: string, outcome: AdOutcome) {
    if (!active || active.request.adId !== adId) return;
    const ad = active;
    active = undefined;
    if (outcome === 'completed' && adPolicy[ad.request.placement].reward && !granted.has(adId)) {
      granted.add(adId);
      hooks.grant({ adId, placement: ad.request.placement });
    }
    hooks.settled?.(outcome, ad.request);
    hooks.resume();
  }

  // An ad counts against the cap and cooldown once it has started. A completion without a
  // prior start still counts, so a provider that skips the start event cannot bypass the limits.
  function markStarted(ad: ActiveAd) {
    if (ad.startedAt !== undefined) return;
    ad.startedAt = now();
    lastStartedAt = ad.startedAt;
    const placement = ad.request.placement;
    shownThisShift.set(placement, (shownThisShift.get(placement) ?? 0) + 1);
  }

  function onEvent(adId: string, event: AdEvent) {
    if (!active || active.request.adId !== adId) return;
    if (event === 'started' || event === 'completed') markStarted(active);
    if (event === 'completed') settle(adId, 'completed');
    else if (event === 'cancelled') settle(adId, 'cancelled');
    else if (event === 'error') settle(adId, 'error');
  }

  return {
    // Call when a new shift begins. Resets per-shift caps. The cooldown is wall-clock and carries over.
    beginShift() {
      shownThisShift.clear();
    },

    // playedMs is the total play time the host has measured for this session.
    request(placement: AdPlacement, playedMs: number): AdRequestResult {
      const policy = adPolicy[placement];
      if (active) return { status: 'declined', reason: 'busy' };
      if (playedMs < policy.minPlayedMs) return { status: 'declined', reason: 'too-early' };
      if ((shownThisShift.get(placement) ?? 0) >= policy.perShift) return { status: 'declined', reason: 'cap' };
      const time = now();
      if (lastStartedAt !== undefined && time - lastStartedAt < policy.cooldownMs) {
        return { status: 'declined', reason: 'cooldown' };
      }
      // Checked last so an ad-free build never pauses the game.
      if (!ready()) return { status: 'declined', reason: 'unavailable' };

      sequence += 1;
      const request: AdRequest = { adId: `${placement}-${sequence}`, placement };
      active = { request, requestedAt: time };
      hooks.pause();
      try {
        provider.show(request, event => onEvent(request.adId, event));
      } catch {
        settle(request.adId, 'error');
      }
      return { status: 'requested', adId: request.adId };
    },

    // Host calls this regularly (for example once per frame or per second) to expire stuck ads.
    tick() {
      if (!active) return;
      const time = now();
      if (active.startedAt === undefined) {
        if (time - active.requestedAt > startTimeoutMs) settle(active.request.adId, 'timeout');
      } else if (time - active.startedAt > maxAdMs) {
        settle(active.request.adId, 'timeout');
      }
    },

    isBusy: () => active !== undefined,
    shownThisShift: (placement: AdPlacement) => shownThisShift.get(placement) ?? 0,
  };
}

export type AdController = ReturnType<typeof createAdController>;

// Test double. Records each request and exposes its report callback so tests can send
// started, completed, cancelled, error and duplicate events in any order.
export interface SimulatedAd {
  request: AdRequest;
  report: AdReport;
}

export function createSimulatedProvider(options: { ready?: boolean; throwOnShow?: boolean } = {}) {
  let isReady = options.ready ?? true;
  const ads: SimulatedAd[] = [];
  const provider: AdProvider & { ads: SimulatedAd[]; setReady(value: boolean): void; throwOnShow: boolean } = {
    ads,
    throwOnShow: options.throwOnShow ?? false,
    setReady(value: boolean) {
      isReady = value;
    },
    ready: () => isReady,
    show(request, report) {
      if (provider.throwOnShow) throw new Error('simulated provider failure');
      ads.push({ request, report });
    },
  };
  return provider;
}
