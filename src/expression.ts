/**
 * The courier's face. heads.glb holds three heads per rider that differ only in their picture: `head.ID` is the everyday
 * smirk, `head.ID.grin` the delivery and `head.ID.shock` a crash or a fall. Pure functions: no Babylon or DOM imports.
 */
import { BEAT_CATCH } from './game.ts';

export type Expression = 'smirk' | 'grin' | 'shock';

/** Seconds of shock after a crash. The rider is back on the scooter from about 0.5 s. */
export const SHOCK_TIME = 1.2;

export interface Mood {
  /** The road ended under the scooter: a gap, open water or a hole. */
  falling: boolean;
  /** Seconds since the last crash, Infinity without one. */
  crashAge: number;
  /** Seconds into the stop of a successful delivery, unset otherwise. */
  delivered?: number;
  /** Reduced motion shows the win pose without a build-up, and the grin with it. */
  reduced: boolean;
}

/** The smirk breaks into a grin when the customer catches the box. */
export function expression({ falling, crashAge, delivered, reduced }: Mood): Expression {
  if (falling || crashAge < SHOCK_TIME) return 'shock';
  return delivered !== undefined && (reduced || delivered >= BEAT_CATCH) ? 'grin' : 'smirk';
}

/** The heads.glb node of a head with this expression. */
export const headNode = (head: string, face: Expression) => face === 'smirk' ? head : `${head}.${face}`;
