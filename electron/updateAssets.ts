/** Targets built by desktop.yml. The ad-hoc Mac build cannot use Squirrel.Mac. */
export type UpdateTarget = 'win32' | 'linux';

export function updateTarget(packaged: boolean, platform: string, arch: string, env: NodeJS.ProcessEnv): UpdateTarget | null {
  if (!packaged || arch !== 'x64') return null;
  if (platform === 'win32' && !env['PORTABLE_EXECUTABLE_FILE']) return 'win32';
  if (platform === 'linux' && env['APPIMAGE']?.startsWith('/')) return 'linux';
  return null;
}

/** The same names are used for the GitHub assets, the feeds and the website. */
export function installerName(target: UpdateTarget, version: string): string {
  return target === 'win32' ? `BrickBench-Setup-${version}.exe` : `BrickBench-${version}-x86_64.AppImage`;
}

/** Only accept the single full installer for the stable release the app checked. */
export function installerHash(target: UpdateTarget, version: string, info: unknown): string | null {
  if (!/^\d+\.\d+\.\d+$/.test(version) || !info || typeof info !== 'object') return null;
  if (!('version' in info) || info.version !== version || !('files' in info) || !Array.isArray(info.files) || info.files.length !== 1) return null;
  const file = info.files[0];
  if (file?.url !== installerName(target, version) || typeof file.sha512 !== 'string') return null;
  return /^[A-Za-z0-9+/]{86}==$/.test(file.sha512) ? file.sha512 : null;
}
