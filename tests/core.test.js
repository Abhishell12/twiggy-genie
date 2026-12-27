import test from 'node:test';
import assert from 'node:assert';
import { violation, place } from '../src/core.js';
const u = { id: 'x', diet: 'veg', allergens: ['peanut'] };
test('allergen and diet traps are blocked', () => {
  assert.match(violation(u, { veg: true, allergens: ['peanut'] }), /allergen/);
  assert.match(violation(u, { veg: false, allergens: [] }), /vegetarian/);
  assert.ok(violation(u, { veg: true, allergens: null }));
});
test('ordering needs a confirmation id', () => assert.throws(() => place(u, 'fake'), /confirmation/));
