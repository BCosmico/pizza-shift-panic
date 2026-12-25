import {
  challenge, catalog, isStarter, matchingHelmet, medalGoals, medals, stampCard, stampCount, stampItem,
  type CatalogItem, type Challenge, type Look, type Slot,
} from './unlocks.ts';
import { medalArt, stampArt } from './medal-art.ts';
import { checkIcon, drawMenuIcons, helmetIcon } from './menu-icons.ts';
import { dailyGoal, goalsDone, newRunIn, shortUnlock } from './menu-text.ts';
import { allRanksEarned, canSkip, menuTickets } from './tickets.ts';
import { boxLine, count, garageOffer, oddsLine, prizeText, rankMessage, renderGarageOffer, unlockName } from './results.ts';
import { closedBoxPicture, prizePicture } from './mystery-fx.ts';
import { FLAME_CELLS } from './flames.ts';
import effectsUrl from './assets/effects.png';
import type { Prize } from './mystery.ts';
import { rankTips } from './tips.ts';
import { createDragTracker } from './garage-camera.ts';
import type { createProgression } from './progression.ts';

const node = (id: string) => document.getElementById(id)!;
const button = (id: string) => node(id) as HTMLButtonElement;
// The garage's tabs by group. The ids are the saved slot ids.
const groups = { rider: ['rider', 'outfit', 'helmet', 'jacket'], scooter: ['paint', 'box'], effects: ['flame'] } as const;
type Group = keyof typeof groups;
const groupIds = Object.keys(groups) as Group[];
const groupOf = (slot: Slot) => groupIds.find(group => (groups[group] as readonly Slot[]).includes(slot))!;

// On import, so the icons are there even when the 3D game fails to load and no menu is created.
drawMenuIcons();

