import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startOfDay, startOfDateString, endOfDay } from '@/lib/tz';
import { validateLeadUpdate } from '@/lib/validation';
import { allow } from '@/lib/rate-limit';

test('startOfDay uses the business timezone (IST by default), not UTC', () => {
  // 20:00 UTC on 23 Dec is already 01:30 on 24 Dec in IST, so "today" started at 18:30 UTC on 23 Dec
  assert.equal(startOfDay(new Date('2026-12-23T20:00:00Z')).toISOString(), '2026-12-23T18:30:00.000Z');
  // 10:00 UTC on 23 Dec is 15:30 IST on 23 Dec
  assert.equal(startOfDay(new Date('2026-12-23T10:00:00Z')).toISOString(), '2026-12-22T18:30:00.000Z');
});

test('endOfDay is the last millisecond of the business day', () => {
  const s = startOfDay(new Date('2026-12-23T10:00:00Z'));
  assert.equal(endOfDay(s).getTime() - s.getTime(), 24 * 60 * 60 * 1000 - 1);
});

test('startOfDateString parses YYYY-MM-DD and rejects junk', () => {
  assert.equal(startOfDateString('2026-12-24')?.toISOString(), '2026-12-23T18:30:00.000Z');
  assert.equal(startOfDateString('24/12/2026'), null);
  assert.equal(startOfDateString('nope'), null);
});

test('validateLeadUpdate keeps only whitelisted fields', () => {
  const r: any = validateLeadUpdate({ remark: 'hi', id: 'x', createdAt: 'x', assignedTo: 'someone', role: 'admin' } as any);
  const data = r.value;
  assert.equal(data.remark, 'hi');
  for (const k of ['id', 'createdAt', 'assignedTo', 'role']) assert.equal(k in data, false, `${k} must be dropped`);
});

test('validateLeadUpdate rejects an unknown status', () => {
  const r: any = validateLeadUpdate({ leadStatus: 'Hacked' } as any);
  assert.match(r.error, /Invalid leadStatus/);
});

test('rate limiter blocks after the limit and is per key', () => {
  const key = 'test-' + Math.random();
  for (let i = 0; i < 3; i++) assert.equal(allow(key, 3, 60_000), true);
  assert.equal(allow(key, 3, 60_000), false);
  assert.equal(allow(key + '-other', 3, 60_000), true);
});
