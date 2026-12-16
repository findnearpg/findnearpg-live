import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { aggregate } from './metrics.mjs';

const event = patch => ({ eventId: randomUUID(), consent: true, device: 'mobile', ...patch });

test('distinguishes failed and empty searches and counts each approved action once', () => {
  const rows = ['search', 'listing_open', 'save', 'visit_request', 'owner_reply']
    .map(name => event({ event: name, outcome: 'success' }));
  rows.push(event({ event: 'search', outcome: 'empty' }), event({ event: 'search', outcome: 'failure' }));
  const result = aggregate([...rows, ...rows]);
  assert.equal(result.duplicates, 7);
  assert.deepEqual(result.devices.mobile.actions.search, { success: 1, failure: 1, empty: 1 });
  for (const item of Object.values(result.devices.mobile.actions)) assert.equal(item.success, 1);
  assert.ok(!JSON.stringify(result).includes(rows[0].eventId));
});

test('calculates nearest-rank device p75 without inventing missing interactions', () => {
  const rows = [400, 200, 100, 300].map(inpMs => event({ event: 'vitals', inpMs }));
  rows.push(event({ event: 'vitals', device: 'desktop', lcpMs: 1800, cls: 0 }));
  const { devices } = aggregate(rows);
  assert.deepEqual(devices.mobile.vitals.inpMs, { count: 4, p75: 300 });
  assert.deepEqual(devices.desktop.vitals.inpMs, { count: 0, p75: null });
  assert.equal(devices.desktop.vitals.cls.p75, 0);
});

test('rejects personal fields, conflicting IDs, malformed samples and records without consent', () => {
  const row = event({ event: 'save', outcome: 'success' });
  for (const patch of [{ url: '/' }, { consent: false }, { device: 'unknown' }, { outcome: 'empty' },
    { outcome: 'failure' }, { eventId: 'account' }]) {
    assert.throws(() => aggregate([row, { ...row, ...patch }]));
  }
  assert.throws(() => aggregate([event({ event: 'vitals', inpMs: -1 })]));
});
