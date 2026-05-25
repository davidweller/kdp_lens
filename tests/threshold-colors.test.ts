import { describe, expect, it } from 'vitest';
import { bsrColor, getThresholdsForBookType } from '@/lib/threshold-colors';
import { getDefaultUserSettings } from '@/lib/modes';

describe('threshold-colors', () => {
  it('uses settings overrides for listing overlay thresholds', () => {
    const settings = getDefaultUserSettings();
    settings.thresholds.fiction = {
      ...settings.thresholds.fiction,
      targetBsr: 10_000,
    };

    const thresholds = getThresholdsForBookType('fiction', settings);

    expect(thresholds.targetBsr).toBe(10_000);
    expect(bsrColor(50_000, thresholds)).toBe('red');
  });
});
