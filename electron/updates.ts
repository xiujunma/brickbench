/** The desktop update flow runs in the main process. The web page never chooses a feed, file or installer. */
import type { MessageBoxOptions } from 'electron';
import { installerHash, type UpdateTarget } from './updateAssets';
import type { Release, UpdateCheck } from './updateCheck';

/** The part of electron-updater used by BrickBench. */
export interface Updater {
  autoDownload: boolean;
  autoInstallOnAppQuit: boolean;
  allowDowngrade: boolean;
  allowPrerelease: boolean;
  disableWebInstaller: boolean;
  on(event: 'error', listener: (error: Error) => void): void;
  on(event: 'download-progress', listener: (progress: { percent: number }) => void): void;
  checkForUpdates(): Promise<{ isUpdateAvailable: boolean; updateInfo: unknown } | null>;
  downloadUpdate(): Promise<string[]>;
  quitAndInstall(): void;
}

interface Options {
  readonly current: string;
  readonly target: UpdateTarget | null;
  readonly updater: () => Updater;
  readonly check: () => Promise<UpdateCheck>;
  readonly message: (options: MessageBoxOptions) => Promise<{ response: number }>;
  readonly open: (url: string) => Promise<void>;
  /** A fraction, 2 for indeterminate and -1 to clear the progress bar. */
  readonly progress: (fraction: number) => void;
  readonly report: (error: unknown) => void;
}

export function createUpdateChecker(options: Options): (manual: boolean) => Promise<void> {
  const { current, target, message, progress, report } = options;
  let updater: Updater | undefined;
  let checking = false;
  let asked = false;
  let ready: Release | undefined;
  let installing = false;

  async function offerPage(release: Release, failed: boolean): Promise<void> {
    const { response } = await message({
      type: failed ? 'warning' : 'info',
      message: failed ? 'BrickBench couldn’t update automatically.' : `BrickBench ${release.version} is available.`,
      detail: `You have BrickBench ${current}. You can download ${release.version} from GitHub.`,
      buttons: ['View release', 'Later'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) await options.open(release.url);
  }

  // Errors during a check or download also reject the promise. Installation errors
  // can arrive after quitAndInstall returns, so handle those here as well.
  function installFailed(error: unknown): void {
    if (!installing || !ready) return;
    report(error);
    const release = ready;
    ready = undefined;
    installing = false;
    void offerPage(release, true).catch(report);
  }

  function configure(): Updater {
    const client = options.updater();
    // Inspect the feed before downloading. Only the explicit restart button may install.
    client.autoDownload = false;
    client.autoInstallOnAppQuit = false;
    client.allowDowngrade = false;
    client.allowPrerelease = false;
    client.disableWebInstaller = true;
    client.on('error', installFailed);
    client.on('download-progress', ({ percent }) => progress(percent / 100));
    return client;
  }

  async function download(release: Release, platform: UpdateTarget): Promise<boolean> {
    try {
      updater ??= configure();
      const result = await updater.checkForUpdates();
      if (!result?.isUpdateAvailable || !installerHash(platform, release.version, result.updateInfo)) return false;
      progress(2);
      const files = await updater.downloadUpdate();
      return files.length > 0;
    } catch (error) {
      report(error);
      return false;
    } finally {
      progress(-1);
    }
  }

  return async (manual) => {
    if (installing) return;
    // A menu click during the start-up check still deserves an answer.
    asked ||= manual;
    if (checking) return;
    checking = true;
    try {
      if (!ready) {
        const result = await options.check();
        if (result.kind !== 'available') {
          if (asked) {
            await message(result.kind === 'current'
              ? { type: 'info', message: 'BrickBench is up to date.', detail: `You have the latest version, BrickBench ${current}.`, buttons: ['OK'] }
              : { type: 'warning', message: 'BrickBench couldn’t check for updates.', detail: 'GitHub couldn’t be reached. Check your internet connection and try again.', buttons: ['OK'] });
          }
          return;
        }
        if (!target || !(await download(result.release, target))) {
          await offerPage(result.release, target !== null);
          return;
        }
        ready = result.release;
      }

      const { response } = await message({
        type: 'info',
        message: `BrickBench ${ready.version} is ready to install.`,
        detail: 'Save your work before restarting. If you choose Later, use Help › Check for Updates… when you’re ready.',
        buttons: ['Restart and install', 'Later'],
        defaultId: 1,
        cancelId: 1,
      });
      if (response === 0 && updater) {
        installing = true;
        try {
          updater.quitAndInstall();
        } catch (error) {
          installFailed(error);
        }
      }
    } catch (error) {
      report(error);
    } finally {
      checking = false;
      asked = false;
    }
  };
}
