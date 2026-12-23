// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

async function fresh() {
  vi.resetModules();
  return import('./display');
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-size');
  document.documentElement.removeAttribute('data-contrast');
  document.documentElement.removeAttribute('data-density');
  document.documentElement.removeAttribute('data-theme');
});

describe('reading options', () => {
  it('starts at the current look and marks <html> with it', async () => {
    await fresh();
    const { dataset } = document.documentElement;
    expect([dataset.size, dataset.contrast, dataset.density]).toEqual(['normal', 'normal', 'detail']);
  });

  it('applies a saved choice before anything is drawn', async () => {
    localStorage.setItem('display', JSON.stringify({ size: 'xlarge', contrast: 'max', density: 'simple' }));
    await fresh();
    const { dataset } = document.documentElement;
    expect([dataset.size, dataset.contrast, dataset.density]).toEqual(['xlarge', 'max', 'simple']);
  });

  it('ignores a saved choice it cannot read', async () => {
    localStorage.setItem('display', '{"size":"huge","contrast":7}');
    const { readDisplay } = await fresh();
    expect(readDisplay()).toEqual({ size: 'normal', contrast: 'normal', density: 'detail' });
    localStorage.setItem('display', 'not json');
    expect(readDisplay()).toEqual({ size: 'normal', contrast: 'normal', density: 'detail' });
  });

  it('remembers a change, and forgets it when it goes back to the defaults', async () => {
    const { setDisplay, readDisplay } = await fresh();
    setDisplay({ size: 'large' });
    expect(readDisplay().size).toBe('large');
    expect(document.documentElement.dataset.size).toBe('large');
    setDisplay({ size: 'normal' });
    expect(localStorage.getItem('display')).toBeNull();
  });

  it('a preset sets the options and, when it names a theme, the theme too', async () => {
    const { PRESETS, applyPreset, readDisplay } = await fresh();
    const night = PRESETS.find((preset) => preset.id === 'night');
    applyPreset(night);
    expect(readDisplay()).toEqual(night.display);
    expect(localStorage.getItem('theme')).toBe('dark');

    applyPreset(PRESETS.find((preset) => preset.id === 'bigger'));
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('presets are distinct looks and the first is the current look', async () => {
    const { PRESETS, DEFAULT_DISPLAY } = await fresh();
    expect(PRESETS[0].display).toEqual(DEFAULT_DISPLAY);
    const seen = new Set(PRESETS.map((preset) => `${JSON.stringify(preset.display)}|${preset.theme}`));
    expect(seen.size).toBe(PRESETS.length);
  });
});
