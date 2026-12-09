// Lifecycle Gantt rules that used to live inside GanttChart.svelte: what gets inspected on hover, tap,
// click and dismiss, and where ticks, bars and date labels go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadModule } from './helpers/load-module.mjs';

const load = (file) => loadModule(new URL(file, import.meta.url));
const { inspectionReducer: step, initialInspection, inspectedBar } = await import(load('../src/lib/data/gantt-inspection.ts'));
const { axisTicks, barBox, labelNudge, createChartDrag } = await import(load('../src/lib/data/gantt.ts'));

const a = { trainId: 'ts1', segmentId: 'testing-window' };
const b = { trainId: 'ts2', segmentId: 'service-window' };
const run = (...events) => events.reduce(step, initialInspection());

test('mouse and keyboard preview a bar; touch and pen never do', () => {
  assert.equal(inspectedBar(run({ type: 'enter', bar: a, via: 'mouse' })), a);
  assert.equal(inspectedBar(run({ type: 'enter', bar: a, via: 'focus' })), a);
  assert.equal(inspectedBar(run({ type: 'enter', bar: a, via: 'touch' })), null);
  assert.equal(inspectedBar(run({ type: 'enter', bar: a, via: 'pen' })), null);
  assert.equal(inspectedBar(run({ type: 'enter', bar: a, via: 'mouse' }, { type: 'leave' })), null);
});

test('a click pins, a second click on the same bar unpins, and a pin blocks previews of other bars', () => {
  const pinned = run({ type: 'click', bar: a });
  assert.equal(pinned.pinned, a);
  assert.equal(inspectedBar(step(pinned, { type: 'enter', bar: b, via: 'mouse' })), a);
  assert.equal(step(pinned, { type: 'click', bar: { ...a } }).pinned, null);
  assert.equal(step(pinned, { type: 'click', bar: b }).pinned, b);
  assert.equal(inspectedBar(step(pinned, { type: 'leave' })), a, 'leaving never drops a pin');
});

test('after a dismiss, the focus returned to the bar does not reopen it, but the next one does', () => {
  const dismissed = run({ type: 'click', bar: a }, { type: 'dismiss', refocus: true });
  assert.equal(inspectedBar(dismissed), null);
  const refocused = step(dismissed, { type: 'enter', bar: a, via: 'focus' });
  assert.equal(inspectedBar(refocused), null);
  assert.equal(inspectedBar(step(refocused, { type: 'enter', bar: a, via: 'focus' })), a);
  assert.equal(run({ type: 'dismiss', refocus: false }).suppressFocus, false);
});

test('pruning drops a pin whose bar is gone and a preview whose train is gone', () => {
  const pinned = run({ type: 'click', bar: a });
  assert.equal(step(pinned, { type: 'prune', bars: [a, b] }), pinned, 'unchanged state is returned as is');
  assert.equal(step(pinned, { type: 'prune', bars: [{ trainId: 'ts1', segmentId: 'service-window' }] }).pinned, null);
  const preview = run({ type: 'enter', bar: a, via: 'mouse' });
  assert.equal(step(preview, { type: 'prune', bars: [{ trainId: 'ts1', segmentId: 'other' }] }).preview, a);
  assert.equal(step(preview, { type: 'prune', bars: [b] }).preview, null);
  assert.equal(inspectedBar(run({ type: 'click', bar: a }, { type: 'open' })), null);
});

const bounds = { start: '2024-01-01', end: '2026-12-31' };

test('axis ticks always keep both ends and thin out to fit the width', () => {
  const wide = axisTicks(bounds, 2400);
  const narrow = axisTicks(bounds, 400);
  assert.ok(narrow.length < wide.length);
  assert.ok(narrow.length * 64 <= 400 + 128, 'roughly one label per 64px');
  for (const ticks of [wide, narrow]) {
    assert.equal(ticks[0].date, '2024-02-01');
    assert.equal(ticks.at(-1).date, '2026-12-01');
    assert.ok(ticks.every((t, i) => i === 0 || t.left > ticks[i - 1].left));
  }
  assert.equal(wide[0].label, 'Feb 24');
});

test('bars are anchored on their end and never thinner than the minimum', () => {
  const box = barBox({ start: '2025-06-01', end: '2025-06-01' }, bounds);
  assert.ok(box.width > 0);
  const full = barBox({ start: bounds.start, end: bounds.end }, bounds);
  assert.deepEqual(full, { right: 0, width: 100 });
});

test('date labels are nudged inside the canvas at both edges and left alone in the middle', () => {
  const layout = { width: 1000, labelColumn: 210, inset: 20 };
  assert.ok(labelNudge(0, 120, layout) >= 0);
  assert.ok(labelNudge(100, 120, layout) < 0);
  assert.equal(labelNudge(50, 120, layout), 0);
});

test('dragging maps the pointer to a whole day and stops at the last allowed date', () => {
  const drag = createChartDrag(bounds, '2026-06-30');
  assert.equal(drag.dateAtRatio(0), bounds.start);
  assert.equal(drag.dateAtRatio(1), '2026-06-30');
  assert.equal(drag.dateAtRatio(-3), bounds.start);
});
