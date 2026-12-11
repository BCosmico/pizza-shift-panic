export const DELIVERY_START = 940;
export const DELIVERY_END = 954;
export const DELIVERY_HALF_WIDTH = 1.35;
export const TRACK_END = 1000;
export const STEP = 1 / 60;
export const ALLEY_START = 357;
export const ALLEY_END = 520;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function smooth(from: number, to: number, value: number) {
  const fraction = clamp((value - from) / (to - from), 0, 1);
  return fraction * fraction * (3 - 2 * fraction);
}

export function center(distance: number) {
  return 38 * smooth(70, 180, distance)
    - 82 * smooth(225, 390, distance)
    + 74 * smooth(460, 615, distance)
    - 55 * smooth(668, 805, distance)
    + 30 * smooth(859, 950, distance);
}

export function elevation(distance: number) {
  return 21 * smooth(72, 152, distance) - 35 * smooth(170, 274, distance)
    + 14 * smooth(290, 362, distance) + 17 * smooth(465, 565, distance)
    - 13 * smooth(630, 699, distance) + 18 * smooth(705, 790, distance)
    - 24 * smooth(818, 928, distance);
}

export function roadWidth(distance: number) {
  return 8 + 5 * (smooth(310, ALLEY_START, distance) - smooth(ALLEY_END, 558, distance))
    + 1.6 * (smooth(105, 130, distance) - smooth(173, 194, distance))
    - 1.25 * (smooth(618, 640, distance) - smooth(688, 706, distance))
    + 1.4 * (smooth(774, 800, distance) - smooth(867, 902, distance));
}

export function inAlley(distance: number, offset: number) {
  return distance >= ALLEY_START && distance <= ALLEY_END && offset > 8.3;
}

export interface Hazard {
  distance: number;
  offset: number;
  width: number;
  length: number;
  kind: 'van' | 'cart' | 'barrels' | 'taxi' | 'crates' | 'pedestrian' | 'barricade' | 'island' | 'pier';
  crossing?: number;
  crossingLead?: number;
  crossingDuration?: number;
  paint?: string;
}

export const hazards: readonly Hazard[] = [
  { distance: 72, offset: 0, width: 1.65, length: 1.25, kind: 'crates' },
  { distance: 95, offset: 4.1, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 129, offset: -3.2, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 176, offset: 4.6, width: 1.7, length: 1.1, kind: 'crates' },
  { distance: 184, offset: -9.8, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 19.6 },
  { distance: 207, offset: -11, width: 1.65, length: 2.9, kind: 'van', crossing: 22 },
  { distance: 235, offset: -4.5, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 267, offset: 2.9, width: 1.6, length: 1, kind: 'barrels' },
  { distance: 301, offset: -3.4, width: 1.8, length: 1.1, kind: 'crates' },
  { distance: 325, offset: -10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 20 },
  { distance: 350, offset: 1.4, width: 1.2, length: 1.8, kind: 'cart' },
  { distance: 389, offset: -2.9, width: 1.5, length: 2.6, kind: 'taxi' },
  { distance: 411, offset: 9.1, width: 0.85, length: 1, kind: 'barrels' },
  { distance: 449, offset: 12.35, width: 0.65, length: 1, kind: 'barrels' },
  { distance: 457, offset: -3.5, width: 1.55, length: 1.05, kind: 'crates' },
  { distance: 514, offset: -2.6, width: 1.5, length: 2.8, kind: 'taxi' },
  { distance: 544, offset: 10, width: 1.1, length: 1.6, kind: 'cart', crossing: -20, crossingLead: 30 },
  { distance: 573, offset: 10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: -20 },
  { distance: 622, offset: -3.7, width: 1.6, length: 2.8, kind: 'taxi' },
  { distance: 657, offset: 3.8, width: 1.8, length: 1.2, kind: 'crates' },
  { distance: 697, offset: 3, width: 1.55, length: 1.25, kind: 'barrels' },
  { distance: 748, offset: -10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: 20 },
  { distance: 766, offset: -10, width: 1.6, length: 2.9, kind: 'van', crossing: 20 },
  { distance: 836, offset: -3, width: 1.6, length: 1.2, kind: 'barrels' },
  { distance: 866, offset: 4.5, width: 1.5, length: 2.6, kind: 'taxi' },
  { distance: 885, offset: 10, width: 0.34, length: 0.34, kind: 'pedestrian', crossing: -20 },
];

