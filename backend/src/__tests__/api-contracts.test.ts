import { describe, expect, it } from 'vitest';
import { sanitizeTrackGeometry, simplifyLine } from '@/helpers/geometry';
import { paginateArray } from '@/helpers/pagination';
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  MAX_IP_ATTEMPTS,
  recordFailedLogin,
} from '@/helpers/rateLimit';
import {
  createEventSchema,
  createTargetSchema,
  createTrackSchema,
  loginSchema,
} from '@/validators/schemas';

describe('backend helpers and validators', () => {
  it('enforces sliding-window login rate limiting', () => {
    const key = 'test-ip::user';
    clearLoginRateLimit(key);
    for (let i = 0; i < 5; i++) {
      expect(checkLoginRateLimit(key).allowed).toBe(true);
      recordFailedLogin(key);
    }
    const blocked = checkLoginRateLimit(key);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    clearLoginRateLimit(key);
    expect(checkLoginRateLimit(key).allowed).toBe(true);
  });
  it('paginates arrays safely', () => {
    const data = Array.from({ length: 53 }, (_, i) => i + 1);
    const page2 = paginateArray(data, 2, 20);
    expect(page2.items.length).toBe(20);
    expect(page2.items[0]).toBe(21);
    expect(page2.pagination.total).toBe(53);
    expect(page2.pagination.totalPages).toBe(3);
  });

  it('simplifies collinear line points via Douglas-Peucker', () => {
    const line = [
      [36.5, 36.0],
      [36.51, 36.0001],
      [36.52, 36.0002],
      [36.53, 36.0],
    ];
    const simplified = simplifyLine(line, 0.002);
    expect(simplified.length).toBe(2);
    expect(simplified[0]).toEqual([36.5, 36.0]);
    expect(simplified[1]).toEqual([36.53, 36.0]);
  });

  it('validates login, target, and event schemas with Zod', () => {
    expect(loginSchema.safeParse({ username: 'ab', password: '123' }).success).toBe(false);
    expect(loginSchema.safeParse({ username: 'khaled2004#', password: 'validPassword1' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'bad', password: '123' }).success).toBe(false);
    expect(
      createTargetSchema.safeParse({
        person_id: 999,
        code: 'اختبار',
        longitude: 36.6,
        latitude: 36.2,
      }).success,
    ).toBe(true);
    expect(
      createEventSchema.safeParse({
        event_id: 500,
        event_type: 'لقاء',
        event_title: 'لقاء تجريبي',
        event_date: '2026-12-30',
        geom_lng: 36.6,
        geom_lat: 36.2,
      }).success,
    ).toBe(true);
    expect(
      createTrackSchema.safeParse({
        track_id: 999,
        track_name: 'مسار تجريبي',
        track_date: '2026-12-30',
        geometry: { type: 'LineString', coordinates: ['bad'] },
      }).success,
    ).toBe(false);
    expect(
      createTrackSchema.safeParse({
        track_id: 999,
        track_name: 'مسار تجريبي',
        track_date: '2026-12-30',
        geometry: { type: 'MultiLineString', coordinates: [[[36.68728, 36.31534]]] },
      }).success,
    ).toBe(true);
  });

  it('sanitizes degenerate single-vertex tracks for MongoDB 2dsphere', () => {
    const fixed = sanitizeTrackGeometry({
      type: 'MultiLineString',
      coordinates: [[[36.68728, 36.31534]]],
    });
    expect(fixed.type).toBe('MultiLineString');
    const line = (fixed.coordinates as number[][][])[0];
    expect(line.length).toBe(2);
    expect(line[0][0]).not.toBe(line[1][0]);

    // Also verifies custom per-IP rate limit threshold
    const ipKey = 'ip::test-spray';
    clearLoginRateLimit(ipKey);
    for (let i = 0; i < MAX_IP_ATTEMPTS; i++) recordFailedLogin(ipKey);
    expect(checkLoginRateLimit(ipKey, MAX_IP_ATTEMPTS).allowed).toBe(false);
    clearLoginRateLimit(ipKey);
  });
});
