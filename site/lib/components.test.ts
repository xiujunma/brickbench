import { describe, expect, it } from 'bun:test';
import { directFile, downloadButton, type SiteContext } from './components';
import type { Arch, DownloadFile, Platform } from './release';

const file = (platform: Platform, arch: Arch): DownloadFile => ({
  platform,
  arch,
  label: `${platform} ${arch}`,
  name: `BrickBench-${platform}-${arch}`,
  url: `https://github.com/x/y/releases/download/v1/${platform}-${arch}`,
  bytes: 1,
});

/** A site built with a release holding these installers. */
const withRelease = (files: readonly DownloadFile[]): SiteContext => ({
  asset: (key) => `/assets/${key}`,
  appUrl: 'https://app.example.test',
  downloads: { version: '1.0.0', published: null, notesUrl: 'https://github.com/x/y/releases/tag/v1', files, checksumsUrl: null },
});

describe('directFile', () => {
  it('is a platform’s only installer, or the one for every processor, once the installers are signed', () => {
    expect(directFile([file('windows', 'x64')], 'windows', true)?.arch).toBe('x64');
    expect(directFile([file('mac', 'arm64'), file('mac', 'universal'), file('mac', 'x64')], 'mac', true)?.arch).toBe('universal');
  });

  it('is none when each processor has its own installer, as Macs had in 0.1.0, so the button leads to the list', () => {
    // a browser can't reliably tell an Intel Mac from one with Apple silicon
    expect(directFile([file('mac', 'arm64'), file('mac', 'x64'), file('windows', 'x64')], 'mac', true)).toBeUndefined();
    expect(directFile([file('windows', 'x64'), file('windows', 'arm64')], 'windows', true)).toBeUndefined();
  });

  it('is none for a platform the release has nothing for', () => {
    expect(directFile([file('mac', 'arm64')], 'linux', true)).toBeUndefined();
  });

  it('is none while the installers are unsigned, so the button leads to the list, which says how to open them the first time', () => {
    expect(directFile([file('windows', 'x64')], 'windows', false)).toBeUndefined();
    expect(directFile([file('linux', 'x64')], 'linux', false)).toBeUndefined();
    expect(directFile([file('mac', 'universal')], 'mac', false)).toBeUndefined();
  });
});

describe('downloadButton', () => {
  const files = [file('mac', 'arm64'), file('mac', 'x64'), file('windows', 'x64'), file('linux', 'x64')];

  it('lets the script start a signed installer for the visitor’s system, where there is one to start', () => {
    const markup = downloadButton(withRelease(files), 'secondary', true).value;
    expect(markup).toContain('href="/download/#installers"');
    expect(markup).toContain(`data-url-windows="${file('windows', 'x64').url}"`);
    expect(markup).toContain('data-label-linux="Download for Linux"');
    expect(markup).not.toContain('data-url-mac');
    // the label the script picks takes the longest label's place, so the button never changes width
    expect(markup).toContain('<span class="label-sizer" aria-hidden="true">Download the desktop app</span>');
  });

  it('leads to the list of installers while they are unsigned, and names itself once', () => {
    const markup = downloadButton(withRelease(files), 'secondary', false).value;
    expect(markup).toContain('href="/download/#installers"');
    expect(markup).not.toContain('data-url-');
    expect(markup).not.toContain('data-download');
    expect(markup.match(/Download the desktop app/g)).toHaveLength(1);
  });

  it('leads to the download page before the first release', () => {
    const markup = downloadButton({ ...withRelease(files), downloads: null }).value;
    expect(markup).toContain('href="/download/"');
    expect(markup).toContain('Get the desktop app');
  });
});
