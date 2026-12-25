import {
  catalog, forSaleSlots, medalGoals, medals, nextPaint, rankItem, stampCard, stampCount, stampItemAt, type DailyRecord,
  type Medal, type Slot,
} from './unlocks.ts';
import { medalArt, stampArt } from './medal-art.ts';
import { achievements } from './achievements.ts';
import { allRanksEarned, resultTickets, type TicketView } from './tickets.ts';
import { eventPrizes, odds, prizes, type Prize, type Rarity } from './mystery.ts';
import type { Run } from './game.ts';
import type { ShiftProgress } from './progression.ts';
import { rankTips, ticketTips, totalTips } from './tips.ts';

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

export const count = (value: number) => value.toLocaleString('en-US');

/** The name of what a rank unlocks. Jacket items are prints. */
export function unlockName(rank: number) {
  const unlocked = rankItem(rank);
  return unlocked && (unlocked.slot === 'jacket' ? unlocked.item.name + ' print' : unlocked.item.name);
}
export const rankMessage = (rank: number) => `Rank ${rank} · ${unlockName(rank)} unlocked`;

/** The item behind a found key, `slot:id`. */
function foundItem(key: string) {
  const [slot, id] = key.split(':') as [Slot, string];
  return { slot, item: catalog[slot].find(item => item.id === id)! };
}
export const foundMessage = (key: string) => `${foundItem(key).item.name} unlocked`;

export const rarityNames: Record<Rarity, string> = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
export const rarities = Object.keys(odds) as Rarity[];
export const oddsLine = () => rarities.map(rarity => `${rarityNames[rarity]} ${odds[rarity]}%`).join(' · ');
/** The garage's line for an item found in boxes, or undefined for one that is not in their tables. */
export function boxLine(slot: string, id: string) {
  const rarity = rarities.find(rarity => prizes[rarity].some(item => item.slot === slot && item.id === id));
  return rarity && `Mystery Boxes · ${rarityNames[rarity]} ${odds[rarity]}%`;
}

const kinds: Record<string, string> = { outfit: 'Outfit', helmet: 'Headgear', box: 'Box', flame: 'Flame', paint: 'Paint' };
/** What the opening card says about a prize: the rarity, the name or the tips, and what it is or why tips. */
export function prizeText(prize: Prize) {
  const rarity = rarityNames[prize.rarity];
  if ('tips' in prize) return { rarity, name: `+${count(prize.tips)} tips`, note: 'You have them all' };
  return { rarity, name: foundItem(`${prize.slot}:${prize.id}`).item.name, note: kinds[prize.slot] };
}

const boxItems = [...Object.values(prizes).flat(), ...Object.values(eventPrizes)].map(({ slot, id }) => `${slot}:${id}`);
/** Whether no box has ever been won: none counted, waiting or opened. Read from the profile before the new one. */
export function firstBox({ mystery, found }: Pick<ShiftProgress['profile'], 'mystery' | 'found'>) {
  return !mystery.sinceEpic && !mystery.sinceLegendary && !mystery.unopened.length
    && !found.some(key => boxItems.includes(key));
}

const stampGoals = Object.values(catalog).flat()
  .flatMap(({ unlock }) => unlock && 'stamps' in unlock ? [unlock.stamps] : []).sort((a, b) => a - b);

const goalText = ({ pizzas, clean }: (typeof medalGoals)[number]) =>
  `${pizzas} ${pizzas === 1 ? 'pizza' : 'pizzas'}${clean ? ' without a crash' : ''}`;
const openGoals = (record?: DailyRecord) => {
  const earned = medals(record);
  return medalGoals.filter(goal => !earned.includes(goal.id));
};

/** The results' distance to the next medal, from the day's best attempt. */
export function medalGap(record?: DailyRecord) {
  const goal = openGoals(record)[0];
  if (!goal) return 'All medals earned';
  if (goal.clean) return `${goal.name}: ${goalText(goal)}`;
  const more = Math.max(1, goal.pizzas - (record?.pizzas ?? 0));
  return `${goal.name}: ${more} more ${more === 1 ? 'pizza' : 'pizzas'}`;
}

/** The HUD line: the next medal still open to this attempt. A crash closes the clean ones. */
export function dailyStatus({ deliveries, hits }: Pick<Run, 'deliveries' | 'hits'>, record?: DailyRecord) {
  const open = openGoals(record);
  if (!open.length) return 'Daily complete';
  const goal = open.find(item => !item.clean || !hits);
  return goal ? `Daily · ${goal.name} · ${deliveries}/${goal.pizzas} pizzas` : 'Daily · Retry for gold';
}

