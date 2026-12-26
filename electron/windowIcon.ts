import { join } from 'node:path';

/**
 * The icon a window should show. A Mac uses the app bundle’s icon. Linux and
 * Windows need the picture on the window itself: an AppImage is not installed,
 * so the desktop has no other icon to give the running window.
 */
export function windowIconPath(input: {
  readonly platform: NodeJS.Platform;
  readonly packaged: boolean;
  readonly resourcesPath: string;
  readonly appPath: string;
  readonly exists: (path: string) => boolean;
}): string | undefined {
  if (input.platform === 'darwin') return undefined;
  const icon = input.packaged ? join(input.resourcesPath, 'icon.png') : join(input.appPath, '..', 'build', 'icons', '512x512.png');
  return input.exists(icon) ? icon : undefined;
}
