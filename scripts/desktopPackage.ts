import { LINUX_DESKTOP_NAME } from '../electron/appImageLauncher';

/**
 * The desktop app’s own package.json. electron-builder reads this, not the
 * repository’s: the name stays off the web project’s dependencies, and
 * desktopName is the Linux app id the window and the .desktop file share.
 */
export function desktopPackage(own: { readonly version: string; readonly description: string; readonly license: string }): {
  readonly name: string;
  readonly productName: string;
  readonly version: string;
  readonly description: string;
  readonly license: string;
  readonly author: string;
  readonly main: string;
  readonly desktopName: string;
} {
  return {
    name: 'brickbench-desktop',
    productName: 'BrickBench',
    version: own.version,
    description: own.description,
    license: own.license,
    author: 'BrickBench',
    main: 'main.cjs',
    desktopName: LINUX_DESKTOP_NAME,
  };
}
