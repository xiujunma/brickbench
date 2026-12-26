import { describe, expect, it } from 'bun:test';
import { join } from 'node:path';
import { windowIconPath } from './windowIcon';

const resources = '/app/resources';
const appPath = '/repo/.desktop';

describe('windowIconPath', () => {
  it('leaves the Mac window to the app bundle icon', () => {
    expect(
      windowIconPath({
        platform: 'darwin',
        packaged: true,
        resourcesPath: resources,
        appPath,
        exists: () => true,
      }),
    ).toBeUndefined();
  });

  it('gives a packaged Linux window the icon copied into the app resources', () => {
    const icon = join(resources, 'icon.png');
    expect(
      windowIconPath({
        platform: 'linux',
        packaged: true,
        resourcesPath: resources,
        appPath: '/tmp/.mount_Brick/resources/app.asar',
        exists: (path) => path === icon,
      }),
    ).toBe(icon);
  });

  it('gives a development Linux window the brick icon from the repository', () => {
    const icon = join(appPath, '..', 'build', 'icons', '512x512.png');
    expect(
      windowIconPath({
        platform: 'linux',
        packaged: false,
        resourcesPath: '/electron/resources',
        appPath,
        exists: (path) => path === icon,
      }),
    ).toBe(icon);
  });

  it('sets no window icon when the icon file is missing', () => {
    expect(
      windowIconPath({
        platform: 'linux',
        packaged: true,
        resourcesPath: resources,
        appPath,
        exists: () => false,
      }),
    ).toBeUndefined();
  });
});
