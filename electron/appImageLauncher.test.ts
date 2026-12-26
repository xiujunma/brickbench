import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ensureAppImageLauncher } from './appImageLauncher';

const image = '/home/ann/My Apps/BrickBench-1.2.3-x86_64.AppImage';
const icon = join(import.meta.dir, '..', 'build', 'icons', '512x512.png');
const entryPath = (data: string) => join(data, 'applications', 'app.brickbench.desktop');
const iconPath = (data: string) => join(data, 'icons', 'hicolor', '512x512', 'apps', 'app.brickbench.png');

describe('AppImage launcher', () => {
  let home: string;
  let data: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'brickbench-launcher-'));
    data = join(home, '.local', 'share');
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  function launch(env: NodeJS.ProcessEnv = {}, platform: NodeJS.Platform = 'linux', packaged = true) {
    ensureAppImageLauncher({ home, icon, platform, packaged, env: { APPIMAGE: image, XDG_DATA_DIRS: join(home, 'system'), ...env } });
  }

  it('gives the dock the window’s id and a persistent icon and executable', () => {
    launch();
    const entry = readFileSync(entryPath(data), 'utf8').split('\n');
    expect(entry).toContain('[Desktop Entry]');
    expect(entry).toContain('Type=Application');
    expect(entry).toContain('Name=BrickBench');
    expect(entry).toContain('StartupWMClass=app.brickbench');
    expect(entry).toContain(`Icon=${iconPath(data)}`);
    expect(entry).toContain(`Exec="${image}" %F`);
    expect(entry).toContain(`TryExec=${image}`);
    expect(readFileSync(iconPath(data))).toEqual(readFileSync(icon));
  });

  it('honours an absolute XDG data home and ignores a relative one', () => {
    const custom = join(home, 'Desktop data');
    launch({ XDG_DATA_HOME: custom });
    expect(readFileSync(entryPath(custom), 'utf8')).toContain(`Icon=${iconPath(custom)}\n`);
    expect(existsSync(iconPath(custom))).toBe(true);
    expect(existsSync(data)).toBe(false);
    launch({ XDG_DATA_HOME: 'relative' });
    expect(existsSync(entryPath(data))).toBe(true);
  });

  it('quotes the executable for the desktop file and passes model paths separately', () => {
    launch({ APPIMAGE: '/apps/$HOME/"sale" 50% `test`\\BrickBench.AppImage' });
    const entry = readFileSync(entryPath(data), 'utf8');
    expect(entry).toContain('Exec=/usr/bin/env -- "/apps/\\\\$HOME/\\\\"sale\\\\" 50%% \\\\`test\\\\`\\\\\\\\BrickBench.AppImage" %F\n');
  });

  it('leaves unchanged files alone, then repairs the same launcher after a move or update', () => {
    launch();
    const entry = entryPath(data);
    const png = iconPath(data);
    for (const path of [entry, png]) utimesSync(path, 1, 1);
    launch();
    expect(statSync(entry).mtimeMs).toBe(1000);
    expect(statSync(png).mtimeMs).toBe(1000);
    writeFileSync(png, 'old icon');
    launch();
    expect(readFileSync(png)).toEqual(readFileSync(icon));
    expect(statSync(entry).mtimeMs).toBe(1000);
    rmSync(png);
    launch({ APPIMAGE: '/new/BrickBench-1.2.4.AppImage' });
    expect(readFileSync(entry, 'utf8')).toContain('Exec="/new/BrickBench-1.2.4.AppImage" %F');
    expect(readdirSync(dirname(entry))).toEqual(['app.brickbench.desktop']);
    expect(readFileSync(png)).toEqual(readFileSync(icon));
  });

  it('does not take over an existing launcher or shadow a system installation', () => {
    const entry = entryPath(data);
    mkdirSync(dirname(entry), { recursive: true });
    writeFileSync(entry, 'My launcher');
    launch();
    expect(readFileSync(entry, 'utf8')).toBe('My launcher');
    rmSync(entry);
    const system = entryPath(join(home, 'system'));
    mkdirSync(dirname(system), { recursive: true });
    writeFileSync(system, 'System launcher');
    launch();
    expect(existsSync(entry)).toBe(false);
    symlinkSync(system, entry);
    launch();
    expect(lstatSync(entry).isSymbolicLink()).toBe(true);
    expect(readFileSync(system, 'utf8')).toBe('System launcher');
    expect(existsSync(iconPath(data))).toBe(false);
  });

  it('leaves a linked icon and its target alone', () => {
    const custom = join(home, 'custom.png');
    writeFileSync(custom, 'custom icon');
    const png = iconPath(data);
    mkdirSync(dirname(png), { recursive: true });
    symlinkSync(custom, png);
    launch();
    expect(lstatSync(png).isSymbolicLink()).toBe(true);
    expect(readFileSync(custom, 'utf8')).toBe('custom icon');
  });

  it('only registers packaged Linux AppImages with a usable path, unless opted out', () => {
    for (const platform of ['darwin', 'win32'] as const) launch({}, platform);
    launch({}, 'linux', false);
    for (const APPIMAGE of [undefined, '', 'relative.AppImage', '/bad\nExec=another', '/bad\rName', '/bad\0path', '/bad=path']) launch({ APPIMAGE });
    launch({ BRICKBENCH_NO_DESKTOP_ENTRY: '1' });
    expect(readdirSync(home)).toEqual([]);
  });
});