export interface Ramp {
  lip: number;
  offset: number;
  halfWidth: number;
  length: number;
  rise: number;
  kick: number;
  shortKick?: number;
  landing?: number;
  tossesPizza?: boolean;
  truckJump?: boolean;
}

export const ramps: readonly Ramp[] = [
  { lip: 54, offset: 0, halfWidth: 2.35, length: 9, rise: 1.5, kick: 11 },
  { lip: 158, offset: 3.5, halfWidth: 2.15, length: 11, rise: 2.4, kick: 14.5 },
  { lip: 262, offset: -3.8, halfWidth: 2.1, length: 10, rise: 1.65, kick: 12 },
  { lip: 383, offset: 10.1, halfWidth: 2.1, length: 12, rise: 2.8, kick: 16 },
  { lip: 505, offset: 3.35, halfWidth: 2.85, length: 14, rise: 1.75, kick: 12 },
  { lip: 608, offset: -3.7, halfWidth: 2.15, length: 11, rise: 2.1, kick: 14 },
  { lip: 721, offset: 0.7, halfWidth: 2.85, length: 15, rise: 3.2, kick: 15.45 },
];

const deliveryRamp: Ramp = {
  lip: 922, offset: 5.85, halfWidth: 1.05, length: 8, rise: 0.65, kick: 4.65, landing: DELIVERY_START + 4,
};
const rooftopRamp: Ramp = { lip: 831, offset: -5.2, halfWidth: 1.8, length: 12, rise: 2, kick: 15.3 };
const rooftop = {
  launch: ramps[6].lip,
  start: 756,
  descent: 850,
  end: 875,
  offset: rooftopRamp.offset,
  halfWidth: 2.05,
  height: 4.4,
  ramp: rooftopRamp,
};

const vanRamp = { ...ramps[5], shortKick: 7 };
const vans = [
  { distance: 623, offset: 7.5, width: 1.65, length: 2.9, kind: 'van', crossing: -14.5,
    crossingLead: 52, crossingDuration: 0.78, paint: '#f97756' },
  { distance: 647, offset: -8, width: 1.65, length: 2.9, kind: 'van', crossing: 15,
    crossingLead: 52, crossingDuration: 0.78, paint: '#4fe5cc' },
] satisfies readonly Hazard[];

function vanPair(lip: number, side: number) {
  return vans.map((van) => ({
    ...van, distance: van.distance + lip - vanRamp.lip, offset: van.offset * side, crossing: van.crossing * side,
  }));
}

export function rooftopHeight(distance: number, roof: typeof rooftop) {
  return roof.height * clamp((roof.end - distance) / (roof.end - roof.descent), 0, 1);
}

export function rampSurface(distance: number, offset: number, courseRamps = ramps) {
  const ramp = courseRamps.find(({ lip, halfWidth, length, offset: lane }) =>
    distance >= lip - length && distance < lip && Math.abs(offset - lane) <= halfWidth);
  return ramp ? ramp.rise * (distance - (ramp.lip - ramp.length)) / ramp.length : 0;
}

export const pads = [
  { distance: 289, offset: -4, width: 2.2 },
  { distance: 374, offset: 10.6, width: 1.8 },
  { distance: 495, offset: 10.6, width: 1.8 },
  { distance: 587, offset: 4, width: 2 },
  { distance: 700, offset: -4, width: 2 },
];

export function hazardOffset(hazard: Hazard, age: number) {
  return hazard.offset + (hazard.crossing ?? 0) * crossingProgress(hazard, age);
}

export function crossingProgress(hazard: Hazard, age: number) {
  if (hazard.crossingDuration !== undefined) return clamp(age / hazard.crossingDuration, 0, 1);
  return hazard.kind === 'pedestrian' ? clamp((age - 0.35) / 4.2, 0, 1) : clamp((age - 0.7) / 2.6, 0, 1);
}

function makeRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
}

export const TRUCK_LEAD = 75;
export const TRUCK_HALF_LENGTH = 6;
export const TRUCK_HEIGHT = 4;

function makeTruckEvent(section: number, seed: number) {
  const random = makeRandom(seed ^ Math.imul(section + 1, 0x9e3779b1));
  const ramp: Ramp = {
    lip: 119 + random() * 10, offset: (random() * 2 - 1) * 5.7,
    halfWidth: 1.3, length: 5.5, rise: 1, kick: 16.5, truckJump: true,
  };
  const cars: Hazard[] = ['#52d3b9', '#ef72a1', '#ffbc57'].map((paint, index) => ({
    kind: 'taxi', distance: ramp.lip + 31 + index * 8.5, offset: index % 2 === 0 ? -3.2 : 3.2,
    width: 1.5, length: 2.8, paint,
  }));
  return { ramp, cars };
}

