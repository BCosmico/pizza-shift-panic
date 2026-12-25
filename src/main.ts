import { orderHint, orders } from './orders.ts';
import { createCallout } from './callout.ts';
import './style.css';
import { createSession, frameBudget } from './session.ts';
import { createMenu } from './menu.ts';
import { type Challenge } from './unlocks.ts';
import { milestones } from './records.ts';
import { version } from '../package.json';
import { createAudio } from './audio.ts';
import { createTurboTrace, ringFill, ringOverflows } from './turbo-feel.ts';
import { dailyStatus, firstBox, foundMessage, medalMessage, rankMessage, renderGarageOffer, renderResults, renderTickets, renderTips } from './results.ts';
import { boxHint } from './mystery-fx.ts';
import { createProgression } from './progression.ts';
import { createAdController } from './ads.ts';
import { adProvider } from './adsConfig.ts';
import { comboTier, COMBO_TICKS, COUNTDOWN, createRun, DELIVERY_CUT, deliverySecondsLeft, deliveryTally, loosePizzaPose, MISSED_DELIVERY_PENALTY, PIZZA_CATCH_POINTS, retryRun, superTurbo, TURBO_SPEED, riderHeight, sliceCounterShown, step, WIPEOUT_PENALTY } from './game.ts';
import type { Run } from './game.ts';
import type { Award, Cue, Input, Phase } from './game.ts';
import { eventTarget, setEventPool, setEventStart, setSliceTrails, MEGA_EVENTS, PROTOTYPE_EVENTS, type MegaEvent, ALLEY_END, ALLEY_START, BAY_MISS_DISTANCE, BAY_SCORE_END, BAY_SCORE_START, DELIVERY_HALF_WIDTH, DELIVERY_START, STEP, TRACK_END } from './stage.ts';
import { createIntro } from './intro-camera.ts';
import { createTitle, type FreeArea } from './title-scene.ts';
import { createWorld } from './world.ts';
import { useRecordedCourses, type CourseRecording } from './course-fixture.ts';
import { rampToward, speedLinesTarget } from './speed-feel.ts';
import { createImpactHold, drainSteps, MAJOR_IMPACTS } from './impact-hold.ts';
import { createTipsBurst } from './tips-burst.ts';
import { createTipsView } from './tips-view.ts';
import { ticketTips, totalTips } from './tips.ts';

