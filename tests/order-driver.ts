import { deliverySecondsLeft, step, type Run } from '../src/game.ts';
import { ALLEY_END, ALLEY_START, clamp, collapseTarget } from '../src/stage.ts';

export function drive(run: Run, takeAlley: boolean, inputs?: number[], smash = false) {
  const { course } = run;
  let ticks = 0;
  for (let frame = 0; frame < 60 * 32 + 2 && run.phase === 'run'; frame++) {
    const d = run.distance;
    const { approach, flood, helicopter, truck } = course;
    const swing = helicopter?.swings.find(s => s.distance + 3 > d);
    let target = collapseTarget(course, d)?.offset ?? 0;
    if (flood && d < flood.scaffold.end) target = flood.scaffold.offset;
    if (swing) target = -3 * swing.side;
    if (truck && d > truck.ramp.lip - 50 && d < truck.ramp.lip) target = truck.ramp.offset;
    if (approach?.kind === 'roadworks' && d > approach.start && d < approach.barricades[1].distance + 4)
      target = d < approach.barricades[0].distance + 4 ? -3.2 : 3.2;
    if (approach?.kind === 'underpass' && d > approach.start && d < approach.ramp.lip)
      target = approach.ramp.offset;
    if (takeAlley && course.alley && d > ALLEY_START - 39 && d < ALLEY_END - 4) target = 10.65;
    if (d > 900) target = course.deliveryOffset;
    const crate = smash && course.hazards.find(h => h.kind === 'crates' && h.distance > d - 2 && h.distance < d + 38);
    if (crate) target = crate.offset + (crate.distance - d < run.speed * .135 ? 1.5 : -.75);
    const steer = clamp((target - run.offset) * 1.4, -1, 1);
    inputs?.push(steer);
    step(run, { steer }, () => {});
    if (run.airHeight > 0 && run.peakHeight > 0 && !run.onRooftop) ticks++;
  }
  return { run, ticks, left: deliverySecondsLeft(run) };
}
