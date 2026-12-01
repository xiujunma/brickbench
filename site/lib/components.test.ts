import { describe, expect, it } from 'bun:test';
import { directFile } from './components';
import type { Arch, DownloadFile, Platform } from './release';

const file = (platform: Platform, arch: Arch): DownloadFile => ({
  platform,
  arch,
  label: `${platform} ${arch}`,
  name: `BrickBench-${platform}-${arch}`,
  url: `https://github.com/x/y/releases/download/v1/${platform}-${arch}`,
  bytes: 1,
});

describe('directFile', () => {
  it('is a platform’s only installer, or the one for every processor', () => {
    expect(directFile([file('windows', 'x64')], 'windows')?.arch).toBe('x64');
    expect(directFile([file('mac', 'arm64'), file('mac', 'universal'), file('mac', 'x64')], 'mac')?.arch).toBe('universal');
  });

  it('is none when each processor has its own installer, as Macs had in 0.1.0, so the button leads to the list', () => {
    // a browser can't reliably tell an Intel Mac from one with Apple silicon
    expect(directFile([file('mac', 'arm64'), file('mac', 'x64'), file('windows', 'x64')], 'mac')).toBeUndefined();
    expect(directFile([file('windows', 'x64'), file('windows', 'arm64')], 'windows')).toBeUndefined();
  });

  it('is none for a platform the release has nothing for', () => {
    expect(directFile([file('mac', 'arm64')], 'linux')).toBeUndefined();
  });
});
