/**
 * The first seed whose route `works`, trying `preferred` first so an unchanged game costs one attempt. A layout change
 * then picks another seed by itself. Only seeds that `matches` count against `tries`: if that many comparable courses
 * all fail, the game broke rather than the seed, and this returns undefined.
 */
export function findSeed(works: (seed: number) => boolean, { preferred, matches = () => true, tries = 200 }: {
  preferred?: number; matches?: (seed: number) => boolean; tries?: number;
} = {}) {
  if (preferred !== undefined && matches(preferred) && works(preferred)) return preferred;
  for (let seed = 0, failed = 0; seed < 20000 && failed < tries; seed++) {
    if (!matches(seed)) continue;
    if (works(seed)) return seed;
    failed++;
  }
  return undefined;
}
