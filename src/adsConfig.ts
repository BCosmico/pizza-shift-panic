// Ad wiring for the results screen. Ads stay off in every build until the C7 adapter ships.
import { nullProvider, type AdProvider, type AdReport } from './ads.ts';

export const ADS_ENABLED = false;

// ?ads=sim enables a simulated provider for tests. It works only in dev builds and automated browsers.
export function simulatedAdsRequested(): boolean {
  return new URLSearchParams(location.search).get('ads') === 'sim' && (import.meta.env.DEV || navigator.webdriver);
}

export function adProvider(): AdProvider {
  if (simulatedAdsRequested()) return createBreakProvider();
  // The CrazyGames adapter (C7) replaces this when ADS_ENABLED is set.
  return nullProvider;
}

// Shows a plain break panel with two buttons: finish (completed) or close (cancelled).
function createBreakProvider(): AdProvider {
  const panel = document.getElementById('ad-break')!;
  const finish = document.getElementById('ad-complete')!;
  const close = document.getElementById('ad-cancel')!;
  let report: AdReport | undefined;

  function settle(event: 'completed' | 'cancelled') {
    const current = report;
    report = undefined;
    panel.hidden = true;
    current?.(event);
  }
  finish.addEventListener('click', () => settle('completed'));
  close.addEventListener('click', () => settle('cancelled'));

  return {
    ready: () => true,
    show(_request, reporter) {
      report = reporter;
      panel.hidden = false;
      reporter('started');
      finish.focus({ preventScroll: true });
    },
  };
}
