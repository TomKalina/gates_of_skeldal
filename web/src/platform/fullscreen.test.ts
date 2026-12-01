import { describe, expect, it } from 'vitest';
import { isFullscreenToggle } from './fullscreen';

describe('isFullscreenToggle', () => {
  it('matches Alt+Return like the SDL context', () => {
    expect(isFullscreenToggle({ code: 'Enter', altKey: true })).toBe(true);
    expect(isFullscreenToggle({ code: 'Enter', altKey: false })).toBe(false);
    expect(isFullscreenToggle({ code: 'NumpadEnter', altKey: true })).toBe(false);
  });
});
