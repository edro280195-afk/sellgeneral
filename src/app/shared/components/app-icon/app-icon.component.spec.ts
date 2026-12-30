import { describe, expect, it } from 'vitest';
import { APP_ICON_PATHS, AppIconName, getAppIconPaths } from './app-icon.registry';

describe('app-icon.registry', () => {
  it('contains valid non-empty SVG paths for every registered icon', () => {
    const names = Object.keys(APP_ICON_PATHS) as AppIconName[];
    expect(names.length).toBeGreaterThanOrEqual(80);
    for (const name of names) {
      const paths = getAppIconPaths(name);
      expect(paths.length, `icon "${name}" should have at least 1 path`).toBeGreaterThan(0);
      for (const d of paths) {
        expect(d.trim().length, `icon "${name}" path should be non-empty`).toBeGreaterThan(2);
      }
    }
  });

  it('falls back safely when given an unknown or empty icon name', () => {
    expect(getAppIconPaths('')).toEqual(APP_ICON_PATHS['sparkles']);
    expect(getAppIconPaths('non-existent-icon')).toEqual(APP_ICON_PATHS['sparkles']);
  });
});
