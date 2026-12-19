import { describe, expect, it, mock } from 'bun:test';
import { EventEmitter } from 'node:events';
import type { MessageBoxOptions } from 'electron';
import { updateTarget, type UpdateTarget } from './updateAssets';
import { createUpdateChecker, type Updater } from './updates';
import type { UpdateCheck } from './updateCheck';

const release = { version: '1.2.3', url: 'https://github.com/xiujunma/brickbench/releases/tag/v1.2.3' };
const file = { url: 'BrickBench-Setup-1.2.3.exe', sha512: 'A'.repeat(86) + '==' };
const info = { version: release.version, files: [file] };

function setup(target: UpdateTarget | null = 'win32') {
  const client = Object.assign(new EventEmitter(), {
    autoDownload: true, autoInstallOnAppQuit: true, allowDowngrade: true, allowPrerelease: true, disableWebInstaller: false,
    checkForUpdates: mock<Updater['checkForUpdates']>(async () => ({ isUpdateAvailable: true, updateInfo: info })),
    downloadUpdate: mock(async () => ['installer']),
    quitAndInstall: mock(() => {}),
  });
  const updater = mock(() => client);
  const check = mock<() => Promise<UpdateCheck>>(async () => ({ kind: 'available', release }));
  const message = mock(async (_options: MessageBoxOptions) => ({ response: 1 }));
  const open = mock(async (_url: string) => {});
  const progress = mock((_value: number) => {});
  const report = mock((_error: unknown) => {});
  const run = createUpdateChecker({ current: '1.0.0', target, updater, check, message, open, progress, report });
  return { client, updater, check, message, open, progress, report, run };
}

describe('desktop updates', () => {
  it('uses only packaged targets with published feeds', () => {
    expect(updateTarget(true, 'win32', 'x64', {})).toBe('win32');
    expect(updateTarget(true, 'linux', 'x64', { APPIMAGE: '/apps/BrickBench.AppImage' })).toBe('linux');
    expect(updateTarget(false, 'win32', 'x64', {})).toBeNull();
    expect(updateTarget(true, 'win32', 'arm64', {})).toBeNull();
    expect(updateTarget(true, 'win32', 'x64', { PORTABLE_EXECUTABLE_FILE: 'portable.exe' })).toBeNull();
    expect(updateTarget(true, 'darwin', 'x64', {})).toBeNull();
    expect(updateTarget(true, 'linux', 'x64', {})).toBeNull();
    expect(updateTarget(true, 'linux', 'x64', { APPIMAGE: 'relative' })).toBeNull();
  });

  it('downloads in the background and waits for an explicit restart, even after Later', async () => {
    const { run, check, client, updater, message, open, progress } = setup();
    client.downloadUpdate.mockImplementation(async () => {
      client.emit('download-progress', { percent: 45 });
      return ['installer'];
    });
    await run(false);
    expect(client).toMatchObject({ autoDownload: false, autoInstallOnAppQuit: false, allowDowngrade: false, allowPrerelease: false, disableWebInstaller: true });
    expect(progress.mock.calls.flat()).toEqual([2, 0.45, -1]);
    expect(message.mock.calls[0]?.[0]).toMatchObject({ buttons: ['Restart and install', 'Later'], defaultId: 1, cancelId: 1 });
    expect(client.quitAndInstall).not.toHaveBeenCalled();
    message.mockResolvedValue({ response: 0 });
    await run(true);
    await run(true);
    expect(client.quitAndInstall).toHaveBeenCalledTimes(1);
    expect(check).toHaveBeenCalledTimes(1);
    expect(updater).toHaveBeenCalledTimes(1);
    expect(client.downloadUpdate).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });

  it('installs an AppImage only after downloading the matching release', async () => {
    const { run, client, message } = setup('linux');
    client.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true, updateInfo: { ...info, files: [{ ...file, url: 'BrickBench-1.2.3-x86_64.AppImage' }] } });
    message.mockResolvedValue({ response: 0 });
    await run(true);
    expect(client.quitAndInstall).toHaveBeenCalledTimes(1);
  });

  it('keeps the release page on unsupported builds without loading the updater', async () => {
    const { run, updater, open, message } = setup(null);
    await run(false);
    expect(open).not.toHaveBeenCalled();
    message.mockResolvedValue({ response: 0 });
    await run(true);
    expect(open).toHaveBeenCalledWith(release.url);
    expect(updater).not.toHaveBeenCalled();
  });

  it.each(['current', 'failed'] as const)('keeps %s quiet at startup but answers a menu check during it', async (kind) => {
    const { run, check, message, updater } = setup();
    check.mockResolvedValue({ kind });
    await run(false);
    expect(message).not.toHaveBeenCalled();
    await Promise.all([run(false), run(true)]);
    expect(check).toHaveBeenCalledTimes(2);
    expect(message).toHaveBeenCalledTimes(1);
    expect(message.mock.calls[0]?.[0].type).toBe(kind === 'failed' ? 'warning' : 'info');
    expect(updater).not.toHaveBeenCalled();
  });

  it('refuses a mismatched version, a different installer or an unavailable feed', async () => {
    const { run, client, message, open } = setup();
    message.mockResolvedValue({ response: 0 });
    for (const result of [
      null, { isUpdateAvailable: false, updateInfo: info },
      { isUpdateAvailable: true, updateInfo: { ...info, version: '1.2.4' } },
      { isUpdateAvailable: true, updateInfo: { ...info, files: [{ ...file, url: 'https://example.org/file.exe' }] } },
    ]) {
      client.checkForUpdates.mockResolvedValue(result);
      await run(true);
    }
    expect(open).toHaveBeenCalledTimes(4);
    expect(client.downloadUpdate).not.toHaveBeenCalled();
    expect(client.quitAndInstall).not.toHaveBeenCalled();
  });

  it('falls back on download errors, clears progress and allows a retry without stacking listeners', async () => {
    const { run, client, progress, message, report } = setup();
    const error = new Error('checksum mismatch');
    client.downloadUpdate.mockImplementationOnce(async () => {
      client.emit('error', error);
      throw error;
    });
    await run(true);
    expect(report).toHaveBeenCalledWith(error);
    expect(message).toHaveBeenCalledTimes(1);
    expect(message.mock.calls[0]?.[0].type).toBe('warning');
    expect(progress).toHaveBeenLastCalledWith(-1);
    expect(client.quitAndInstall).not.toHaveBeenCalled();
    await run(true);
    expect(client.downloadUpdate).toHaveBeenCalledTimes(2);
    expect(client.listenerCount('error')).toBe(1);
  });

  it.each(['throw', 'emit'])('recovers from installation errors (%s)', async (kind) => {
    const { run, client, message, report } = setup();
    message.mockResolvedValueOnce({ response: 0 });
    const error = new Error('could not start installer');
    if (kind === 'throw') client.quitAndInstall.mockImplementationOnce(() => { throw error; });
    await run(true);
    if (kind === 'emit') client.emit('error', error);
    expect(report).toHaveBeenCalledWith(error);
    expect(message.mock.calls[1]?.[0].buttons).toEqual(['View release', 'Later']);
    await run(true);
    expect(client.downloadUpdate).toHaveBeenCalledTimes(2);
  });
});
