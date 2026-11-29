import test from 'node:test';
import assert from 'node:assert/strict';
import * as atmo from '../src/atmo.js';

test('zero atmosphere scale really disables light shafts', () => {
  assert.equal(atmo.shaftOpacity?.(0.14, 0.1, 0), 0);
});

test('shaft opacity scales both base and breathing without a fixed floor', () => {
  assert.ok(Math.abs(atmo.shaftOpacity?.(0.14, 0.1, 0.045) - 0.0108) < 1e-12);
  assert.ok(Math.abs(atmo.shaftOpacity?.(0.14, 0.1, 0.25) - 0.06) < 1e-12);
});
