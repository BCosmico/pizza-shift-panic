import test from 'node:test';
import { missSweep } from './support/clouds-miss.ts';

test('a miss at any cloud from an early start lands on clear road, costs one wipeout and the ride goes on', () => missSweep('early'));
