/** The medal and stamp pictures. The style sheet holds the images, built by art/menu-icons/build.py, and fades an unearned medal. */
import type { Medal } from './unlocks.ts';

export const medalArt = (id: Medal) => `<span class="medal" data-medal="${id}" aria-hidden="true"></span>`;

/** One slot of the stamp card: a dashed ring when empty, a wax seal with a pizza slice when stamped. */
export const stampArt = (filled: boolean) => filled ? '<span class="stamp" data-filled aria-hidden="true"></span>'
  : '<svg class="stamp" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13.5" fill="#c4242c1f" stroke="#c4242c" stroke-width="2.6" stroke-dasharray="6 4.6"/></svg>';
