import { describe, expect, it } from 'bun:test';
import { platformOf } from './site';

describe('platformOf', () => {
  it('tells Macs, Windows and Linux apart, as browsers describe them', () => {
    expect(platformOf('macOS MacIntel Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('mac');
    expect(platformOf(' Win32 Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(platformOf('Linux Linux x86_64 Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');
  });

  it('offers nothing to phones and tablets, which can’t run the desktop app', () => {
    expect(platformOf('Android Linux armv8l Mozilla/5.0 (Linux; Android 15)')).toBeNull();
    expect(platformOf(' iPhone Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBeNull();
    expect(platformOf(' MacIntel Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)')).toBeNull();
    expect(platformOf('CrOS something')).toBeNull();
  });
});
