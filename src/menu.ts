import { challenge, dailyGoal, dailyReward, catalog, type Slot, type Challenge } from './unlocks.ts';
import { createDragTracker } from './garage-camera.ts';
import type { createProgression } from './progression.ts';

const node = (id: string) => document.getElementById(id)!;
const button = (id: string) => node(id) as HTMLButtonElement;

export function createMenu(progress: ReturnType<typeof createProgression>,
  paint: (look: { paint: string; helmet: string; box: string; jacket: string; garage: boolean }) => void, begin: (daily: Challenge) => void,
  session: ReturnType<typeof import('./session.ts').createSession>,
  garage: { focus(slot: Slot): void; orbit(dx: number, dy: number): void; release(): void; reset(): void } = { focus() {}, orbit() {}, release() {}, reset() {} }) {
  const home = node('home');
  const shop = node('shop');
  const history = node('history');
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
  function inventory() {
    const { profile } = progress.snapshot();
    return slot === 'paint' ? profile : profile.gear[slot];
  }
  let today = challenge();

  function refresh() {
    const { profile } = progress.snapshot();
    today = challenge();
    const best = profile.daily[today.key];
    node('daily-info').textContent = today.day + ' UTC · ' + (best?.won ? 'Complete' :
      dailyGoal + ' pizzas without a crash · +' + dailyReward + ' tips') + (best ? ' · Best ' + best.score : '');
    node('wallet').textContent = profile.balance + ' tips';
    node('high-score').textContent = profile.records.score + ' pts';
    paint({ paint: profile.equipped, helmet: profile.gear.helmet.equipped, box: profile.gear.box.equipped,
      jacket: profile.gear.jacket.equipped, garage: false });
  }
  refresh();
  for (const id of ['garage', 'daily', 'bests']) button(id).disabled = false;
  window.setInterval(() => {
    if (!home.hidden && node('cabinet').dataset.phase === 'menu' && challenge().day !== today.day) refresh();
  }, 10000);

  function back() {
    const from = shop.hidden ? 'bests' : 'garage';
    shop.hidden = history.hidden = true;
    pad.hidden = true;
    garage.reset();
    home.hidden = false;
    refresh();
    button(from).focus();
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
    node('paint-name').textContent = item.name;
    node('paint-name').style.borderColor = item.color;
    buy.textContent = equipped ? 'Equipped' : owned ? 'Equip' :
      (item.price > profile.balance ? 'Locked · ' : 'Buy & Equip · ') + item.price + ' tips';
    buy.disabled = equipped || (!owned && item.price > profile.balance);
    paint({ paint: slot === 'paint' ? item.id : profile.equipped,
      helmet: slot === 'helmet' ? item.id : profile.gear.helmet.equipped,
      box: slot === 'box' ? item.id : profile.gear.box.equipped,
      jacket: slot === 'jacket' ? item.id : profile.gear.jacket.equipped, garage: true });
  }
  function browse(category: Slot) {
    slot = category;
    garage.focus(slot);
    for (const tab of slots) button('slot-' + tab).setAttribute('aria-pressed', String(slot === tab));
    index = catalog[slot].findIndex(item => item.id === inventory().equipped);
    preview(0);
  }
  const slots = ['paint', 'helmet', 'box'] as const;
  for (const tab of slots) button('slot-' + tab).onclick = () => browse(tab);
  button('garage').onclick = () => {
    home.hidden = true;
    shop.hidden = false;
    pad.hidden = false;
    garage.reset();
    browse('paint');
    button('next').focus();
  };
  button('next').onclick = () => preview(1);
  button('prev').onclick = () => preview(-1);
  button('purchase').onclick = () => {
    const id = catalog[slot][index].id;
    const buying = !inventory().owned.includes(id);
    if (progress.selectPaint(id, slot)) {
      if (buying) session.unlock(id);
      preview(0);
    }
    button('next').focus();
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
  button('exit-shop').onclick = button('exit-history').onclick = back;
  button('daily').onclick = () => begin(challenge());
  window.addEventListener('keydown', event => {
    if (home.hidden && event.code === 'Escape') back();
    if (!shop.hidden && ['ArrowLeft', 'ArrowRight'].includes(event.code)) preview(event.code === 'ArrowRight' ? 1 : -1);
  });

  function reset() {
    node('headline').innerHTML = headline;
    node('summary').textContent = summary;
    node('eyebrow').textContent = 'Market Mile';
    node('results').hidden = true;
    node('graphics').hidden = node('menu-actions').hidden = false;
    document.querySelector<HTMLElement>('.controls')!.hidden = false;
    button('play').firstChild!.textContent = 'Start delivery ';
    refresh();
    button('play').focus();
    node('overlay').scrollTop = 0;
  }
  function navigate(action: string) {
    if (action === 'back') {
      if (home.hidden) back();
      else if (!node('results').hidden) button('home-button').click();
      return;
    }
    if (!shop.hidden && (action === 'left' || action === 'right')) {
      preview(action === 'left' ? -1 : 1);
      return;
    }
    const items = Array.from(node('overlay').querySelectorAll<HTMLElement>('button:enabled, a[href], summary'))
      .filter(el => el.getClientRects().length);
    const current = items.findIndex(el => el === document.activeElement);
    if (action === 'select') (items[current] ?? items[0])?.click();
    else {
      const delta = action === 'up' || action === 'left' ? -1 : 1;
      items[current < 0 ? 0 : (current + delta + items.length) % items.length]?.focus();
    }
  }
  return { reset, navigate, inPanel: () => home.hidden };
}