/** One message for the medals a delivery earned: the highest one, with all their tips, and what a full card unlocks. */
export function medalMessage(ids: Medal[], stamp?: number) {
  const earned = medalGoals.filter(goal => ids.includes(goal.id));
  const top = earned.at(-1);
  if (!top) return '';
  const tips = earned.reduce((sum, goal) => sum + goal.tips, 0);
  const won = stamp ? stampItemAt(stamp) : undefined;
  return won ? `${top.name} +${tips} · ${won.item.name} unlocked` : `${top.name} medal · +${tips}`;
}

/** Counts toward the next stamp reward. The card itself shows the first seven. */
export function stampLine(stamps: number) {
  const goal = stampGoals.find(goal => goal >= stamps);
  if (!goal || goal === stamps) return 'Card complete';
  return `Stamps ${stamps}/${goal} · ${goal === stampCard ? 'Exclusive helmet' : stampItemAt(goal)!.item.name}`;
}

/** The stamp reward this shift reached, if any. */
function stampReward(before: ShiftProgress['before'], profile: ShiftProgress['profile']) {
  const had = stampCount(before.daily);
  const goal = stampGoals.find(goal => goal > had && goal <= stampCount(profile.daily));
  return goal ? stampItemAt(goal) : undefined;
}

/** What the results point to in the garage: this shift's unlock, else the cheapest item the balance covers. */
export function garageOffer({ before, profile, shift }: ShiftProgress):
  { slot: Slot; id: string; unlocked?: string } | undefined {
  const rank = shift.finished && shift.finished.rank + 1;
  const ranked = rank ? rankItem(rank) : undefined;
  const stamped = stampReward(before, profile);
  // The latest one, such as the last Mystery Box opened.
  const key = profile.found.filter(key => !before.found.includes(key)).at(-1);
  const found = key ? foundItem(key) : undefined;
  // Several can land in one shift. All are named, and the button opens the rarest.
  const unlocked = found ?? stamped ?? ranked;
  if (unlocked) {
    const names = [found?.item.name, stamped?.item.name, ranked && unlockName(rank!)].filter(Boolean).join(' · ');
    return { slot: unlocked.slot, id: unlocked.item.id, unlocked: names };
  }
  // The same order as nextPaint, so the button opens the item its line names.
  return forSaleSlots.flatMap(slot => {
    const owned = slot === 'paint' ? profile.owned : profile.gear[slot].owned;
    return catalog[slot].filter(item => !item.unlock && !owned.includes(item.id)).map(item => ({ slot, id: item.id, price: item.price }));
  }).sort((a, b) => a.price - b.price).find(item => item.price <= profile.balance);
}

/** The parts of the results that a garage visit can change. */
export function renderGarageOffer(progress: ShiftProgress) {
  const { profile } = progress;
  byId('tip-balance').textContent = String(profile.balance);
  byId('next-paint').textContent = 'Garage · ' + nextPaint(profile.owned, profile.balance, profile.gear);
  const offer = garageOffer(progress);
  byId('unlock-name').textContent = offer?.unlocked ? offer.unlocked + ' unlocked' : '';
  byId('unlock-name').hidden = !offer?.unlocked;
  byId('open-garage').hidden = !offer;
}

function showReward(node: HTMLElement, tips: number) {
  node.textContent = `+${count(tips)}`;
  node.setAttribute('aria-label', `${count(tips)} tips`);
}

/** `paid` is what the ticket paid this shift: 0 when it is open, skipped or finished earlier. */
function ticketRow({ label, value, target, done, skipped }: TicketView, paid: number) {
  const row = document.createElement('li');
  const name = document.createElement('span');
  const state = document.createElement('span');
  const bar = document.createElement('progress');
  const progress = `${count(value)}/${count(target)}`;
  name.textContent = label;
  if (paid) {
    state.className = 'ticket-reward';
    state.setAttribute('role', 'img');
    showReward(state, paid);
  } else {
    state.className = 'ticket-value';
    state.textContent = skipped ? 'Skipped' : progress;
  }
  bar.max = target;
  bar.value = value;
  bar.setAttribute('aria-label', label);
  bar.setAttribute('aria-valuetext', skipped ? 'Skipped' : done ? 'Done' : progress);
  row.append(name, state, bar);
  if (done) row.className = 'done';
  return row;
}

