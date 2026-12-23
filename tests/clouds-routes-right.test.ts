import test from 'node:test';
import { cleanSweep } from './support/clouds-clean.ts';

test('a clean Cloud Hop reaches a right-hand bay on the 29 s clock, latest start included', () => cleanSweep(4, 1));
