'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  dhwBelow, dhwTargetFromData, dhwTargetValue, dhwTemperatureFromData,
} = require('../lib/dhw');

const item = (id, fields) => ({ id, zone: 0, error: false, invalid: false, ...fields });
const data = (...items) => ({ items });

// Uitgelezen op 13-12-2026 bij een ATAG lucht/water-warmtepomp met een voorraadvat.
const HEAT_PUMP = data(
  item('DhwStorageTemperature', { value: 50, min: -3277, max: 3276, step: 1, readOnly: true }),
  item('DhwTemp', { value: 50, min: 35, max: 65, step: 1, readOnly: false }),
);

test('de temperatuur van het warme water komt uit DhwStorageTemperature', () => {
  assert.equal(dhwTemperatureFromData(HEAT_PUMP), 50);
});

test('zonder voeler, bij een fout of zonder data is er geen temperatuur', () => {
  // Een toestel zonder voeler geeft zijn eigen maximum terug.
  assert.equal(dhwTemperatureFromData(data(item('DhwStorageTemperature', { value: 3276, max: 3276 }))), null);
  assert.equal(dhwTemperatureFromData(data(item('DhwStorageTemperature', { value: 48, max: 3276, error: true }))), null);
  assert.equal(dhwTemperatureFromData(data(item('DhwStorageTemperature', { value: 48, max: 3276, invalid: true }))), null);
  assert.equal(dhwTemperatureFromData(data(item('DhwStorageTemperature', { value: null, max: 3276 }))), null);
  assert.equal(dhwTemperatureFromData(data()), null);
  assert.equal(dhwTemperatureFromData(null), null);
});

test('nul graden is een echte meting', () => {
  assert.equal(dhwTemperatureFromData(data(item('DhwStorageTemperature', { value: 0, max: 3276 }))), 0);
});

test('de gewenste temperatuur neemt de grenzen van het toestel over', () => {
  assert.deepEqual(dhwTargetFromData(HEAT_PUMP), {
    value: 50, min: 35, max: 65, step: 1, writable: true,
  });
});

test('zonder grenzen of bij alleen-lezen is de gewenste temperatuur niet te zetten', () => {
  const readOnly = data(item('DhwTemp', { value: 55, min: 35, max: 65, step: 1, readOnly: true }));
  assert.equal(dhwTargetFromData(readOnly).writable, false);
  const noRange = data(item('DhwTemp', { value: 55, min: 0, max: 0, step: 0, readOnly: false }));
  assert.deepEqual(dhwTargetFromData(noRange), {
    value: 55, min: null, max: null, step: 1, writable: false,
  });
  assert.equal(dhwTargetFromData(data()), null);
});

test('schrijven geeft de gevraagde temperatuur op de stap van het toestel', () => {
  assert.equal(dhwTargetValue(HEAT_PUMP, 55), 55);
  assert.equal(dhwTargetValue(HEAT_PUMP, '60'), 60);
  assert.equal(dhwTargetValue(HEAT_PUMP, 54.6), 55);
  const half = data(item('DhwTemp', { value: 50, min: 35, max: 65, step: 0.5, readOnly: false }));
  assert.equal(dhwTargetValue(half, 54.6), 54.5);
});

test('een temperatuur buiten de grenzen van het toestel wordt geweigerd', () => {
  assert.throws(() => dhwTargetValue(HEAT_PUMP, 34), /tussen 35 en 65/);
  assert.throws(() => dhwTargetValue(HEAT_PUMP, 66), /tussen 35 en 65/);
  assert.throws(() => dhwTargetValue(HEAT_PUMP, 'warm'), /Ongeldige warmwatertemperatuur/);
});

test('zonder data of bij alleen-lezen wordt schrijven geweigerd', () => {
  assert.throws(() => dhwTargetValue(null, 50), /nog niet bekend/);
  const readOnly = data(item('DhwTemp', { value: 55, min: 35, max: 65, step: 1, readOnly: true }));
  assert.throws(() => dhwTargetValue(readOnly, 50), /laat de warmwatertemperatuur niet instellen/);
});

test('de conditie "lager dan" is onwaar zolang er geen meting is', () => {
  assert.equal(dhwBelow(44, 45), true);
  assert.equal(dhwBelow(45, 45), false);
  assert.equal(dhwBelow(null, 45), false);
  assert.equal(dhwBelow(undefined, 45), false);
});
