import { join } from 'node:path';

/**
 * A Mac uses the app bundle’s icon. Windows and Linux also take an icon
 * on the window itself, which works even without a desktop launcher.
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
