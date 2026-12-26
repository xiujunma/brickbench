# Desktop app

BrickBench also runs as a desktop app, built with [Electron](https://www.electronjs.org): the same app, with the parts library inside it, so it works offline.

**Download it** from the [latest release](https://github.com/xiujunma/brickbench/releases/latest): a disk image for Macs with Apple silicon or an Intel processor, an installer for 64-bit Windows, and an AppImage for 64-bit Linux.

> [!NOTE]
> The installers aren't signed with a developer certificate yet ([#13](https://github.com/xiujunma/brickbench/issues/13)), so the first time you open BrickBench your system asks first:
>
> - **Mac:** choose **Open Anyway** in System Settings › Privacy & Security (on macOS 14 and earlier, right-click the app and choose Open).
> - **Windows:** choose **More info**, then **Run anyway**.
> - **Linux:** keep the AppImage where you want it, make it executable and run it. If it doesn't start, install FUSE 2 (`libfuse2t64` on Ubuntu 24.04 and later, `libfuse2` on older versions).

**Pin BrickBench on Ubuntu.** Open the AppImage once and give Ubuntu a few seconds to add BrickBench to the applications menu. Right-click the brick icon in the dock and choose **Pin to Dock**. If you move or rename the AppImage, quit BrickBench and open it from the new location once to update the launcher. To run without creating or updating a launcher, start the AppImage with `BRICKBENCH_NO_DESKTOP_ENTRY=1`.

- **Open models from your desktop:** choose BrickBench in a file's **Open With** menu for LDraw (`.ldr`, `.mpd`) and Studio (`.io`) files (it offers to open them without taking them over from other apps), drop a file on the window or on the Dock icon, or use **File › Open…**.
- **A native menu** with File, Edit and View. The keys work as in the browser: ⌘Z undoes in the scene, and undoes your typing in a text box.
- **No title bar of its own on a Mac:** the window's buttons sit at the left end of BrickBench's top bar, and dragging the bar moves the window. In full screen, where macOS hides the buttons, the bar takes back the room. Windows and Linux keep the system's title bar.
- **Saving** asks where to save, as other desktop apps do, then says where the file went (and nothing if you cancel).
- **Your work stays in the app:** your models, favourites and parts lists are kept in the app's own storage, apart from your browser's.
- **Updates.** BrickBench checks GitHub for a stable release when it starts. You can also choose **Help › Check for Updates…**. On 64-bit Windows and in the x86-64 Linux AppImage, it downloads an available update in the background. Save your work and choose **Restart and install**, or choose **Later** and return to the Help menu when you're ready. Quitting normally leaves the update uninstalled.
- On macOS, in older versions and when an automatic update fails, follow the link to GitHub to download the installer. Versions up to and including 0.1.2 need one manual upgrade to get the updater.
- To check only when you ask, start the app with `BRICKBENCH_NO_UPDATE_CHECK=1`.
- **The agent works here, and only here** (see [Building with an AI agent](agents.md)). The app runs the agent bridge itself once the Agent panel has connected (closing the panel leaves it running), and uses Claude Code if it is installed. It finds Claude Code where its installers put it, since an app opened from the Finder or the Start menu has no terminal's PATH; on Windows, that is the native installer's `claude.exe`. Agents in a terminal build here too, once you let them in from the Agent panel. Opened from a terminal, the app takes the agent's settings, such as `BRICKBENCH_AGENT_PROVIDER`.

To run it from this repository, use `bun run desktop`. [Developing BrickBench](development.md#the-desktop-app) covers making installers, how the app works and its tests.