/** Drawn again after a tip boost, so the amounts still add up to the doubled total. */
export function renderTickets({ before, profile, shift, boosted }: ShiftProgress) {
  const rows = resultTickets(profile.tickets, shift);
  const rank = profile.tickets.rank;
  const boost = boosted ? 2 : 1;
  byId('result-rank').textContent = shift.finished ? `Courier rank ${rank} reached`
    : allRanksEarned(profile.tickets) ? `Courier rank ${rank} · All ranks earned` : `Courier rank ${rank}`;
  byId('rank-reward').hidden = !shift.finished;
  if (shift.finished) showReward(byId('rank-reward'), rankTips * boost);
  byId('result-ticket-list').replaceChildren(...rows.map(ticket => ticketRow(ticket,
    ticket.done && !ticket.skipped && !before.tickets.done.includes(ticket.id) ? ticketTips * boost : 0)));
}

// Built once per results, so a garage visit or a tip boost never replays the new stamp.
function renderDaily({ before, profile, daily }: ShiftProgress) {
  byId('daily-result').hidden = !daily;
  if (!daily) return;
  const best = profile.daily[daily.key];
  byId('daily-best').textContent = daily.day + ' · Daily best ' + (best?.score ?? 0)
    + ' pts · ' + (best?.pizzas ?? 0) + (best?.pizzas === 1 ? ' pizza' : ' pizzas');
  const earned = medals(best);
  byId('daily-medal-list').replaceChildren(...medalGoals.map(({ id, name }) => {
    const item = document.createElement('li');
    const got = earned.includes(id);
    item.dataset.state = got ? 'earned' : 'open';
    item.innerHTML = `${medalArt(id)}<span>${name}</span><small>${got ? 'Earned' : 'Not yet'}</small>`;
    return item;
  }));
  byId('daily-gap').textContent = medalGap(best);
  const stamps = stampCount(profile.daily);
  const fresh = stamps > stampCount(before.daily) && stamps <= stampCard ? stamps - 1 : -1;
  byId('stamp-card').innerHTML = Array.from({ length: stampCard }, (_, i) =>
    `<span class="stamp-slot${i === fresh ? ' stamping' : ''}">${stampArt(i < stamps)}</span>`).join('');
  const won = stampReward(before, profile);
  byId('stamp-count').textContent = stampLine(stamps) + (won ? ` · ${won.item.name} unlocked` : '');
}

// Display only. Grants happen in progression, never here.
export function renderTips({ profile, tips, boosted }: ShiftProgress, tipBoost: boolean) {
  const boost = boosted ? 2 : 1;
  byId('tip-total').textContent = `+${totalTips(tips) * boost}`;
  byId('tip-balance').textContent = String(profile.balance);
  const bonus = byId('bonus-tips');
  const rewards = [];
  // Ticket tips are shown on the tickets themselves.
  if (tips.achievements) rewards.push(`${tips.achievements * boost} from achievements`);
  if (tips.daily) rewards.push(`${tips.daily * boost} from medals`);
  bonus.textContent = rewards.length ? `incl. ${rewards.join(' \u00b7 ')}` : '';
  bonus.hidden = rewards.length === 0;
  // CrazyGames rejects rewarded buttons that have no effect, so hide it when there are no tips to double.
  byId('tip-boost').hidden = !tipBoost || boosted || totalTips(tips) === 0;
}

export function renderResults(run: Run, progress: ShiftProgress, tipBoost: boolean) {
  const { before, profile, tips, daily } = progress;
  byId('headline').textContent = 'Time’s up!';
  byId('summary').textContent = `Time ${seconds(run.totalTime)} · Hits ${run.hits}`;
  byId('menu-actions').hidden = byId('tickets').hidden = true;
  renderDaily(progress);
  const play = byId('play');
  play.firstChild!.textContent = 'Play Again';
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
  renderTickets(progress);
  renderGarageOffer(progress);
  byId('tip-breakdown').querySelector('dl')!.replaceChildren(
    stat('Deliveries', tips.deliveries), stat('Shortcuts', tips.shortcuts),
    stat('Clean escapes', tips.escapes), stat('Close calls', tips.closeCalls),
    stat('Special orders', tips.orders), stat('Achievements', tips.achievements), stat('Pizza slices', tips.slices),
    stat('Courier tickets', tips.tickets),
    ...(daily ? [stat('Daily medals', tips.daily)] : []),
  );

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
