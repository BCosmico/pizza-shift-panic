import test from 'node:test';
import { cleanSweep } from './support/clouds-clean.ts';

test('a clean Cloud Hop reaches a left-hand bay on the 29 s clock, latest start included', () => cleanSweep(3, -1));
