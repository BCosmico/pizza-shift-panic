import { nextPaint } from './unlocks.ts';
import { achievements, nextAchievement } from './achievements.ts';
import type { Run } from './game.ts';
import type { ShiftProgress } from './progression.ts';
import { achievementTips, totalTips } from './tips.ts';

const byId = (id: string) => document.getElementById(id)!;
const seconds = (value: number) => value ? `${value.toFixed(2)} s` : '—';
const height = (value: number) => `${value.toFixed(1)} m`;

function stat(label: string, value: string | number) {
  const item = document.createElement('div');
  const term = document.createElement('dt');
  const detail = document.createElement('dd');
  term.textContent = label;
  detail.textContent = String(value);
  item.append(term, detail);
  return item;
}

// Display only. Grants happen in progression, never here.
export function renderTips({ profile, tips, boosted }: ShiftProgress, tipBoost: boolean) {
  byId('tip-total').textContent = `+${totalTips(tips) * (boosted ? 2 : 1)}`;
  byId('tip-balance').textContent = String(profile.balance);
  const bonus = byId('bonus-tips');
  const rewards = [];
  if (tips.achievements) rewards.push(`+${tips.achievements} achievement tips`);
  if (tips.daily) rewards.push(`+${tips.daily} daily bonus`);
  bonus.textContent = rewards.join(' \u00b7 ');
  bonus.hidden = rewards.length === 0;
  // CrazyGames rejects rewarded buttons that have no effect, so hide it when there are no tips to double.
  byId('tip-boost').hidden = !tipBoost || boosted || totalTips(tips) === 0;
}

export function shiftAward({ deliveries, hits, completedOrders, alleyDeliveries, jumps, closeCalls }: Run) {
  if (deliveries >= 3 && !hits) return 'Flawless Courier · ' + deliveries + ' deliveries · 0 wipeouts';
  if (completedOrders >= 3) return 'Special Delivery · ' + completedOrders + ' orders';
  if (alleyDeliveries >= 2) return 'Shortcut King · ' + alleyDeliveries + ' alley deliveries';
  if (jumps >= 6) return 'Airborne Chef · ' + jumps + ' landings';
  if (deliveries >= 2 && closeCalls >= 10) return `Reckless Professional · ${deliveries} deliveries · ${closeCalls} close calls`;
  if (closeCalls >= 5) return 'Traffic Menace · ' + closeCalls + ' close calls';
  if (deliveries) return 'Pizza Runner · ' + deliveries + (deliveries === 1 ? ' delivery' : ' deliveries');
  return 'First Slice · Steer into the gold bay to brake';
}

export function renderResults(run: Run, progress: ShiftProgress, tipBoost: boolean) {
  const { before, profile, tips, daily } = progress;
  byId('eyebrow').textContent = shiftAward(run);
  byId('headline').textContent = 'Time’s up!';
  byId('summary').textContent = `Time ${seconds(run.totalTime)} · Hits ${run.hits}`;
  byId('graphics').hidden = byId('menu-actions').hidden = true;
  byId('next-paint').textContent = 'Garage · ' + nextPaint(profile.owned, profile.balance, profile.gear);
  byId('daily-result').hidden = !daily;
  if (daily) {
    const best = profile.daily[daily.key];
    byId('daily-result').textContent = daily.day + ' · Daily best ' + (best?.score ?? 0)
      + ' pts · ' + (best?.pizzas ?? 0) + ' pizzas' + (best?.won ? ' · Complete' : '');
  }
  document.querySelector<HTMLElement>('.controls')!.hidden = true;
  const play = byId('play');
  play.firstChild!.textContent = 'Play Again ';
  const results = byId('results');
  results.hidden = false;
  results.querySelectorAll('details').forEach(detail => detail.open = false);

  const { records, earned } = profile;
  const bests = [
    ['deliveries', 'Pizzas', run.deliveries, records.deliveries],
    ['score', 'Score', run.score, records.score],
    ['bestJump', 'Biggest jump', height(run.bestJump), height(records.bestJump)],
    ['longestShift', 'Longest shift', null, seconds(records.longestShift)],
    ['fastestDelivery', 'Fastest delivery', null, seconds(records.fastestDelivery)],
  ] as const;

  const stats = byId('shift-stats');
  const list = byId('records').querySelector('dl')!;
  stats.replaceChildren();
  list.replaceChildren();
  let newBests = 0;
  for (const [key, label, value, best] of bests) {
    const improved = records[key] !== before.records[key];
    const row = stat(label, best);
    row.dataset.record = key;
    if (improved) {
      newBests++;
      row.className = 'new-best';
      const old = before.records[key];
      const prior = key === 'bestJump' ? height(old) : key === 'fastestDelivery' || key === 'longestShift' ? seconds(old) : old;
      row.querySelector('dt')!.append(old ? ' · Was ' + prior : ' · New');
    }
    list.append(row);
    if (value !== null) {
      const current = stat(label, value);
      const note = document.createElement('dd');
      note.textContent = `${improved ? 'New best' : 'Best'} ${best}`;
      note.classList.toggle('new-best', improved);
      current.append(note);
      stats.append(current);
    }
  }
  list.append(stat('Lifetime pizzas', records.pizzas), stat('Lifetime perfect escapes', records.perfectEscapes));
  byId('record-count').textContent = newBests ? `${newBests} new` : '';

  renderTips(progress, tipBoost);
  byId('tip-breakdown').querySelector('dl')!.replaceChildren(
    stat('Deliveries', tips.deliveries), stat('Shortcuts', tips.shortcuts),
    stat('Clean escapes', tips.escapes), stat('Close calls', tips.closeCalls),
    stat('Special orders', tips.orders), stat('Achievements', tips.achievements), stat('Pizza slices', tips.slices),
    ...(daily ? [stat('Daily bonus', tips.daily)] : []),
  );

  const next = nextAchievement(earned, records);
  const target = document.createElement('strong');
  target.textContent = next ? `Next · ${next.name} (+${achievementTips} tips)` : 'All achievements earned!';
  byId('next-achievement').replaceChildren(target, next?.goal ?? '');

  const gained = earned.length - before.earned.length;
  byId('achievement-count').textContent = `${earned.length}/${achievements.length}${gained ? ` · ${gained} new` : ''}`;
  byId('achievements').querySelector('ul')!.replaceChildren(...achievements.map(({ id, name, description }) => {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    const status = document.createElement('span');
    const state = !earned.includes(id) ? 'locked' : before.earned.includes(id) ? 'earned' : 'new';
    item.dataset.state = state;
    title.textContent = name;
    status.textContent = state;
    item.append(status, title, description);
    return item;
  }));

  byId('overlay').scrollTop = 0;
  play.focus({ preventScroll: true });
}
