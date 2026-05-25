import { describe, expect, it } from 'vitest';
import { bsrColor, getThresholdsForBookType } from '@/lib/threshold-colors';
import {
  getDefaultExtensionState,
  getDefaultUserSettings,
  getThresholdSet,
} from '@/lib/modes';
import { resolveMarketplacePreference } from '@/lib/marketplaces';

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

  it('merges partial threshold overrides with mode defaults', () => {
    const settings = getDefaultUserSettings();
    settings.thresholds.fiction = {
      targetBsr: 12_000,
    } as typeof settings.thresholds.fiction;

    const thresholds = getThresholdSet('fiction', settings);

    expect(thresholds.targetBsr).toBe(12_000);
    expect(thresholds.reviewCountMax).toBe(2_000);
  });

  it('derives first-run extension state from saved default settings', () => {
    const settings = getDefaultUserSettings();
    settings.defaultMode = 'low-content';
    settings.focusModeByDefault = true;

    const state = getDefaultExtensionState(settings);

    expect(state.bookType).toBe('low-content');
    expect(state.uiMode).toBe('focus');
  });

  it('resolves extension-initiated searches to the preferred marketplace', () => {
    expect(resolveMarketplacePreference('uk', 'auto')).toBe('uk');
    expect(resolveMarketplacePreference('uk', 'us')).toBe('us');
  });
});
