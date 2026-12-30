import { describe, expect, it } from 'vitest';
import {
  buildEventMapLabel,
  buildTargetMapLabel,
  buildTrackMapLabel,
  formatNumber,
} from '@/lib/utils';

describe('frontend GIS label & formatting utils', () => {
  it('builds prefixed map labels with dates', () => {
    expect(buildTargetMapLabel('أبو عائشة العراقي', '2026-12-20')).toBe(
      'موقع: أبو عائشة العراقي · 2026-12-20',
    );
    expect(buildEventMapLabel('لقاء صبحي بـ عناد', '2026-12-10')).toBe(
      'حدث: لقاء صبحي بـ عناد · 2026-12-10',
    );
    expect(buildTrackMapLabel(134, 'جبيلان', 1204.5, '2026-12-13')).toBe(
      'مسار #134: جبيلان (1205 كم) · 2026-12-13',
    );
  });

  it('formats numbers cleanly', () => {
    expect(formatNumber(13138.56, 0)).toBe('13,139');
    expect(formatNumber(null)).toBe('0');
  });
});
