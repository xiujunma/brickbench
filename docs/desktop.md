# Desktop app

BrickBench also runs as a desktop app, built with [Electron](https://www.electronjs.org): the same app, with the parts library inside it, so it works offline.

**Download it** from the [latest release](https://github.com/xiujunma/brickbench/releases/latest): a disk image for Macs with Apple silicon or an Intel processor, an installer for 64-bit Windows, and an AppImage for 64-bit Linux.

> [!NOTE]
> The installers aren't signed with a developer certificate yet ([#13](https://github.com/xiujunma/brickbench/issues/13)), so the first time you open BrickBench your system asks first:
>
> - **Mac:** choose **Open Anyway** in System Settings › Privacy & Security (on macOS 14 and earlier, right-click the app and choose Open).
> - **Windows:** choose **More info**, then **Run anyway**.
> - **Linux:** make the AppImage executable, and install FUSE 2 (`libfuse2`) if it doesn't start.

- **Open models from your desktop:** choose BrickBench in a file's **Open With** menu for LDraw (`.ldr`, `.mpd`) and Studio (`.io`) files (it offers to open them without taking them over from other apps), drop a file on the window or on the Dock icon, or use **File › Open…**.
- **A native menu** with File, Edit and View. The keys work as in the browser: ⌘Z undoes in the scene, and undoes your typing in a text box.
- **No title bar of its own on a Mac:** the window's buttons sit at the left end of BrickBench's top bar, and dragging the bar moves the window. In full screen, where macOS hides the buttons, the bar takes back the room. Windows and Linux keep the system's title bar.
- **Saving** asks where to save, as other desktop apps do, then says where the file went (and nothing if you cancel).
- **Your work stays in the app:** autosave, favourites and your parts lists are kept in the app's own storage, apart from your browser's.
- **Told when there is a newer BrickBench:** the app asks GitHub for the latest release when it starts, and **Help › Check for Updates…** asks at any time. When there is a newer version it offers the release's page, where the installers are.
- **The agent works here, and only here** (see [Building with an AI agent](agents.md)). The app runs the agent bridge itself once the Agent panel has connected (closing the panel leaves it running), and uses Claude Code if it is installed. It finds Claude Code where its installers put it, since an app opened from the Finder or the Start menu has no terminal's PATH; on Windows, that is the native installer's `claude.exe`. Agents in a terminal build here too, once you let them in from the Agent panel. Opened from a terminal, the app takes the agent's settings, such as `BRICKBENCH_AGENT_PROVIDER`.

To run it from this repository, use `bun run desktop`. [Developing BrickBench](development.md#the-desktop-app) covers making installers, how the app works and its tests.