export function truckDistance(ramp: Ramp, riderDistance: number) {
  return ramp.lip + 37 - (riderDistance - ramp.lip) * 0.7;
}

function truckHazards(hazards: Hazard[], event: ReturnType<typeof makeTruckEvent> | undefined) {
  if (!event) return hazards;
  const { ramp, cars } = event;
  return [...hazards.map((hazard) => {
    const gap = hazard.distance - ramp.lip;
    if (hazard.crossing || gap < -37 || gap > 15 || Math.abs(hazard.offset - ramp.offset) > 4) return hazard;
    return { ...hazard, offset: ramp.offset < 0 ? 5.6 : -5.6 };
  }), ...cars];
}

function rampFork(main: Ramp, otherSide: Ramp, pizzaSide: number): readonly [Ramp, Ramp] {
  const [left, right] = main.offset < 0 ? [main, otherSide] : [otherSide, main];
  return [{ ...left, tossesPizza: pizzaSide === -1 }, { ...right, tossesPizza: pizzaSide === 1 }];
}

function streetFork(ramp: Ramp, pizzaSide: number) {
  return rampFork(ramp, { ...ramp, offset: -ramp.offset, length: 9, rise: 1.25, kick: 9 }, pizzaSide);
}

type RoadFeature =
  | { kind: 'underpass'; start: number; end: number; ramp: Ramp; piers: readonly Hazard[] }
  | { kind: 'roadworks'; start: number; end: number; barricades: readonly Hazard[] }
  | { kind: 'drainage'; start: number; end: number; ramp: Ramp }
  | { kind: 'court'; start: number; end: number; island: Hazard };

const courseVariants = [
  { id: 'market-mile', layout: undefined },
  { id: 'street-1', layout: 0 },
  { id: 'street-2', layout: 1 },
  { id: 'street-3', layout: 2 },
  { id: 'underpass', layout: 0 },
  { id: 'roadworks', layout: 0 },
  { id: 'drainage', layout: 1 },
  { id: 'court', layout: 2 },
] as const;

function chooseCourseVariant(section: number, seed: number) {
  // Use three bits of the mixed shift seed and section to give all eight variants equal odds.
  let choice = seed ^ Math.imul(section, 0x9e3779b1);
  choice = Math.imul(choice ^ (choice >>> 16), 0x85ebca6b);
  choice = Math.imul(choice ^ (choice >>> 13), 0xc2b2ae35);
  return courseVariants[(choice ^ (choice >>> 16)) >>> 29];
}

function roadFeature(variant: (typeof courseVariants)[number]['id'], side: number): RoadFeature | undefined {
  switch (variant) {
    case 'underpass':
      return {
        kind: 'underpass', start: 224, end: 352,
        ramp: { lip: 316, offset: 8.65, halfWidth: 2.35, length: 60, rise: 3.8, kick: 2.2 },
        piers: [
          { kind: 'pier', distance: 280, offset: -0.8, width: 0.8, length: 1.4 },
          { kind: 'pier', distance: 304, offset: 1.2, width: 0.8, length: 1.4 },
        ],
      };
    case 'roadworks':
      return {
        kind: 'roadworks', start: 252, end: 346,
        barricades: [
          { kind: 'barricade', distance: 280, offset: 4, width: 4, length: 2 },
          { kind: 'barricade', distance: 326, offset: -4, width: 4, length: 2 },
        ],
      };
    case 'drainage':
      return {
        kind: 'drainage', start: 272, end: 344,
        ramp: { lip: 272, offset: 4.65 * side, halfWidth: 1.9, length: 10, rise: 1.6, kick: 12, landing: 333 },
      };
    case 'court':
      return {
        kind: 'court', start: 880, end: 980,
        island: { kind: 'island', distance: 895, offset: 2.8 * side, width: 1.8, length: 4.5 },
      };
  }
}