function element<T extends HTMLElement>(id: string) {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element: ${id}`);
  return found as T;
}

for (const node of document.querySelectorAll('.version')) node.textContent = `v${version}`;

function feedbackUrl(route = '') {
  const url = new URL('https://github.com/BCosmico/pizza-shift-panic/issues/new');
  url.searchParams.set('body', `What happened, or what would you change?\n\n\nGame version: v${version}${route}`);
  return url.href;
}
document.querySelector<HTMLAnchorElement>('#settings .feedback')!.href = feedbackUrl();

const cabinet = element('cabinet');
const gameSurface = cabinet.closest('main');
gameSurface?.addEventListener('selectstart', (event) => event.preventDefault());
gameSurface?.addEventListener('contextmenu', (event) => event.preventDefault());
const overlay = element('overlay');
const hud = element('hud');
const play = element<HTMLButtonElement>('play');
const sound = element<HTMLButtonElement>('sound');
const restart = element<HTMLButtonElement>('restart');
const clock = element('clock');
const score = element('score');
const combo = element('combo');
const comboLabel = element('combo-label');
const comboTierText = element('combo-tier');
const comboBank = element('combo-bank');
const comboBonus = element('combo-bonus');
const speed = element('speed');
const timePlate = element('time-plate');
const speedDial = element('speed-dial');
const turboRing = element('turbo-ring');
const deliverySegs = element('delivery-segs');
const progress = element<HTMLProgressElement>('progress');
const remaining = element('remaining');
const route = element('route');
const callout = element('callout');
const sliceCounter = element('slice-counter');
const sliceCount = element('slice-count');
const tally = element('delivery-tally');
const deliveryPoints = element('delivery-points');
const timeBonusLabel = element('time-bonus-label');
const timeBonus = element('time-bonus');
const deliveryTotal = element('delivery-total');

const contactNames: Record<string, string> = { foodcart: 'FOOD CART', squeeze: 'AWNING', pullout: 'TOUR BUS' };

const messages: Record<Cue, string> = {
  freightWarning: 'FREIGHT ALERT!', freightClear: 'CLEAR!', freightHit: `IMPACT! −${WIPEOUT_PENALTY} SEC`,
  awning: '', cartBell: 'RUNAWAY CART!', busPullout: '', ballBoing: 'BOING!', sand: '',
  go: 'GO!', hit: `WIPEOUT! −${WIPEOUT_PENALTY} SEC`, traffic: `TRAFFIC FLIP! −${WIPEOUT_PENALTY} SEC`,
  warning: 'CROSS TRAFFIC!', crosswalk: 'CROSSWALK!', pad: 'HOT STRIP!',
  near: 'CLOSE CALL', boost: '', superTurbo: 'SUPER TURBO!', launch: 'LIFTOFF!', land: '',
  rooftop: 'ROOFTOP BOOST',
  chain: 'CHAIN JUMP!',
  catch: `PIZZA CATCH +${PIZZA_CATCH_POINTS}`,
  smash: 'CRATE SMASH', deliver: 'PIZZA!', timeout: '',
  collapseWarning: 'STREET COLLAPSE!', tremor: '', fracture: '', fall: `SINKHOLE! −${WIPEOUT_PENALTY} SEC`,
  escape: 'COLLAPSE ESCAPED!', perfect: 'PERFECT ESCAPE!',
  truckWarning: 'ONCOMING TRUCK!', truckSmash: '', truckHit: `TRUCK WIPEOUT! −${WIPEOUT_PENALTY} SEC`,
  truckClear: 'TRUCK CLEARED!',
  floodWarning: 'FLASH FLOOD!', floodSurge: 'GET TO HIGH GROUND!', floodHit: `SWEPT AWAY! −${WIPEOUT_PENALTY} SEC`,
  floodClear: 'HIGH AND DRY!',
  heliWarning: 'CONTAINER DROP!', heliSwing: '', heliHit: `CONTAINER HIT! −${WIPEOUT_PENALTY} SEC`,
  heliClear: 'DODGED THE DROP!', heliCrash: '',
  bridgeWarning: 'BRIDGE RISING!', bridgeLift: '', bridgeClear: 'ACROSS THE CANAL!',
  craneWarning: 'WRECKING BALL!', craneSwing: '', craneHit: `BALL HIT! −${WIPEOUT_PENALTY} SEC`,
  craneClear: 'BALL DODGED!',
  trainWarning: 'TRAIN CROSSING!', trainHorn: '', trainHit: `TRAIN HIT! −${WIPEOUT_PENALTY} SEC`,
  trainClear: 'TRAIN JUMPED!',
  sliceRamp: 'SLICE RAMP!', slice: '', sliceSet: 'ALL FIVE SLICES!',
  cloudWarning: 'CLOUD RAMP!', cloudLaunch: '', cloudHop: '', cloudMiss: `MISSED CLOUD! −${WIPEOUT_PENALTY} SEC`,
  cloudClear: 'CLOUD HOP!',
  mysteryGrab: 'MYSTERY BOX SAVED!',
  recovery: `MISSED IT! −${MISSED_DELIVERY_PENALTY} SEC`,
};

function setText(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

/** Keeps each shaded text's back layer (a ::before copy) in sync with its text. */
function mirrorShadedText() {
  const sync = (node: HTMLElement) => {
    // Only the multiline title needs rendered line breaks. Reading innerText on
    // every speed or score change forces layout before the browser can paint.
    const text = node.childElementCount ? node.innerText : node.textContent;
    if (node.dataset.text !== text) node.dataset.text = text;
  };
  const observer = new MutationObserver((records) => {
    for (const { target } of records) sync((target instanceof HTMLElement ? target : target.parentElement)?.closest<HTMLElement>('.shade') ?? document.body);
  });
  document.querySelectorAll<HTMLElement>('.shade').forEach((node) => {
    sync(node);
    observer.observe(node, { childList: true, characterData: true, subtree: true });
  });
}

async function boot() {
  mirrorShadedText();
  const session = createSession(version, navigator.webdriver || import.meta.env.DEV || location.hostname === 'localhost');
  const coarse = matchMedia('(pointer: coarse)');
  let slow = frameBudget();
  window.addEventListener('keydown', () => session.device('keyboard'), true);
  window.addEventListener('pointerdown', e => session.device(e.pointerType === 'touch' ? 'touch' : 'pointer'), true);
  const canvas = element<HTMLCanvasElement>('road');
  const newSeed = () => Math.floor(Math.random() * 2 ** 32);
  // Playtest hook: ?events=bridge,truck limits the opening draw for this tab.
  const requested = (new URLSearchParams(location.search).get('events') ?? '').split(',')
    .filter((id): id is MegaEvent => [...MEGA_EVENTS, ...PROTOTYPE_EVENTS].includes(id as MegaEvent));
  const eventAt = new URLSearchParams(location.search).get('eventAt');
  if (eventAt !== null) setEventStart(Number(eventAt));
  // Playtest hook: ?slices=1 puts a slice trail on every course with room, ?slices=0 on none.
  const slices = new URLSearchParams(location.search).get('slices');
  if (slices === '1' || slices === '0') setSliceTrails(slices === '1' ? 'force' : 'off');
  // Test hook: browser tests hand the page recorded courses, so their routes do not depend on course generation.
  const recorded = navigator.webdriver ? (window as { courseRecordings?: CourseRecording[] }).courseRecordings : undefined;
  if (recorded) useRecordedCourses(recorded);
  // Playtest hook: ?mystery=on offers a Mystery Box on every delivery it may, ?mystery=off on none. Like the other
  // hooks, it keeps to this tab's own save.
  const boxes = new URLSearchParams(location.search).get('mystery');
  const boxSwitch = boxes === 'on' || boxes === 'off' ? boxes : undefined;
  const playtest = setEventPool(requested) || eventAt !== null || slices !== null || boxSwitch !== undefined
    || recorded !== undefined;
  let run = createRun('menu', newSeed());
  let forcing = false;
  const progression = createProgression(playtest ? () => window.sessionStorage : undefined, undefined,
    () => forcing ? 0 : Math.random());
  /** Whether the course about to start has a box. The Daily never has one. */
  function offerBox() {
    if (boxSwitch === 'off') return false;
    forcing = boxSwitch === 'on';
    const offered = progression.offerBox();
    forcing = false;
    return offered;
  }
  // HUD tips plate. The burst model only displays gains read from the progression snapshot.
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const tipsBurst = createTipsBurst(() => reducedMotion.matches, 7, () => audio.coinTick());
  const tipsView = createTipsView(tipsBurst, cabinet, element('tips-plate'), element('tips'), element('tip-label'), element('driving-tip'), element<HTMLCanvasElement>('tips-coins'));
  const shiftTips = () => totalTips(progression.snapshot().tips);
  let world: Awaited<ReturnType<typeof createWorld>>;
  play.disabled = true;
  try {
    // The code itself is the first tenth of the bar.
    let loaded = 0.1;
    world = await createWorld(canvas, run.course, share => {
      loaded = Math.max(loaded, 0.1 + 0.9 * share);
      play.style.setProperty('--loaded', loaded.toFixed(3));
    });
  } catch (error) {
    console.error(error);
    if (/webgl/i.test(String(error))) setText(element('load-error'), 'This browser cannot show the game. It needs WebGL 2.');
    // index.html sets the same mark when this script itself does not arrive.
    document.documentElement.dataset.loadFailed = '';
    sound.disabled = true;
    return;
  }
  const graphics = element<HTMLFieldSetElement>('graphics');
  const graphicsButton = element<HTMLButtonElement>('toggle-graphics');
  const options = graphics.querySelectorAll('input');
  const graphicsKey = 'pizza-shift-panic.graphics';
  let savedMode: string | null = null;
  try {
    savedMode = localStorage.getItem(graphicsKey);
  } catch { /* Storage may be blocked. */ }
  let currentMode: 'retro' | 'sharp' = savedMode === 'retro' ? 'retro' : 'sharp';
  function applyGraphics() {
    world.setGraphicsMode(currentMode);
    for (const option of options) option.checked = option.value === currentMode;
    const name = currentMode === 'retro' ? 'Retro' : 'Sharp';
    setText(graphicsButton, name);
    graphicsButton.setAttribute('aria-label', name + ' graphics, switch mode');
  }
  function selectGraphics(mode: 'retro' | 'sharp') {
    currentMode = mode;
    slow = frameBudget();
    applyGraphics();
    try {
      localStorage.setItem(graphicsKey, mode);
    } catch { /* Keep the selection for this session. */ }
  }
  function toggleGraphics() {
    selectGraphics(currentMode === 'retro' ? 'sharp' : 'retro');
  }
  applyGraphics();
  graphicsButton.addEventListener('click', toggleGraphics);
  for (const option of options) {
    const mode = option.value;
    if (mode !== 'retro' && mode !== 'sharp') continue;
    option.addEventListener('change', () => selectGraphics(mode));
  }
  graphics.disabled = false;
  play.disabled = false;
  setText(play.querySelector<HTMLElement>('.shade')!, 'Deliver');
  cabinet.removeAttribute('data-loading');
  for (const id of ['title-sound', 'open-settings']) element<HTMLButtonElement>(id).disabled = false;
  const audio = createAudio();
  // Browsers require a gesture before the title theme can start.
  window.addEventListener('pointerdown', audio.unlock, { once: true });
  window.addEventListener('keydown', audio.unlock, { once: true });
  const held = new Set<string>();
  const touchButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-drive]'));
  const touchHeld = new Map<string, HTMLElement>();
  const fadeTouchControls = (faded: boolean) => cabinet.toggleAttribute('data-touch-faded', faded);
  window.addEventListener('touchstart', () => fadeTouchControls(false), { capture: true, passive: true });

  function holdTouch(id: string, button: HTMLElement) {
    touchHeld.set(id, button);
    button.dataset.held = '';
  }

  function releaseTouch(id: string) {
    const button = touchHeld.get(id);
    touchHeld.delete(id);
    if (button && !Array.from(touchHeld.values()).includes(button)) delete button.dataset.held;
  }

  function clearTouch() {
    touchHeld.clear();
    for (const button of touchButtons) delete button.dataset.held;
  }

  for (const button of touchButtons) {
    // Cancel the native touch gesture before WebKit can start a long press.
    button.addEventListener('touchstart', (event) => {
      event.preventDefault();
      for (const touch of Array.from(event.changedTouches)) holdTouch(`touch:${touch.identifier}`, button);
    }, { passive: false });
    for (const name of ['touchend', 'touchcancel'] as const) {
      button.addEventListener(name, (event) => {
        event.preventDefault();
        for (const touch of Array.from(event.changedTouches)) releaseTouch(`touch:${touch.identifier}`);
      }, { passive: false });
    }
    button.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'touch' || event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      holdTouch(`pointer:${event.pointerId}`, button);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      button.addEventListener(event, (pointerEvent) => releaseTouch(`pointer:${pointerEvent.pointerId}`));
    }
    const keyId = `key:${button.dataset.drive}`;
    button.addEventListener('keydown', (event) => {
      if (event.code !== 'Enter' && event.code !== 'Space') return;
      event.preventDefault();
      event.stopPropagation();
      holdTouch(keyId, button);
    });
    button.addEventListener('keyup', (event) => {
      if (event.code === 'Enter' || event.code === 'Space') releaseTouch(keyId);
    });
    button.addEventListener('blur', () => releaseTouch(keyId));
  }

  const touchPressed = (action: string) => touchButtons.some(
    (button) => button.dataset.drive === action && button.dataset.held !== undefined,
  );
  const acceptedKeys = new Set(['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyR']);
  let shownPhase: Phase = 'menu';
  const feedback = createCallout();
  let previousDistance = 0;
  let previousOffset = 0;
  let previousHeight = 0;
  let accumulator = 0;
  // Optional impact pause (?impactPause): a 50 ms hold on major wipeouts in the live loop only. The manual clock
  // used by tests always steps exactly.
  const search = new URLSearchParams(location.search);
  const impactPause = search.has('impactPause') && !search.has('manualClock');
  const hold = createImpactHold();
  let countdownFrame = 0;
  // ?intro=swoop|slam|crane|cuts repeats one opening shot for recordings and tests.
  const intro = createIntro(search.has('manualClock') || search.has('debug') ? search.get('intro') : undefined);
  // The pizzeria behind the main menu, and the push in when a run leaves it (title-scene.ts).
  const title = createTitle();
  const shop = element('shop');
  const home = element('home');
  let freeArea: FreeArea | undefined;
  let measured = false;
  let tall = false;
  // The window, the logo and the text size move the menu, so measure again after any of them.
  const layoutObserver = new ResizeObserver(() => { measured = false; });
  for (const node of [cabinet, element('headline'), home]) layoutObserver.observe(node);
  /** What the menu leaves free for the picture: between the logo and the cards in portrait, right of the column otherwise. */
  function measureMenu() {
    const strip = element('tickets') as HTMLDetailsElement;
    // Panels, an open strip and a leaving run keep the last picture instead of moving it.
    if (home.hidden || strip.open) return;
    const frame = cabinet.getBoundingClientRect();
    if (!frame.width || !frame.height) return;
    measured = true;
    if (frame.height > frame.width) {
      freeArea = { left: 0.05, right: 0.95, top: (element('headline').getBoundingClientRect().bottom - frame.top) / frame.height + 0.005,
        bottom: (strip.getBoundingClientRect().top - frame.top) / frame.height - 0.012 };
    } else {
      freeArea = { left: (home.getBoundingClientRect().right - frame.left) / frame.width + 0.02, right: 0.98, top: 0.11, bottom: 0.97 };
    }
  }
  let padStartHeld = false;
  let padDirection = 0;
  let paused = document.hidden;
  let resumed = false;
  let daily: Challenge | undefined;
  let padAction = '';
  let firstDelivery = false;
  let celebrationUntil = 0;
  // A ticket, rank or medal message keeps the milestone line: a later New best does not replace it.
  let ticketUntil = 0;
  let medalUntil = 0;
  // While a Mystery Box message is on screen.
  let boxUntil = 0;
  let announcedHits = 0;
  const nearStreak = element('near-streak-anchor');
  let lines = 0;
  // Close call: a 140 ms streak on the edge the hazard passed, once per award. Omitted with reduced motion.
  function closeCallStreak(side: number) {
    if (reducedMotion.matches || !side) return;
    nearStreak.dataset.side = String(side);
    nearStreak.getAnimations().forEach(animation => animation.cancel());
    nearStreak.animate([{ opacity: 0 }, { opacity: 1, offset: .25 }, { opacity: 0 }], { duration: 140, easing: 'ease-out' });
  }
  const milestone = element('milestone');
  const coach = element('coach');
  // The garage opened from the results shows the scooter at the start of the next course, wherever the shift ended:
  // mid-air, falling or crashed. It stays behind the results afterwards, and Play Again rides the same course. The
  // finished `run` is untouched, because the results still read it.
  let parked: Run | undefined;
  function park() {
    if (run.phase !== 'timeout' || parked) return;
    parked = retryRun(run, daily?.seed ?? newSeed(), !!daily);
    parked.phase = 'menu';
  }
  const menu = createMenu(progression, world.paint, challenge => launch(challenge), session,
    { focus: world.setGarageFocus, orbit: world.orbitGarage, release: world.releaseGarage, reset: world.resetGarage, park }, () => audio.celebrate(),
    kind => { audio.unlock(); audio.box(kind); });
  element('home-button').onclick = () => {
    daily = parked = undefined;
    run = createRun('menu', newSeed());
    previousDistance = previousOffset = previousHeight = accumulator = 0;
    hold.clear();
    cabinet.dataset.phase = shownPhase = 'menu';
    menu.reset();
  };
  play.addEventListener('click', () => launch(daily));
  function launch(challenge?: Challenge) {
    daily = challenge;
    // Portals such as CrazyGames provide fullscreen themselves, so only ask when standalone.
    const embedded = window.self !== window.top;
    if (!embedded && !document.fullscreenElement && document.fullscreenEnabled) {
      // The game already fills the viewport if the browser declines fullscreen.
      void gameSurface?.requestFullscreen?.().catch(() => undefined);
    }
    start();
  }
  restart.addEventListener('click', start);
  // The header's button, and its icon on the title screen.
  const soundIcon = element<HTMLButtonElement>('title-sound');
  for (const control of [sound, soundIcon]) control.addEventListener('click', () => {
    audio.unlock();
    const muted = audio.toggle();
    const label = muted ? 'Sound off' : 'Sound on';
    for (const node of [sound, soundIcon]) node.setAttribute('aria-pressed', String(muted));
    setText(sound, label);
    soundIcon.setAttribute('aria-label', label);
  });

  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.code === 'KeyG') {
      if (!event.repeat) toggleGraphics();
      return;
    }
    if (event.target instanceof HTMLInputElement && graphics.contains(event.target)) return;
    if (!acceptedKeys.has(event.code)) return;
    event.preventDefault();
    held.add(event.code);
    if (!event.repeat && event.code !== 'KeyR') skipIntro();
    if (!event.repeat) fadeTouchControls(true);
    // The garage opened from the results owns the screen, as Start on a gamepad already respects.
    if (event.code === 'KeyR' && !event.repeat && run.phase !== 'menu' && !menu.inPanel()) start();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  function skipIntro() {
    title.skip();
    intro.skip();
  }
  window.addEventListener('pointerdown', skipIntro);
  // A hidden tab, or an embedding page that takes focus away (iframe portals), pauses the run.
  // Regaining visibility or focus resumes it, and the first frame after resuming does not advance.
  let unfocused = false;
  // Set while a rewarded ad is on screen. It joins the visibility and focus checks.
  let adPaused = false;
  function applyPause() {
    const next = document.hidden || unfocused || adPaused;
    if (next === paused) return;
    paused = next;
    cabinet.toggleAttribute('data-paused', paused);
    resumed = !paused;
    session.riding(!paused && run.phase === 'run');
    countdownFrame = performance.now();
    accumulator = 0;
    hold.clear();
    held.clear();
    clearTouch();
    audio.update(run, paused);
  }
  window.addEventListener('blur', () => {
    unfocused = true;
    applyPause();
  });
  window.addEventListener('focus', () => {
    unfocused = false;
    applyPause();
  });
  document.addEventListener('visibilitychange', applyPause);

  const adSource = adProvider();
  const ads = createAdController({
    provider: adSource,
    hooks: {
      pause() {
        adPaused = true;
        applyPause();
      },
      resume() {
        adPaused = false;
        applyPause();
        // The break panel took focus, so return it to the boost button or, once granted, Play Again.
        if (!overlay.hidden) (tipBoost.hidden ? play : tipBoost).focus({ preventScroll: true });
      },
      grant({ adId }) {
        if (!progression.grantTipBoost(adId)) return;
        renderTips(progression.snapshot(), true);
        renderTickets(progression.snapshot());
        // The doubled tips may cover the next item.
        renderGarageOffer(progression.snapshot());
      },
    },
  });
  // Intervals keep running in hidden tabs, where requestAnimationFrame does not, so an ad still settles.
  setInterval(() => ads.tick(), 1000);
  const tipBoost = element<HTMLButtonElement>('tip-boost');
  tipBoost.addEventListener('click', () => ads.request('results-tip-boost', 0));

  function start() {
    // An ad on screen owns the results overlay, so a restart waits until it settles.
    if (ads.isBusy()) return;
    const previous = run.phase;
    menu.leave();
    progression.start(run, daily);
    tipsBurst.reset(shiftTips());
    ads.beginShift();
    firstDelivery = !progression.snapshot().profile.records.pizzas;
    celebrationUntil = ticketUntil = medalUntil = announcedHits = 0;
    setText(milestone, '');
    audio.unlock();
    clearTouch();
    const seed = daily?.seed ?? (run.phase === 'menu' ? run : parked)?.course.seed ?? newSeed();
    run = run.phase === 'menu' ? createRun('countdown', seed) : retryRun(run, seed, !!daily);
    run.mysteryHere = offerBox();
    boxUntil = 0;
    parked = undefined;
    intro.start(run.course.seed, run.countdown, previous !== 'menu');
    if (previous === 'menu') title.leave();
    else title.skip();
    session.start(run, previous, !!daily);
    cabinet.dataset.seed = String(run.course.seed);
    cabinet.dataset.mode = daily ? 'daily' : 'regular';
    countdownFrame = performance.now();
    previousDistance = 0;
    previousOffset = 0;
    previousHeight = 0;
    accumulator = 0;
    hold.clear();
    feedback.reset();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    showPhase();
    renderHud();
  }

  // Each count lands with a punch, and GO! rushes past the camera. Transforms only, so the HUD never moves.
  let punch: Animation | undefined;
  function punchCount(text: string) {
    punch?.cancel();
    punch = undefined;
    if (reducedMotion.matches) return;
    if (run.phase === 'countdown' && !paused) {
      punch = callout.animate([{ transform: 'scale(3.2) rotate(-8deg)', opacity: 0 }, { transform: 'scale(1.4) rotate(2deg)', opacity: 1, offset: .6 },
        { transform: 'scale(1.5)', opacity: 1 }], { duration: 260, easing: 'ease-out' });
    } else if (text === messages.go) {
      punch = callout.animate([{ transform: 'scale(.8)' }, { transform: 'scale(2.2)', offset: .35 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    }
  }

  function showPhase() {
    if (shownPhase === run.phase) return;
    shownPhase = run.phase;
    session.riding(!paused && run.phase === 'run');
    cabinet.dataset.phase = shownPhase;
    tally.hidden = shownPhase !== 'delivery';
    const live = shownPhase === 'countdown' || shownPhase === 'run' || shownPhase === 'delivery';
    hud.hidden = !live;
    restart.hidden = !live;
    graphicsButton.hidden = !live;
    overlay.hidden = live;
    if (!live) cabinet.classList.remove('boosting', 'super-turbo', 'impact');
    if (live) return;
    tipsBurst.reset(shiftTips());
    const progress = progression.snapshot();
    renderResults(run, progress, adSource.ready());
    menu.results();
    if (progress.tips.achievements || progress.tips.daily) audio.celebrate();
    document.querySelector<HTMLAnchorElement>('#results .feedback')!.href =
      feedbackUrl(`\nShift seed: ${run.course.seed}\nDelivery at timeout: ${run.section + 1}`);
  }

  function emit(cue: Cue, award?: Award) {
    session.cue(run, cue);
    const previous = progression.snapshot();
    const finished = progression.record(run, cue);
    // The delivery settled this course's box: decide the next one.
    if (cue === 'deliver') run.mysteryHere = offerBox();
    const current = progression.snapshot();
    tipsBurst.earn(previous.tips, current.tips, run.phase);
    // Before the impact check, which returns early: a crash cue can finish a ticket too.
    for (const id of finished.tickets) session.ticket(id, run);
    if (finished.rank) session.rank(finished.rank, run);
    for (const id of finished.medals) session.medal(id, run);
    if (finished.stamp) session.stamp(finished.stamp, run);
    const found = finished.found ?? [];
    for (const key of found) session.unlock(key);
    if (finished.box) {
      session.box(finished.box, run);
      boxUntil = celebrationUntil = ticketUntil = performance.now() + 2600;
      setText(milestone, messages.mysteryGrab + (firstBox(previous.profile) ? '\nYours to keep · Opens after the shift' : ''));
      // An event's drop sounds after the event's own success.
      if (finished.box !== 'road') audio.box('grab', 0.6);
    }
    // The results celebrate achievements and the medal tips themselves.
    const resultsCheer = () => run.phase === 'timeout' && (current.tips.achievements || current.tips.daily);
    let cheered = false;
    const done = finished.tickets.length;
    if (done || finished.medals.length || found.length) {
      // One line each, so a medal and a first ticket on the same delivery are both read.
      const lines = [
        finished.rank ? rankMessage(finished.rank) : '',
        medalMessage(finished.medals, finished.stamp),
        ...found.map(foundMessage),
        done && !finished.rank ? `${done > 1 ? done + ' tickets' : 'Ticket'} done · +${done * ticketTips}` : '',
      ].filter(Boolean);
      const now = performance.now();
      // A medal and a message still on screen stack, whichever came first.
      if (now < medalUntil || now < boxUntil || (finished.medals.length && now < ticketUntil)) {
        lines.unshift(...(milestone.textContent ?? '').split('\n').filter(line => !lines.includes(line)));
      }
      // Two lines at most: the tally sits right below on a short screen. The oldest has been read the longest, but a
      // Mystery Box just saved keeps its line.
      lines.splice(now < boxUntil ? 1 : 0, lines.length - 2);
      setText(milestone, lines.join('\n'));
      celebrationUntil = ticketUntil = now + (lines.length > 1 ? 2600 : 1800);
      if (finished.medals.length) medalUntil = celebrationUntil;
      if (!resultsCheer()) audio.celebrate();
      cheered = true;
    }
    const impact = cue === 'traffic' || cue === 'truckHit' || cue === 'hit' || cue === 'fall' || cue === 'freightHit'
      || cue === 'floodHit' || cue === 'heliHit' || cue === 'craneHit' || cue === 'trainHit' || cue === 'cloudMiss';
    if (impact) {
      if (announcedHits === run.hits || run.deliveries > run.section) return;
      announcedHits = run.hits;
      if (impactPause && MAJOR_IMPACTS.has(cue) && run.phase === 'run' && !reducedMotion.matches) hold.trigger();
    }
    // The train's warning and horn sound from its side of the road.
    audio.play(cue, cue === 'trainWarning' || cue === 'trainHorn' ? (run.course.train?.side ?? 0) * 0.8 : 0);
    if (cue === 'near') {
      const side = run.nearMiss?.seq === run.closeCalls ? run.nearMiss.side : 0;
      audio.nearMiss(side);
      closeCallStreak(side);
    }
    for (const id of current.profile.earned.slice(previous.profile.earned.length)) session.unlock(id);
    const records = milestones(previous.before.records, previous.profile.records, current.profile.records);
    if (records.length) {
      if (performance.now() >= ticketUntil) {
        setText(milestone, 'New best · ' + records.join(' + '));
        celebrationUntil = performance.now() + 1800;
      }
      if (!cheered && !resultsCheer()) audio.celebrate();
    }
    if (cue === 'truckSmash' || cue === 'tremor' || cue === 'fracture'
      || cue === 'heliSwing' || cue === 'heliCrash' || cue === 'bridgeLift' || cue === 'craneSwing'
      || cue === 'trainHorn' || cue === 'slice' || cue === 'mysteryGrab') return;
    const label = cue === 'land' ? `${run.peakHeight.toFixed(1)} M · LANDING BOOST!`
      : cue === 'fall' && run.course.bridge ? `IN THE CANAL! −${WIPEOUT_PENALTY} SEC` : messages[cue];
    feedback.show(run.elapsed, cue, label, impact, award);
  }

  function readInput(): Input {
    const pad = navigator.getGamepads?.().find((candidate) => candidate?.mapping === 'standard');
    const pressed = (index: number) => pad?.buttons[index]?.pressed ?? false;
    const startPressed = pressed(9);
    const padLeft = pressed(14);
    const padRight = pressed(15);
    const axis = pad?.axes[0] ?? 0;
    const stick = Math.abs(axis) > 0.16 ? axis : 0;
    const direction = Number(padRight) - Number(padLeft) || Math.sign(stick);
    if ((startPressed && !padStartHeld) || (direction && direction !== padDirection)) fadeTouchControls(true);
    const action = pressed(1) ? 'back' : pressed(0) ? 'select' : pressed(12) ? 'up' : pressed(13) ? 'down'
      : direction < 0 ? 'left' : direction > 0 ? 'right' : '';
    if (action || startPressed) session.device('gamepad');
    if (!overlay.hidden && action && action !== padAction && !ads.isBusy()) menu.navigate(action);
    padAction = action;
    if (startPressed && !padStartHeld && !menu.inPanel()) start();
    padStartHeld = startPressed;
    padDirection = direction;
    const steer = Number(held.has('KeyD') || held.has('ArrowRight') || padRight || touchPressed('right'))
      - Number(held.has('KeyA') || held.has('ArrowLeft') || padLeft || touchPressed('left'));
    return { steer: steer || stick };
  }

  const hudTurbo = createTurboTrace();
  let ringPop: Animation | undefined;
  // The ring's length is the turbo time left. It pops on each addition, except with reduced motion.
  function renderTurboRing() {
    const { gain } = hudTurbo(run);
    turboRing.style.setProperty('--turbo-fill', String(ringFill(run.boost)));
    turboRing.toggleAttribute('data-over', ringOverflows(run.boost));
    if (run.boost <= 0 || reducedMotion.matches) {
      ringPop?.cancel();
      ringPop = undefined;
    } else if (gain) {
      ringPop?.cancel();
      ringPop = turboRing.animate([{ transform: 'scale(1)', filter: 'brightness(1)' },
        { transform: 'scale(1.1)', filter: 'brightness(1.6)', offset: .35 }, { transform: 'scale(1)', filter: 'brightness(1)' }],
      { duration: 220, easing: 'ease-out' });
    }
  }

  function renderHud() {
    if (hud.hidden) return;
    renderTurboRing();
    combo.hidden = !run.comboCount;
    if (run.comboCount) {
      const tier = comboTier(run.comboCount);
      setText(comboLabel, run.comboCount === 1 ? '1 / 2' : `${run.comboCount} chain`);
      setText(comboTierText, `×${tier}`);
      combo.toggleAttribute('data-hot', tier >= 3);
      combo.style.setProperty('--life', String(run.comboTicks / COMBO_TICKS));
    }
    const secondsLeft = deliverySecondsLeft(run);
    setText(clock, secondsLeft.toFixed(1));
    timePlate.toggleAttribute('data-low', secondsLeft < 10);
    if (run.phase === 'delivery') {
      const points = deliveryTally(run);
      comboBank.hidden = !points.comboBonus;
      setText(comboBonus, `+${points.comboBonus}`);
      setText(deliveryPoints, `+${points.deliveryPoints}`);
      setText(timeBonusLabel, `Time bonus · ${points.seconds}s × ${points.pointsPerSecond}`);
      setText(timeBonus, `+${points.counted} / ${points.timePoints}`);
      setText(deliveryTotal, String(points.total));
    } else {
      setText(score, String(Math.floor(run.score)));
    }
    // A struck train holds the rider still, so the dial reads zero until the recovery.
    const dialSpeed = run.trainBeat === undefined ? run.speed : 0;
    setText(speed, String(Math.round(dialSpeed * 3.6)));
    speedDial.style.setProperty('--speed-fill', String(Math.min(1, Math.max(0, dialSpeed / TURBO_SPEED))));
    const continuing = run.deliveries > run.section;
    setText(remaining, continuing ? 'DELIVERED' : `${Math.max(0, Math.ceil(DELIVERY_START - run.distance))} m`);
    progress.value = Math.min(DELIVERY_START, run.distance);
    deliverySegs.style.setProperty('--fill', String(progress.value / DELIVERY_START));
    const steepDrop = run.course.elevation(run.distance + 18) < run.course.elevation(run.distance) - 6;
    const bayDifference = run.course.deliveryOffset - run.offset;
    const bayHint = Math.abs(bayDifference) <= DELIVERY_HALF_WIDTH
      ? 'LINED UP · STAY STRAIGHT' : bayDifference > 0 ? 'DELIVERY BAY →' : '← DELIVERY BAY';
    const roof = run.course.rooftop;
    const jumps = run.course.jumps;
    const fork = run.course.rampForks.find(([ramp]) => run.distance > ramp.lip - 50 && run.distance < ramp.lip);
    const forkHint = fork?.map((ramp, index) => {
      const label = ramp.tossesPizza ? 'PIZZA RAMP' : ramp.kick < 10 ? 'LOW RAMP' : 'JUMP RAMP';
      return index === 0 ? `← ${label}` : `${label} →`;
    }).join(' · ');
    const loose = run.loosePizza;
    const pizzaGap = loose ? loosePizzaPose(loose).offset - run.offset : 0;
    const leftRoof = roof && roof.offset < 0;
    const rooftopHint = roof && run.distance > roof.launch - 36
      && (run.distance < roof.launch || (run.airHeight > 0.5 && run.distance < roof.ramp.lip));
    // A struck train ends its guidance: the ramp is behind a broken gate.
    const trainOver = run.trainOutcome && run.course.train && run.distance < run.course.train.landing;
    // A missed cloud ends it too: the fall to the road has no cloud to point at.
    const cloudOver = run.cloudOutcome === 'miss';
    const target = trainOver || cloudOver ? undefined : eventTarget(run.course, run.distance);
    const gap = target ? target.offset - run.offset : 0;
    const bridge = run.course.bridge;
    const label = bridge ? (run.distance < bridge.ramp.lip ? 'BRIDGE RAMP' : 'LAND ON DECK')
      : run.course.flood ? 'SCAFFOLD' : run.course.crane ? 'SAFE LANE' : run.course.train && !run.trainOutcome ? 'TRAIN RAMP'
        : run.course.clouds ? 'CLOUD RAMP' : target?.jump ? 'CYAN RAMP' : 'SAFE SIDE';
    // The last drop from the final cloud shows the bay early, but only when it is close enough to be next.
    const cloudDrop = run.course.clouds !== undefined && run.cloudFlight?.cloud === run.course.clouds.clouds.length
      && run.course.clouds.landing > BAY_SCORE_START - 230;
    const truckRamp = run.course.truck?.ramp;
    const truckHint = truckRamp && run.distance > truckRamp.lip - 48 && run.distance < truckRamp.lip;
    const truckGap = truckRamp ? truckRamp.offset - run.offset : 0;
    const trail = run.course.sliceTrail;
    // The counter appears with the slices and stays long enough to read the last one.
    const counting = sliceCounterShown(run);
    sliceCounter.hidden = !counting;
    if (trail && counting) {
      const count = `${run.slicesCollected.size}/${trail.slices.length}`;
      if (sliceCount.textContent !== count) {
        setText(sliceCount, count);
        sliceCounter.style.setProperty('--count', String(run.slicesCollected.size));
        // A pop as each wedge fills.
        if (run.slicesCollected.size && !reducedMotion.matches) {
          sliceCounter.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'ease-out' });
        }
      }
      sliceCounter.toggleAttribute('data-full', run.slicesCollected.size === trail.slices.length);
    }
    const sliceGap = trail ? trail.ramp.offset - run.offset : 0;
    const sliceHint = trail && !run.sliceLaunch && run.distance > trail.start - 40 && run.distance < trail.ramp.lip
      ? (Math.abs(sliceGap) <= trail.ramp.halfWidth - 0.4 ? 'SLICE RAMP ↑' : sliceGap > 0 ? 'SLICE RAMP →' : '← SLICE RAMP') : '';
    const feature = run.course.approach;
    const alley = run.course.alley;
    const underpassHint = feature?.kind === 'underpass' && run.distance >= feature.start && run.distance < feature.ramp.lip;
    const event = run.course.freight;
    const approaching = event && run.distance >= event.warning && run.distance < event.distance && !run.freightOutcome;
    const freightHint = approaching && event ? (run.offset > 8.6 && alley ? 'ALLEY BYPASS ↑'
      : event.kind === 'squeeze' ? (event.target < 0 ? 'SQUEEZE · LEFT THEN RIGHT' : 'SQUEEZE · RIGHT THEN LEFT')
      : event.kind === 'pullout' ? (event.target < 0 ? 'BUS PULLING OUT · KEEP LEFT' : 'BUS PULLING OUT · KEEP RIGHT')
      : event.kind === 'gates' ? 'GATES · CENTER ↑' : event.target < 0 ? '← CARGO · KEEP LEFT' : 'CARGO · KEEP RIGHT →') : '';
    const hint = continuing ? (run.phase === 'delivery' ? '' : 'NEXT DELIVERY ↑')
      : freightHint ? freightHint
      : loose ? (Math.abs(pizzaGap) < 0.75 ? 'HOLD UNDER THE PIZZA' : pizzaGap > 0 ? 'CATCH PIZZA →' : '← CATCH PIZZA')
      : run.onRooftop && roof ? (run.distance < roof.ramp.lip
        ? 'CHAIN RAMP ↑' : 'FOLLOW THE GREEN DECK')
      : target && run.falling === undefined ? (Math.abs(gap) < 1 ? label + ' ↑' : gap > 0 ? label + ' →' : '← ' + label)
      : truckHint ? (Math.abs(truckGap) <= 0.65 ? 'TRUCK RAMP ↑' : truckGap > 0 ? 'TRUCK RAMP →' : '← TRUCK RAMP')
      : rooftopHint ? (leftRoof ? '← ROOFTOP · STREET ↑' : 'STREET ↑ · ROOFTOP →')
      : forkHint ? forkHint
      : jumps.vans !== undefined && run.distance > jumps.vans - 30 && run.distance < jumps.vans
        ? (run.course.deliveryOffset > 0 ? 'VAN RAMP · LONG LEFT · SHORT RIGHT' : 'VAN RAMP · SHORT LEFT · LONG RIGHT')
      : sliceHint ? sliceHint
      : jumps.delivery && run.distance > jumps.delivery.lip - 24 && run.offset * Math.sign(jumps.delivery.offset) > 4.6
        && run.distance <= BAY_SCORE_END ? (run.airHeight > 0 ? bayHint : 'BAY JUMP ↑')
      : run.airHeight > 0 && run.distance > 885 && run.distance <= BAY_SCORE_END ? bayHint
      : cloudDrop ? bayHint
      : run.airHeight > 0.5 ? `AIR · ${run.airHeight.toFixed(1)} M`
      : underpassHint ? 'LOW ROAD ↑ · HIGH ROAD →'
      : run.distance > BAY_SCORE_END && run.distance < BAY_MISS_DISTANCE ? 'OVERSHOT · LINE UP SOONER'
      : run.distance > 885 ? bayHint
        : alley && run.distance > ALLEY_END - 20 && run.distance < ALLEY_END + 30 && run.offset > 7 ? 'MERGE LEFT ←'
          : alley && run.distance > ALLEY_START - 54 && run.distance < ALLEY_START + 9 ? 'MARKET ALLEY →'
            : steepDrop ? 'STEEP DESCENT ↓' : boxHint(run);
    setText(route, hint);
    if (performance.now() >= celebrationUntil) setText(milestone, '');
    milestone.toggleAttribute('data-box', performance.now() < boxUntil);
    const lesson = !firstDelivery || run.section ? ''
      : continuing ? 'Next stop · Fresh clock, same score'
      : run.phase === 'countdown' ? 'Steer to the gold bay'
      : run.elapsed < 2 ? 'Auto gas · Steer left or right'
      : truckHint ? 'Take cyan to jump the truck'
      : target && run.course.event === 'flood' ? 'Ride the scaffold above the water'
      : target && run.course.event === 'helicopter' ? 'Ride the lane without the container'
      : target && run.course.event === 'wreckingBall' ? 'Slip behind the ball on the safe side'
      : run.distance > 850 ? 'Gold bay · Line up to auto-brake' : '';
    const dailyLine = !daily || continuing ? '' : dailyStatus(run, progression.snapshot().profile.daily[daily.key]);
    const contact = run.impact > 0 && run.contact && !['truckHit', 'fall', 'floodHit', 'heliHit', 'craneHit', 'trainHit', 'cloud', 'flood', 'container', 'wrecking ball', 'train'].includes(run.contact)
      ? (contactNames[run.contact] ?? run.contact.toUpperCase()) + ' · Keep steering' : '';
    const district = run.phase === 'countdown' || (run.section && run.distance < 30) ? run.course.district : '';
    const optional = orderHint(run);
    const safeHint = dailyLine && (!optional || run.elapsed % 6 >= 4) ? dailyLine : optional;
    const orderMessage = run.phase === 'delivery'
      ? run.orderWon && run.order ? `Order complete · +${orders[run.order][2]} tips` : ''
      : continuing ? optional : '';
    setText(coach, contact || orderMessage || lesson || district || (!hint && run.elapsed >= feedback.until ? safeHint : ''));
    const banner = run.phase === 'delivery' ? 'PIZZA!'
      : run.phase === 'countdown' ? String(Math.ceil(run.countdown))
        : !continuing && run.elapsed < feedback.until ? feedback.text : '';
    const shown = paused ? 'PAUSED' : banner;
    if (callout.textContent !== shown) {
      setText(callout, shown);
      punchCount(shown);
    }
    cabinet.classList.toggle('boosting', run.boost > 0 && run.phase !== 'delivery');
    cabinet.classList.toggle('super-turbo', superTurbo(run));
    cabinet.classList.toggle('impact', run.impact > 0.47);
  }

  // One fixed simulation step, with the interpolation anchors the renderer uses between steps.
  function advanceStep(input: Input) {
    const { section, phase } = run;
    if (phase === 'countdown' && Math.abs(input.steer) > 0.2) skipIntro();
    previousDistance = run.distance;
    previousOffset = run.offset;
    previousHeight = riderHeight(run);
    step(run, input, emit);
    feedback.finishTick(run.comboCount, audio.combo);
    if (run.phase === 'delivery') {
      tipsBurst.updateDelivery(STEP, run.speed === 0, DELIVERY_CUT - run.deliveryTime);
    } else if (phase === 'delivery') {
      tipsBurst.reset(shiftTips());
    }
    if (run.section !== section) {
      previousDistance -= TRACK_END;
      feedback.reset();
    } else if (run.distance < previousDistance || run.distance - previousDistance > 2) {
      previousDistance = run.distance;
      previousOffset = run.offset;
      previousHeight = riderHeight(run);
    }
  }

  // Test hook, enabled only with ?manualClock in the URL. Browser runs then advance the simulation by exact
  // steps at a steering value the test chooses, so a route no longer depends on frame timing.
  const manualClock = new URLSearchParams(location.search).has('manualClock');
  if (manualClock) {
    Object.assign(window, {
      stepSimulation(steps: number, steer: number) {
        for (let i = 0; i < steps; i++) advanceStep({ steer });
        previousDistance = run.distance;
        previousOffset = run.offset;
        previousHeight = riderHeight(run);
        accumulator = 0;
        return {
          phase: run.phase, section: run.section, distance: run.distance, elapsed: run.elapsed, countdown: run.countdown,
          offset: run.offset, speed: run.speed, bayOffset: run.course.deliveryOffset, deliveryTime: run.deliveryTime,
          tipsShift: shiftTips(), tipsShown: tipsBurst.shown, coinsLive: tipsBurst.live, coinsQueued: tipsBurst.queued,
          lastBurstCoins: tipsBurst.lastBurstCoins,
          boost: run.boost, turboGain: run.turboGain, turboLost: run.turboLost, closeCalls: run.closeCalls, hits: run.hits,
        };
      },
    });
  }

  cabinet.dataset.phase = 'menu';
  world.engine.runRenderLoop(() => {
    const seconds = world.engine.getDeltaTime() / 1000;
    const delta = Math.min(seconds, 0.1);
    tipsBurst.updateDriving(paused || resumed ? 0 : seconds);
    if (!paused) {
      const input = readInput();
      const ms = resumed ? 0 : world.engine.getDeltaTime();
      resumed = false;
      session.frame(run, input.steer, ms);
      if (run.phase === 'run' && currentMode === 'sharp' && coarse.matches && slow(ms)) world.limitMobileResolution();
      // The manual clock (see stepSimulation) advances only when a test asks it to.
      if (!manualClock) {
        // Loading a new course can stall rendering. Let the stationary countdown
        // catch up to real time while keeping movement capped at 100 ms per frame.
        if (run.phase === 'countdown') {
          const now = performance.now();
          accumulator += Math.min((now - countdownFrame) / 1000, run.countdown + 0.1);
          countdownFrame = now;
        } else {
          // An impact hold takes its share of elapsed time first; that time is never simulated later.
          accumulator += hold.consume(delta);
        }
        accumulator = drainSteps(accumulator, STEP, hold, () => advanceStep(input));
        if (run.phase !== 'run') hold.clear();
      }
    }
    showPhase();
    renderHud();
    if (!paused) {
      lines = rampToward(lines, speedLinesTarget(run, reducedMotion.matches), delta);
      cabinet.style.setProperty('--lines', lines.toFixed(3));
      cabinet.toggleAttribute('data-lines', lines > 0);
    }
    // Before the draw, so the header and the picture change in the same frame. The garage keeps its own background.
    const onTitle = run.phase === 'menu' && shop.hidden === true;
    if (cabinet.hasAttribute('data-title') !== onTitle) cabinet.toggleAttribute('data-title', onTitle);
    if (onTitle && !cabinet.hasAttribute('data-scene')) cabinet.toggleAttribute('data-scene', true);
    if (onTitle && !measured) {
      // Turned while a panel was open: the last measurement is for the other layout.
      if (tall !== window.innerHeight > window.innerWidth) freeArea = undefined;
      tall = window.innerHeight > window.innerWidth;
      measureMenu();
    }
    const counting = run.phase === 'countdown' ? run.countdown - accumulator : undefined;
    const scene = title.frame(onTitle, paused ? 0 : delta, reducedMotion.matches, counting === undefined ? undefined : COUNTDOWN - counting);
    if (!scene && cabinet.hasAttribute('data-scene')) cabinet.removeAttribute('data-scene');
    world.setTitle(scene && { ...scene, area: freeArea });
    const shot = intro.frame(counting, paused ? 0 : delta,
      window.innerHeight > window.innerWidth, reducedMotion.matches);
    if (shot?.slammed) audio.play('land');
    audio.update(run, paused, shot?.rev);
    const fraction = accumulator / STEP;
    // Presentation freezes with the simulation during an impact hold.
    if (parked) world.draw(parked, delta);
    else world.draw(run, hold.holding ? 0 : delta, previousDistance + (run.distance - previousDistance) * fraction,
      previousOffset + (run.offset - previousOffset) * fraction,
      previousHeight + (riderHeight(run) - previousHeight) * fraction, shot);
    tipsView.render(world.riderScreenPosition);
  });
}

boot();
