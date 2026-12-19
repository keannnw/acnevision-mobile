import { describe, expect, it, vi } from 'vitest';
import { enableMaxScreenBrightness, restoreScreenBrightness } from './screenBrightness';

describe('screenBrightness bridge', () => {
  it('invokes native plugin methods and returns true on success', async () => {
    const plugin = {
      setMaxBrightness: vi.fn().mockResolvedValue(undefined),
      restoreBrightness: vi.fn().mockResolvedValue(undefined),
    };

    expect(await enableMaxScreenBrightness(plugin)).toBe(true);
    expect(await restoreScreenBrightness(plugin)).toBe(true);
    expect(plugin.setMaxBrightness).toHaveBeenCalledTimes(1);
    expect(plugin.restoreBrightness).toHaveBeenCalledTimes(1);
  });

  it('returns false safely on web browsers where native plugin is unimplemented', async () => {
    const plugin = {
      setMaxBrightness: vi.fn().mockRejectedValue(new Error('not implemented')),
      restoreBrightness: vi.fn().mockRejectedValue(new Error('not implemented')),
    };

    expect(await enableMaxScreenBrightness(plugin)).toBe(false);
    expect(await restoreScreenBrightness(plugin)).toBe(false);
  });
});