// Each road feature uses a route with room for its approaches and exits.
const layouts = [
  {
    turns: [[55, 180, -38], [220, 350, 69], [398, 586, -63], [658, 808, 54]],
    rollerStart: 350,
    streetFork: { lip: 212, offset: -3.1, halfWidth: 2.45, length: 12, rise: 2.7, kick: 15 },
    streetRamps: [
      { lip: 65, offset: 0, halfWidth: 2.55, length: 10, rise: 1.6, kick: 11 },
      { lip: 377, offset: 10.1, halfWidth: 2.1, length: 12, rise: 2.8, kick: 16 },
    ],
    marketFork: 503,
    vans: 612,
    roofLaunch: 718,
  },
  {
    turns: [[95, 235, 44], [258, 426, -62], [492, 626, -40], [679, 827, 65]],
    rollerStart: 405,
    streetFork: { lip: 181, offset: -3.6, halfWidth: 2.45, length: 12, rise: 2.7, kick: 14.5 },
    streetRamps: [
      { lip: 54, offset: 0, halfWidth: 2.35, length: 9, rise: 1.5, kick: 11 },
      { lip: 269, offset: 0, halfWidth: 2.6, length: 10, rise: 1.7, kick: 11.5 },
      { lip: 369, offset: 10.1, halfWidth: 2.1, length: 12, rise: 2.8, kick: 16 },
    ],
    marketFork: 497,
    vans: 603,
    roofLaunch: 722,
  },
  {
    turns: [[70, 190, 33], [215, 391, -76], [446, 618, 70], [656, 793, -58]],
    rollerStart: 375,
    streetFork: { lip: 260, offset: 4.1, halfWidth: 2.25, length: 13, rise: 2.55, kick: 14.5 },
    streetRamps: [
      { lip: 58, offset: 0, halfWidth: 2.5, length: 11, rise: 1.8, kick: 12 },
      { lip: 153, offset: 0, halfWidth: 2.8, length: 10, rise: 1.4, kick: 10 },
      { lip: 389, offset: 10.1, halfWidth: 2.1, length: 11, rise: 2.15, kick: 13.5 },
    ],
    marketFork: 515,
    vans: 616,
    roofLaunch: 725,
  },
];

