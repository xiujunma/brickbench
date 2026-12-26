import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { desktopPackage } from './desktopPackage';

const root = join(import.meta.dir, '..');

describe('desktopPackage', () => {
  it('names the Linux desktop file Electron uses as the window’s app id', () => {
    const app = desktopPackage({ version: '1.2.3', description: 'A brick builder.', license: 'MIT' });
    expect(app.desktopName).toBe('app.brickbench.desktop');
    expect(app.name).toBe('brickbench-desktop');
    expect(app.productName).toBe('BrickBench');
  });
});

describe('Linux packaging', () => {
  it('installs the desktop file under that same name, and copies the window icon into the app', () => {
    const config = readFileSync(join(root, 'electron-builder.yml'), 'utf8');
    expect(config).toMatch(/linux:[\s\S]*syncDesktopName:\s*true/);
    expect(config).toMatch(/extraResources:[\s\S]*from:\s*build\/icons\/512x512\.png[\s\S]*to:\s*icon\.png/);
  });
});
