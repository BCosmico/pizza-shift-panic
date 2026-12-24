/** The main menu's icons: small shaded pictures built by art/menu-icons/build.py. */
import gearUrl from './assets/ui/menu-gear.png';
import helmetUrl from './assets/ui/menu-helmet.png';
import scooterUrl from './assets/ui/menu-scooter.png';
import soundOffUrl from './assets/ui/menu-sound-off.png';
import soundOnUrl from './assets/ui/menu-sound-on.png';
import trophyUrl from './assets/ui/menu-trophy.png';

// Empty alt: the button's own text or label names it.
const icon = (name: string, url: string) => `<img class="${name}" src="${url}" alt="" draggable="false">`;

/** The reward at the end of the stamp card. */
export const helmetIcon = icon('helmet', helmetUrl);
/** Marks an earned medal or a won helmet by shape, not by color alone. */
export const checkIcon = '<svg class="check" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="#18151f"/>'
  + '<path d="M4 8.4 7 11.2 12 5.2" fill="none" stroke="#83f0bd" stroke-width="2.6"/></svg>';

/** Fills the fixed places in index.html. */
export function drawMenuIcons() {
  for (const [selector, art] of [
    ['#open-settings', icon('icon', gearUrl)],
    ['#title-sound', icon('icon sound-on', soundOnUrl) + icon('icon sound-off', soundOffUrl)],
    ['#garage .scooter-icon', icon('icon', scooterUrl)], ['#bests .cup-icon', icon('icon', trophyUrl)],
  ]) document.querySelector(selector)!.innerHTML = art;
}
