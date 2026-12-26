import assert from 'node:assert/strict';
import test from 'node:test';
import { fromScaledInteger, toScaledInteger } from './orders.calculations.js';

test('converts negative decimal amounts without losing the sign', () => {
    assert.equal(toScaledInteger('-12.34', 2), -1234n);
    assert.equal(fromScaledInteger(-1234n, 2), '-12.34');
});

test('converts decimal amounts to exact scaled integers', () => {
    assert.equal(toScaledInteger('999.05', 2), 99905n);
    assert.equal(fromScaledInteger(99905n, 2), '999.05');
});
