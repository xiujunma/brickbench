import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';

// Electron uses the filename without .desktop for both the Wayland app id and X11 WM_CLASS.
const APP_ID = 'app.brickbench';
export const LINUX_DESKTOP_NAME = `${APP_ID}.desktop`;
const MANAGED = 'X-BrickBench-AppImage=true';

function desktopString(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll('\r', '\\r').replaceAll('\t', '\\t');
}

function desktopEntry(appImage: string, icon: string): string {
  // Exec has two levels of escaping: the quoted argument, then the desktop
  // file's string value. A literal % must not become a file argument.
  const executable = desktopString(appImage.replace(/["`$\\]/g, '\\$&')).replaceAll('%', '%%');
  // GLib checks that the first word exists before expanding %% to %.
  const prefix = appImage.includes('%') ? '/usr/bin/env -- ' : '';
  return `[Desktop Entry]
Type=Application
Name=BrickBench
Exec=${prefix}"${executable}" %F
TryExec=${desktopString(appImage)}
Icon=${desktopString(icon)}
StartupWMClass=${APP_ID}
Terminal=false
Categories=Graphics;
${MANAGED}
`;
}

/** Publish a complete file to desktop watchers, even on the first launch. */
function publish(path: string, data: string | Buffer): void {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, data, { flag: 'wx', mode: 0o644 });
  renameSync(temporary, path);
}

/**
 * The AppImage's desktop file and icons live on a temporary mount. GNOME
 * needs a launcher it can still find and start after that mount goes away.
 * Keep the same desktop id when an update changes the AppImage's filename.
 */
export function ensureAppImageLauncher(input: {
  readonly platform: NodeJS.Platform;
  readonly packaged: boolean;
  readonly env: NodeJS.ProcessEnv;
  readonly home: string;
  readonly icon: string;
}): void {
  const { env } = input;
  if (input.platform !== 'linux' || !input.packaged || env['BRICKBENCH_NO_DESKTOP_ENTRY'] === '1') return;
  const appImage = env['APPIMAGE'];
  // The desktop entry spec excludes control characters and '=' in executable paths.
  if (!appImage || !isAbsolute(appImage) || /[\x00-\x1f\x7f=]/.test(appImage)) return;

  const data = env['XDG_DATA_HOME'];
  const root = data && isAbsolute(data) ? data : join(input.home, '.local', 'share');
  const launcher = join(root, 'applications', LINUX_DESKTOP_NAME);
  const icon = join(root, 'icons', 'hicolor', '512x512', 'apps', `${APP_ID}.png`);

  // Leave launchers installed by the user or another installer alone.
  const file = lstatSync(launcher, { throwIfNoEntry: false });
  if (file && !file.isFile()) return;
  const system = (env['XDG_DATA_DIRS'] || '/usr/local/share:/usr/share').split(':');
  if (!file && system.some((dir) => isAbsolute(dir) && existsSync(join(dir, 'applications', LINUX_DESKTOP_NAME)))) return;
  const previous = file ? readFileSync(launcher, 'utf8') : undefined;
  if (previous !== undefined && !previous.split('\n').includes(MANAGED)) return;

  const picture = lstatSync(icon, { throwIfNoEntry: false });
  if (picture && !picture.isFile()) return;
  const png = readFileSync(input.icon);
  if (!picture || !readFileSync(icon).equals(png)) publish(icon, png);
  // Use the absolute PNG path. GNOME can have the icon theme cached already.
  const entry = desktopEntry(appImage, icon);
  if (previous !== entry) publish(launcher, entry);
}