export function makeCourse(section: number, seed = 0) {
  const deliveryOffset = section % 2 === 0 ? 4 : -4;
  const side = Math.sign(deliveryOffset);
  const { id: variant, layout: layoutIndex } = chooseCourseVariant(section, seed);
  const feature = roadFeature(variant, side);
  const extraWidth = feature?.kind === 'court' ? 5.5 : feature?.kind === 'underpass' ? 4.5 : 0;
  const widthAt = feature && extraWidth > 0 ? (distance: number) => roadWidth(distance)
    + extraWidth * (smooth(feature.start, feature.start + 17, distance) - smooth(feature.end - 18, feature.end, distance))
    : roadWidth;
  const truck = section % 2 === 0 ? makeTruckEvent(section, seed) : undefined;
  const layout = layoutIndex === undefined ? undefined : layouts[layoutIndex];
  const pizzaRandom = makeRandom(Math.imul(section + 1, 0x85ebca6b));
  const streetPizzaRoll = pizzaRandom();
  const streetPizzaSide = streetPizzaRoll < 0.25 ? -1 : streetPizzaRoll < 0.5 ? 1 : 0;
  const marketPizzaSide = pizzaRandom() < 0.5 ? -1 : 1;
  const marketRamp = { ...ramps[4], lip: layout?.marketFork ?? ramps[4].lip };
  const marketFork = rampFork(marketRamp, { ...marketRamp, offset: -marketRamp.offset }, marketPizzaSide);
  const delivery = { ...deliveryRamp, offset: deliveryRamp.offset * side };
  const roof = { ...rooftop, offset: rooftop.offset * side,
    ramp: { ...rooftop.ramp, offset: rooftop.ramp.offset * side } };
  if (!layout) {
    const earlyFork = streetFork(ramps[1], streetPizzaSide);
    const split = { ...vanRamp, offset: vanRamp.offset * side };
    return {
      section, seed, variant, truck, center, elevation, feature, roadWidth: widthAt,
      hazards: truckHazards(hazards.flatMap((hazard) => hazard.distance === 622 ? vanPair(split.lip, side) : [hazard]), truck),
      ramps: [ramps[0], ...(truck ? [truck.ramp] : []), ...earlyFork, ramps[2], ramps[3], ...marketFork, split, ramps[6], delivery],
      rampForks: [earlyFork, marketFork],
      pads: pads.map((pad) => pad.distance === 587 ? { ...pad, offset: Math.abs(pad.offset) * side } : pad),
      deliveryOffset, rooftop: roof, jumps: { vans: split.lip, delivery },
    };
  }

  const random = makeRandom(Math.imul(section, 0x9e3779b1));
  const bends = layout.turns.map(([start, end, turn]) => ({ start, end, turn: turn * (0.84 + random() * 0.32) }));
  const slope = 0.72 + random() * 0.34;
  const rollers = (random() - 0.5) * 13;
  const lane = (distance: number, offset: number) => {
    const side = offset > 8 ? 1 : random() < 0.5 ? -1 : 1;
    return clamp(offset * side + (random() - 0.5) * 2, -widthAt(distance) + 1.5, widthAt(distance) - 1.5);
  };
  const split = { ...vanRamp, lip: layout.vans, offset: vanRamp.offset * side };
  const roofLaunch = { ...ramps[6], lip: layout.roofLaunch };
  const streetRamps = layout.streetRamps.filter((ramp) => feature?.kind !== 'drainage' || ramp.lip !== 269)
    .map((ramp) => ramp.offset > 8 ? ramp : { ...ramp, offset: ramp.offset * side });
  if (feature?.kind === 'drainage' || feature?.kind === 'underpass') streetRamps.push(feature.ramp);
  const earlyFork = streetFork({ ...layout.streetFork, offset: layout.streetFork.offset * side }, streetPizzaSide);
  const courseRamps: Ramp[] = [...streetRamps, ...earlyFork, ...marketFork, split, roofLaunch, delivery]
    .sort((a, b) => a.lip - b.lip);
  const courseHazards = hazards.flatMap((hazard) => {
    if (hazard.distance === 622) return vanPair(split.lip, side);
    const jitter = random() - 0.5;
    // Keep the taxi under the pizza jump instead of in its landing zone.
    const distance = hazard.distance === 514 ? marketRamp.lip + 22 + jitter * 6 : hazard.distance + jitter * 16;
    const approach = courseRamps.filter((ramp) => distance >= ramp.lip - ramp.length - 10 && distance <= ramp.lip + 3);
    if (hazard.crossing) {
      if (approach.length) return [];
      const direction = random() < 0.5 ? -1 : 1;
      return [{ ...hazard, distance, offset: direction * hazard.offset, crossing: direction * hazard.crossing }];
    }
    const offset = hazard.offset > 8 ? hazard.offset : lane(distance, hazard.offset);
    if (approach.some((ramp) => Math.abs(ramp.offset - offset) < ramp.halfWidth + hazard.width + 0.6)) return [];
    return [{ ...hazard, distance, offset }];
  });
  const hazardsOutsideFeature = courseHazards.filter(({ distance }) => {
    if (!feature) return true;
    const approach = feature.kind === 'drainage' ? feature.ramp.length + 5 : 9;
    const exit = feature.kind === 'drainage' ? 20 : 6;
    return distance < feature.start - approach || distance > feature.end + exit;
  });
  if (feature?.kind === 'roadworks') hazardsOutsideFeature.push(...feature.barricades);
  if (feature?.kind === 'court') hazardsOutsideFeature.push(feature.island);
  if (feature?.kind === 'underpass') hazardsOutsideFeature.push(...feature.piers);
  const coursePads = pads.map((pad) => {
    const offset = lane(pad.distance, pad.offset);
    // Keep the approach to the split ramp clear of an automatic speed boost.
    return { ...pad, offset: pad.distance === 587 ? Math.abs(pad.offset) * side : offset };
  }).filter((pad) => !feature || pad.distance < feature.start || pad.distance > feature.end);
  return {
    section,
    seed,
    variant,
    truck,
    deliveryOffset,
    feature,
    roadWidth: widthAt,
    center: (distance: number) => bends.reduce((offset, { start, end, turn }) =>
      offset + turn * smooth(start, end, distance), 30 * smooth(859, 950, distance)),
    elevation: (distance: number) => slope * elevation(distance)
      + rollers * (smooth(layout.rollerStart, layout.rollerStart + 63, distance) - smooth(531, 584, distance))
      - rollers * (smooth(688, 745, distance) - smooth(841, 902, distance))
      - (feature?.kind === 'drainage'
        ? 5.5 * (smooth(feature.start, feature.start + 23, distance) - smooth(feature.end - 30, feature.end, distance)) : 0),
    hazards: truckHazards(hazardsOutsideFeature, truck),
    ramps: truck ? [...courseRamps, truck.ramp].sort((a, b) => a.lip - b.lip) : courseRamps,
    rampForks: [earlyFork, marketFork],
    pads: coursePads,
    rooftop: { ...roof, launch: roofLaunch.lip },
    jumps: { vans: split.lip, delivery },
  };
}

export type Course = ReturnType<typeof makeCourse>;

export function underpassDeck(course: Course, distance: number, offset: number) {
  const feature = course.feature;
  return feature?.kind === 'underpass' ? rampSurface(distance, offset, [feature.ramp]) : 0;
}