export function createMenu(progress: ReturnType<typeof createProgression>,
  paint: (look: Look & { garage: boolean }) => void, begin: (daily: Challenge) => void,
  session: ReturnType<typeof import('./session.ts').createSession>,
  garage: { focus(slot: Slot): void; orbit(dx: number, dy: number): void; release(): void; reset(): void; park(): void } = { focus() {}, orbit() {}, release() {}, reset() {}, park() {} },
  celebrate: () => void = () => {}, boxSound: (kind: 'shake' | 'pop') => void = () => {}) {
  const home = node('home');
  const shop = node('shop');
  const history = node('history');
  const settings = node('settings');
  const results = node('results');
  const tickets = node('tickets') as HTMLDetailsElement;
  const summaryRow = tickets.querySelector('summary')!;
  const pad = node('orbit-pad');
  const hint = node('orbit-hint');
  let hinted = false;
  // One pointer orbits the garage camera. A second touch cancels the drag so the browser can pinch.
  let drag: { id: number; x: number; y: number; tracker: ReturnType<typeof createDragTracker> } | undefined;
  const touches = new Set<number>();
  function endDrag() {
    if (drag?.tracker.dragging) garage.release();
    drag = undefined;
    pad.classList.remove('dragging');
  }
  pad.onpointerdown = event => {
    touches.add(event.pointerId);
    if (touches.size > 1) { endDrag(); return; }
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, tracker: createDragTracker() };
    pad.setPointerCapture(event.pointerId);
  };
  pad.onpointermove = event => {
    if (!drag || event.pointerId !== drag.id) return;
    const move = drag.tracker.move(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!move.dragging) return;
    pad.classList.add('dragging');
    if (!hinted) { hinted = true; hint.hidden = true; }
    garage.orbit(move.dx, move.dy);
  };
  pad.onpointerup = pad.onpointercancel = event => {
    touches.delete(event.pointerId);
    if (drag && event.pointerId === drag.id) endDrag();
  };
  const headline = node('headline').innerHTML;
  const summary = node('summary').textContent;
  let index = 0;
  let slot: Slot = 'paint';
  // The tab each group opens on: the last one viewed in it.
  const viewed: Record<Group, Slot> = { rider: 'rider', scooter: 'paint', effects: 'flame' };
  function inventory() {
    const { profile } = progress.snapshot();
    return slot === 'paint' ? profile : profile.gear[slot];
  }
  // What the courier wears, with a previewed item standing in for its slot.
  function look(shown?: Partial<Look>) {
    const { profile } = progress.snapshot();
    const gear = Object.fromEntries(Object.entries(profile.gear).map(([key, { equipped }]) => [key, equipped]));
    return { paint: profile.equipped, ...gear, ...shown } as Look;
  }
  function earnText(slot: string, { id, unlock }: CatalogItem, stamps: number) {
    if (!unlock) return '';
    if ('rank' in unlock) return 'Reach rank ' + unlock.rank;
    if ('stamps' in unlock) return `Collect ${unlock.stamps} daily stamps · ${stamps}/${unlock.stamps}`;
    if ('outfit' in unlock) return 'Comes with ' + catalog.outfit.find(item => item.id === unlock.outfit)!.name;
    if (slot === 'outfit' && id === 'santa') return 'Finish a shift in December';
    if (slot === 'helmet' && id === 'duck') return 'Beat Flash Flood to find it';
    if (slot === 'helmet' && id === 'cone') return 'Beat the Wrecking Ball to find it';
    return boxLine(slot, id) ?? 'Found in Mystery Boxes';
  }
  let today = challenge();

  // The ticket whose skip is waiting for a yes or no. Inline, because portal iframes block window.confirm.
  let confirming: string | undefined;
  function control(label: string, act: () => void, name?: string) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    if (name) element.setAttribute('aria-label', name);
    element.onclick = act;
    return element;
  }
  function drawTickets() {
    const { tickets: saved } = progress.snapshot().profile;
    const top = allRanksEarned(saved);
    const views = menuTickets(saved);
    tickets.hidden = !results.hidden;
    node('ticket-rank').textContent = top ? 'All ranks earned' : 'Rank ' + saved.rank;
    node('ticket-next').textContent = top ? '' : 'Next: ' + shortUnlock(unlockName(saved.rank + 1)!);
    const pips = node('ticket-pips');
    pips.hidden = summaryRow.querySelector<HTMLElement>('.more')!.hidden = top;
    pips.innerHTML = views.map(({ value, target }) => `<i style="--fill:${Math.round(value / target * 100)}%"></i>`).join('');
    pips.setAttribute('aria-label', goalsDone(views.filter(view => view.done).length, views.length));
    lockStrip();
    node('ticket-list').replaceChildren(...views.map(({ id, label, value, target, done, skipped }) => {
      const row = document.createElement('li');
      row.dataset.ticket = id;
      const text = document.createElement('span');
      if (confirming === id) {
        row.className = 'confirm';
        text.textContent = `Skip “${label}”? One per rank, no ticket tips.`;
        text.id = 'skip-question';
        const actions = document.createElement('div');
        actions.setAttribute('role', 'group');
        actions.setAttribute('aria-labelledby', text.id);
        const keep = control('Keep', cancelSkip);
        keep.className = 'keep';
        keep.setAttribute('aria-describedby', text.id);
        const yes = control('Yes, skip', () => skip(id));
        yes.setAttribute('aria-describedby', text.id);
        yes.className = 'yes';
        actions.append(yes, keep);
        row.append(text, actions);
        return row;
      }
      text.textContent = label;
      const state = document.createElement('span');
      state.className = 'ticket-value';
      state.textContent = skipped ? 'Skipped' : done ? 'Done' : `${count(value)}/${count(target)}`;
      row.append(text, state);
      if (done) row.className = 'done';
      else if (canSkip(saved)) {
        const button = control('Skip', () => askSkip(id), 'Skip ticket: ' + label);
        button.className = 'skip';
        row.append(button);
      }
      return row;
    }));
  }
  // With every rank earned there is nothing to open, apart from the note about the last one.
  const locked = () => allRanksEarned(progress.snapshot().profile.tickets) && !node('ticket-note').textContent;
  function lockStrip() {
    const shut = locked() && !tickets.open;
    if (shut) summaryRow.setAttribute('tabindex', '-1');
    else summaryRow.removeAttribute('tabindex');
    summaryRow.setAttribute('aria-disabled', String(shut));
  }
  summaryRow.onclick = event => { if (locked() && !tickets.open) event.preventDefault(); };
  tickets.addEventListener('toggle', () => {
    lockStrip();
    // Closing the strip also withdraws an open skip question.
    if (!tickets.open) leave();
  });
  const inRow = (id: string, selector: string) => node('ticket-list').querySelector<HTMLElement>(`[data-ticket="${id}"] ${selector}`)!;
  function askSkip(id: string) {
    confirming = id;
    node('ticket-note').textContent = '';
    drawTickets();
    // The safe answer has focus, so a second press of select does not skip by accident.
    inRow(id, '.keep').focus();
  }
  function cancelSkip() {
    const id = confirming;
    if (!id) return;
    confirming = undefined;
    drawTickets();
    inRow(id, '.skip').focus();
  }
  function skip(id: string) {
    const finished = progress.skipTicket(id);
    confirming = undefined;
    if (finished) {
      session.ticket(id);
      if (finished.rank) {
        session.rank(finished.rank);
        celebrate();
      }
      node('ticket-note').textContent = finished.rank ? `${rankMessage(finished.rank)} · +${rankTips} tips` : 'Ticket skipped';
    }
    refresh();
    button('play').focus();
  }

  function drawCountdown() {
    node('daily-new').textContent = newRunIn(new Date());
  }
  function drawDaily(record: Parameters<typeof medals>[0], stamps: number) {
    const earned = medals(record);
    const { goal, pay } = dailyGoal(record);
    button('daily').dataset.day = today.day;
    node('daily-info').textContent = goal;
    node('daily-pay').textContent = pay;
    node('daily-score').textContent = record ? 'Best ' + record.score : '';
    node('daily-medals').innerHTML = medalGoals.map(({ id }) => `<span class="medal-slot" data-earned="${earned.includes(id)}">`
      + medalArt(id) + (earned.includes(id) ? checkIcon : '') + '</span>').join('')
      + `<span class="sr-only">Medals earned: ${medalGoals.filter(item => earned.includes(item.id))
        .map(item => item.name).join(', ') || 'none'}.</span>`;
    const full = stamps >= stampCard;
    const prize = stampItem()!.item.name;
    node('daily-stamps').dataset.full = String(full);
    node('daily-stamps').innerHTML = Array.from({ length: stampCard }, (_, i) => stampArt(i < stamps)).join('')
      + `<span class="prize">${helmetIcon}${full ? checkIcon : ''}</span><span class="sr-only">`
      + (full ? `Stamp card complete. ${prize} helmet unlocked.`
        : `${stamps} of ${stampCard} stamps. A full card gives the ${prize} helmet.`) + '</span>';
    drawCountdown();
  }

  // The Mystery Box card: on the results, or over the garage's controls (data-box on the shop).
  const card = node('mystery-card');
  const art = node('mystery-art') as HTMLCanvasElement;
  const openBox = button('mystery-open');
  const shopBox = button('shop-box');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  /** The prize shaking in its box, and the one on show. Both are already saved. */
  let opening: Prize | undefined;
  let shown: Prize | undefined;
  let shaking = 0;
  const waiting = () => progress.snapshot().profile.mystery.unopened.length;
  // A flame's picture is the player's own flame cell, recolored.
  let flame: Uint8Array | undefined;
  const sheet = new Image();
  sheet.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = sheet.width;
    canvas.height = sheet.height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(sheet, 0, 0);
    flame = new Uint8Array(context.getImageData(0, 224, FLAME_CELLS.width, FLAME_CELLS.height).data);
    drawBox();
  };
  sheet.src = effectsUrl;
  node('mystery-odds').textContent = oddsLine();
  function drawBox() {
    const boxes = waiting();
    const inShop = card.parentElement === shop;
    card.hidden = inShop ? !shop.hasAttribute('data-box') : !boxes && !opening && !shown;
    card.dataset.state = opening ? 'opening' : shown ? 'open' : 'waiting';
    const picture = (shown && prizePicture(shown, flame)) || closedBoxPicture();
    art.width = picture.width;
    art.height = picture.height;
    art.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(picture.data), picture.width, picture.height), 0, 0);
    node('mystery-count').textContent = shown ? (boxes ? `${boxes} more waiting` : 'Yours')
      : opening ? '' : boxes === 1 ? '1 box waiting' : `${boxes} boxes waiting`;
    const text = shown && prizeText(shown);
    const rarity = node('mystery-rarity');
    rarity.textContent = text?.rarity ?? '';
    rarity.dataset.rarity = shown?.rarity ?? '';
    node('mystery-name').textContent = text?.name ?? '';
    node('mystery-note').textContent = text?.note ?? '';
    openBox.textContent = opening ? 'Opening…' : boxes ? (shown ? `Open next · ${boxes} left` : 'Open')
      : shown && !('tips' in shown) ? (inShop ? 'Try it on' : 'See it in the garage') : 'Done';
    openBox.setAttribute('aria-disabled', String(Boolean(opening)));
    button('mystery-close').hidden = !inShop;
    shopBox.hidden = !boxes;
    shopBox.textContent = boxes > 1 ? `Open box · ${boxes}` : 'Open box';
    shopBox.setAttribute('aria-label', boxes > 1 ? `Open box · ${boxes} Mystery Boxes waiting` : 'Open box · Mystery Box waiting');
    node('garage-badge').hidden = !boxes;
    node('garage-badge-count').textContent = boxes > 1 ? String(boxes) : '!';
  }
  function reveal() {
    window.clearTimeout(shaking);
    if (!opening) return;
    shown = opening;
    opening = undefined;
    boxSound('pop');
    drawBox();
    // The balance, the unlock line and Open garage now include the prize.
    if (!results.hidden) renderGarageOffer(progress.snapshot());
    node('wallet').textContent = progress.snapshot().profile.balance + ' tips';
  }
  function clearBox() {
    window.clearTimeout(shaking);
    opening = shown = undefined;
    shop.removeAttribute('data-box');
    node('shift-stats').after(card);
    drawBox();
  }
  openBox.onclick = () => {
    if (opening) return;
    if (waiting()) {
      // Granted now, so leaving before the animation ends loses nothing.
      opening = progress.openBox();
      shown = undefined;
      if (still.matches) return reveal();
      boxSound('shake');
      drawBox();
      shaking = window.setTimeout(reveal, 1200);
      return;
    }
    const prize = shown;
    const inShop = card.parentElement === shop;
    if (prize && !('tips' in prize)) {
      if (inShop) {
        closeBox();
        browse(prize.slot as Slot, prize.id);
        button('next').focus();
      } else {
        resultsScroll = node('overlay').scrollTop;
        openShop(prize.slot as Slot, prize.id);
        node('overlay').scrollTop = 0;
      }
    } else if (inShop) closeBox();
    else {
      shown = undefined;
      button('play').focus({ preventScroll: true });
      drawBox();
    }
  };
  function closeBox() {
    reveal();
    shop.removeAttribute('data-box');
    node('shift-stats').after(card);
    preview(0);
    drawBox();
    (shopBox.hidden ? button('next') : shopBox).focus();
  }
  button('mystery-close').onclick = closeBox;
  shopBox.onclick = () => {
    shown = undefined;
    shop.prepend(card);
    shop.setAttribute('data-box', '');
    drawBox();
    openBox.focus();
  };
  /** Called once the results are drawn. Opening is never automatic and takes no focus. */
  function showResults() {
    clearBox();
  }

  function refresh() {
    const { profile } = progress.snapshot();
    drawBox();
    today = challenge();
    drawDaily(profile.daily[today.key], stampCount(profile.daily));
    node('wallet').textContent = profile.balance + ' tips';
    node('high-score').textContent = profile.records.score + ' pts';
    paint({ ...look(), garage: false });
    drawTickets();
  }
  refresh();
  for (const id of ['garage', 'daily', 'bests']) button(id).disabled = false;
  window.setInterval(() => {
    if (home.hidden || node('cabinet').dataset.phase !== 'menu') return;
    if (challenge().day !== today.day) refresh();
    else drawCountdown();
  }, 10000);

  // DELIVER sits at the bottom in portrait and under the logo otherwise. It moves in the page too, so that Tab and the
  // gamepad follow what is on screen. The results keep it above their panel.
  const portrait = matchMedia('(orientation: portrait)');
  function placePlay() {
    const play = button('play');
    const next = portrait.matches && results.hidden ? results : tickets;
    if (play.nextElementSibling === next) return;
    const focused = document.activeElement === play;
    const focusVisible = focused && play.matches(':focus-visible');
    home.insertBefore(play, next);
    if (focused) play.focus({ preventScroll: true, focusVisible } as FocusOptions);
  }
  portrait.addEventListener('change', placePlay);
  new MutationObserver(placePlay).observe(results, { attributes: true, attributeFilter: ['hidden'] });
  placePlay();
  // No ring on load, so a mouse or touch player never sees one. Tab and the gamepad bring it up.
  button('play').focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  // A press on a button that already holds focus is no new focus to the browser, and the results would then ring
  // Play Again for a mouse player. Letting go first makes the press count.
  button('play').addEventListener('pointerdown', () => button('play').blur());

  // Where the results were scrolled to when their Open garage button left them.
  let resultsScroll = 0;
  function back() {
    if (shop.hasAttribute('data-box')) return closeBox();
    const from = !shop.hidden ? 'garage' : !history.hidden ? 'bests' : 'open-settings';
    const toResults = !results.hidden;
    shop.hidden = history.hidden = settings.hidden = true;
    pad.hidden = true;
    garage.reset();
    home.hidden = false;
    refresh();
    if (!toResults) {
      button(from).focus();
      return;
    }
    const progressNow = progress.snapshot();
    renderGarageOffer(progressNow);
    node('overlay').scrollTop = resultsScroll;
    drawBox();
    // A bought item can end the offer, so never leave focus on the hidden button.
    if (button('open-garage').hidden) button('play').focus({ preventScroll: true });
    else button('open-garage').focus();
  }
  function preview(step: number) {
    const paints = catalog[slot];
    index = (index + step + paints.length) % paints.length;
    const item = paints[index];
    const { profile } = progress.snapshot();
    const owned = inventory().owned.includes(item.id);
    const equipped = inventory().equipped === item.id;
    const buy = button('purchase');
    node('inventory').textContent = 'Garage · ' + (index + 1) + '/' + paints.length + ' · ' + profile.balance + ' tips';
    // The first jacket is the courier's own, and only Marco's has the pizza slice.
    node('paint-name').textContent = slot === 'jacket' && isStarter(item) && profile.gear.rider.equipped !== 'marco' ? "Rider's own" : item.name;
    node('paint-name').style.borderColor = item.color;
    buy.textContent = equipped ? 'Equipped' : owned ? 'Equip' :
      item.unlock ? earnText(slot, item, stampCount(profile.daily)) :
      (item.price > profile.balance ? 'Locked · ' : 'Buy & Equip · ') + item.price + ' tips';
    buy.disabled = equipped || (!owned && (!!item.unlock || item.price > profile.balance));
    // The outfit leaves the headgear alone, so its own helmet is offered beside it.
    const match = slot === 'outfit' && owned ? matchingHelmet(item.id) : undefined;
    const set = button('wear-set');
    const offered = !!match && profile.gear.helmet.owned.includes(match.id) && profile.gear.helmet.equipped !== match.id;
    if (!offered && document.activeElement === set) button('next').focus();
    set.hidden = !offered;
    node('jacket-note').hidden = slot !== 'jacket' || profile.gear.outfit.equipped === 'own';
    paint({ ...look({ [slot]: item.id }), garage: true });
  }
  function browse(category: Slot, show?: string) {
    slot = category;
    const open = groupOf(slot);
    viewed[open] = slot;
    garage.focus(slot);
    for (const group of groupIds) {
      button('group-' + group).setAttribute('aria-pressed', String(group === open));
      for (const tab of groups[group]) {
        button('slot-' + tab).hidden = group !== open;
        button('slot-' + tab).setAttribute('aria-pressed', String(slot === tab));
      }
    }
    const shown = show ?? inventory().equipped;
    index = catalog[slot].findIndex(item => item.id === shown);
    preview(0);
  }
  for (const group of groupIds) {
    button('group-' + group).onclick = () => browse(viewed[group]);
    for (const tab of groups[group]) button('slot-' + tab).onclick = () => browse(tab);
  }
  function openShop(category: Slot, show?: string) {
    // A CSS animation would start over when the hidden results show again.
    document.querySelector('.stamping')?.classList.remove('stamping');
    node('exit-shop').textContent = node('results').hidden ? 'Back to menu' : 'Back to results';
    home.hidden = true;
    shop.hidden = false;
    pad.hidden = false;
    garage.reset();
    garage.park();
    browse(category, show);
    button('next').focus();
  }
  button('garage').onclick = () => openShop('paint');
  button('open-garage').onclick = () => {
    const offer = garageOffer(progress.snapshot());
    if (!offer) return;
    resultsScroll = node('overlay').scrollTop;
    openShop(offer.slot, offer.id);
    node('overlay').scrollTop = 0;
  };
  button('next').onclick = () => preview(1);
  button('prev').onclick = () => preview(-1);
  button('purchase').onclick = () => {
    const id = catalog[slot][index].id;
    const buying = !inventory().owned.includes(id);
    if (progress.selectPaint(id, slot)) {
      // Slots share ids, such as the gold paint and the gold flame.
      if (buying) session.unlock(`${slot}:${id}`);
      preview(0);
    }
    button('next').focus();
  };
  button('wear-set').onclick = () => {
    const id = catalog.outfit[index].id;
    // Both are owned, so neither costs tips. An item already worn is left as it is.
    progress.selectPaint(id, 'outfit');
    progress.selectPaint(matchingHelmet(id)!.id, 'helmet');
    preview(0);
  };
  button('report').onclick = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(session.report(), null, 2)], { type: 'application/json' }));
    link.download = 'pizza-session.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  button('bests').onclick = () => {
    const report = session.report();
    node('performance').textContent = 'This visit · ' + report.attempts + ' attempts · '
      + Math.round(report.activeMs / 1000) + ' s riding · ' + (report.fps ?? '—') + ' FPS';
    home.hidden = true;
    history.hidden = false;
    const r = progress.snapshot().profile.records;
    const list = history.querySelector('dl')!;
    list.replaceChildren();
    for (const [label, value] of [
      ['High score', r.score], ['Best shift', r.deliveries + ' pizzas'], ['Biggest jump', r.bestJump.toFixed(1) + ' m'],
      ['Fastest delivery', r.fastestDelivery ? r.fastestDelivery.toFixed(2) + ' s' : '—'],
      ['Longest shift', r.longestShift.toFixed(2) + ' s'], ['Lifetime pizzas', r.pizzas], ['Perfect escapes', r.perfectEscapes],
    ]) {
      const term = document.createElement('dt');
      const detail = document.createElement('dd');
      term.textContent = String(label);
      detail.textContent = String(value);
      list.append(term, detail);
    }
    button('exit-history').focus();
  };
  button('open-settings').onclick = () => {
    home.hidden = true;
    settings.hidden = false;
    settings.querySelector<HTMLInputElement>('input:checked')!.focus();
  };
  button('exit-shop').onclick = button('exit-history').onclick = button('exit-settings').onclick = back;
  button('daily').onclick = () => begin(challenge());
  window.addEventListener('keydown', event => {
    if (event.code === 'Escape') {
      if (home.hidden) back();
      else dismiss();
    }
    if (!shop.hidden && !shop.hasAttribute('data-box') && ['ArrowLeft', 'ArrowRight'].includes(event.code)) preview(event.code === 'ArrowRight' ? 1 : -1);
  });

  // The skip question goes first, then the open strip.
  function dismiss() {
    if (confirming) cancelSkip();
    else if (tickets.open) {
      tickets.open = false;
      summaryRow.focus();
    }
  }

  function reset() {
    clearBox();
    node('headline').innerHTML = headline;
    node('summary').textContent = summary;
    node('results').hidden = true;
    node('menu-actions').hidden = false;
    button('play').firstChild!.textContent = 'Deliver';
    confirming = undefined;
    tickets.open = false;
    node('ticket-note').textContent = '';
    refresh();
    placePlay();
    button('play').focus();
    node('overlay').scrollTop = 0;
  }
  function navigate(action: string) {
    if (action === 'back') {
      if (home.hidden) back();
      else if (!results.hidden) button('home-button').click();
      else dismiss();
      return;
    }
    if (!shop.hidden && !shop.hasAttribute('data-box') && (action === 'left' || action === 'right')) {
      preview(action === 'left' ? -1 : 1);
      return;
    }
    const items = Array.from(node('overlay')
      .querySelectorAll<HTMLElement>('button:enabled, a[href], summary:not([tabindex="-1"]), input:enabled'))
      // A closed strip or results section keeps boxes for what it hides.
      .filter(el => el.getClientRects().length && !el.closest('details:not([open]) > :not(summary)'));
    const current = items.findIndex(el => el === document.activeElement);
    // With nothing focused, select starts the game and not the settings icon above it.
    if (action === 'select') (items[current] ?? items.find(el => el.id === 'play') ?? items[0])?.click();
    else {
      const delta = action === 'up' || action === 'left' ? -1 : 1;
      items[current < 0 ? 0 : (current + delta + items.length) % items.length]?.focus({ focusVisible: true } as FocusOptions);
    }
  }
  // A shift can start with the skip question still open. It is not carried into the ride or the results.
  function leave() {
    // A shift can start while a box is shaking. It is already saved.
    window.clearTimeout(shaking);
    opening = undefined;
    if (!confirming) return;
    confirming = undefined;
    drawTickets();
  }
  return { reset, navigate, leave, results: showResults, inPanel: () => home.hidden };
}
