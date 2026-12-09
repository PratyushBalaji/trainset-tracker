// The home panel, /api/fleet.json and the Fleet header all read the fleet snapshot, so its totals
// have to add up the same way everywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './helpers/load-module.mjs';

const load = (file) => loadModule(new URL(file, import.meta.url));
const { fleetSnapshot, untrackedFleet } = await import(load('../src/lib/data/fleet-snapshot.ts'));
const { pendingOn } = await import(load('../src/lib/data/contract-progress.ts'));
const { resolvedTrainsets } = await import(load('../src/lib/data/resolve.ts'));
const { lineOrder } = await import(load('../src/lib/data/presentation.ts'));

const date = '2026-11-22';
const fleet = fleetSnapshot(date);

test('in service adds the older fleet to the tracked trains, and nothing else does', () => {
  assert.equal(fleet.inService, fleet.tracked.inService + untrackedFleet.trainsets);
  assert.equal(fleet.testing, fleet.tracked.testing);
  assert.equal(fleet.inTransit, fleet.tracked.inTransit);
  assert.equal(fleet.pending, pendingOn(date));
});

test('per-line groups cover every tracked train once, in opening order', () => {
  const ids = fleet.lines.flatMap((l) => l.trains.map((t) => t.id));
  assert.equal(ids.length, resolvedTrainsets.length);
  assert.equal(new Set(ids).size, ids.length);
  for (const key of ['inService', 'testing', 'inTransit']) assert.equal(fleet.lines.reduce((n, l) => n + l[key], 0), fleet.tracked[key], key);
  const order = fleet.lines.map((l) => l.line).filter((l) => lineOrder.includes(l));
  assert.deepEqual(order, lineOrder.filter((l) => order.includes(l)));
});

test('a filtered snapshot counts only the trains passed in', () => {
  const yellow = resolvedTrainsets.filter((t) => t.displayLine === 'yellow');
  const only = fleetSnapshot(date, yellow);
  assert.deepEqual(only.lines.map((l) => l.line), ['yellow']);
  assert.equal(only.tracked.inService + only.tracked.testing + only.tracked.inTransit <= yellow.length, true);
  assert.equal(only.pending, fleet.pending, 'pending always describes the whole order book');
});
