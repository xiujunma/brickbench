import { buildButton, button, codeBlock, downloadButton, icon, type SiteContext } from '../lib/components';
import { doc, INSTALLERS_SIGNED, RELEASES_URL, REPO_URL, SIGNING_ISSUE_URL } from '../lib/config';
import { FACTS, thousands } from '../lib/facts';
import { html, type Html } from '../lib/html';
import type { Page } from '../lib/layout';
import { longDate, megabytes, type DownloadFile, type Downloads, type Platform } from '../lib/release';

const PLATFORMS: readonly (readonly [Platform, string, string])[] = [
  ['mac', 'macOS', 'A disk image (.dmg) for Macs with Apple silicon or an Intel processor'],
  ['windows', 'Windows', 'An installer (.exe) for 64-bit Windows'],
  ['linux', 'Linux', 'An AppImage for 64-bit Linux: make it executable and run it'],
];

const BUILD_STEPS = `git clone ${REPO_URL}.git
cd brickbench
bun install
bun run ldraw
bun run desktop:dist`;

/** How to tell which Mac you have, when there is an installer for each processor and none for both. */
function whichMac(files: readonly DownloadFile[]): Html {
  const forEach = files.length > 1 && !files.some((file) => file.arch === 'universal');
  return forEach ? html`<p class="fine">Not sure which? Choose Apple menu › About This Mac: it says “Chip: Apple M…” on a Mac with Apple silicon, and names an Intel processor on an Intel Mac.</p>` : html``;
}

function installers(downloads: Downloads): Html {
  const file = (download: DownloadFile): Html =>
    html`<li><a class="file" href="${download.url}">${icon('download')}<span class="file-label">${download.label}</span><span class="file-meta">${download.name}, ${megabytes(download.bytes)}</span></a></li>`;
  return html`<div class="platforms">${PLATFORMS.map(([platform, name, text]) => {
    const files = downloads.files.filter((download) => download.platform === platform);
    return html`<section class="platform" aria-labelledby="platform-${platform}"><h3 id="platform-${platform}">${name}</h3><p>${text}</p>${
      files.length > 0 ? html`<ul class="files">${files.map(file)}</ul>${platform === 'mac' ? whichMac(files) : ''}` : html`<p class="fine">Not in this release.</p>`
    }</section>`;
  })}</div>`;
}

/** What an unsigned installer's first opening looks like on each system, until they are signed (#13). */
function firstOpen(): Html {
  if (INSTALLERS_SIGNED) return html``;
  return html`<div class="first-open">
      <h3>The first time you open it</h3>
      <p>The installers aren’t signed with a developer certificate yet (<a href="${SIGNING_ISSUE_URL}">issue 13</a>), so your system asks before it opens BrickBench the first time.</p>
      <ul class="ticks">
        <li><strong>macOS:</strong> drag BrickBench from the disk image to Applications and open it. When macOS says it can’t check the app, open System Settings › Privacy &amp; Security and choose <strong>Open Anyway</strong>. On macOS 14 and earlier, right-click the app and choose Open.</li>
        <li><strong>Windows:</strong> if SmartScreen says it protected your PC, choose <strong>More info</strong>, then <strong>Run anyway</strong>.</li>
        <li><strong>Linux:</strong> make the AppImage executable and run it. If it doesn’t start, install FUSE 2 (<code>libfuse2</code>, or <code>libfuse2t64</code> on Ubuntu 24.04 and later).</li>
      </ul>
    </div>`;
}

/**
 * The oldest macOS the desktop app opens on: LSMinimumSystemVersion in the built
 * app's Info.plist, which Electron sets. Check it again after an Electron upgrade.
 */
const OLDEST_MACOS = 'macOS 13 Ventura';

/** Where a checksum command is typed, and the command, for a file in the Downloads folder. */
const CHECKSUM_TOOLS: Readonly<Record<Platform, readonly [string, (name: string) => string]>> = {
  mac: ['in Terminal', (name) => `shasum -a 256 "$HOME/Downloads/${name}"`],
  windows: ['in PowerShell', (name) => `Get-FileHash "$HOME\\Downloads\\${name}"`],
  linux: ['in a terminal', (name) => `sha256sum "$HOME/Downloads/${name}"`],
};

/** File names a command can quote as they are: nothing a shell or PowerShell would act on inside double quotes. */
const PLAIN_NAME = /^[\w .+-]+$/;

/**
 * The command that works out a downloaded installer's SHA-256 checksum on its
 * system, or null for a name that isn't plain: the names come from GitHub's
 * answer about the release, so they are checked before going into a command
 * someone will paste.
 */
export function checksumCommand(platform: Platform, name: string): string | null {
  return PLAIN_NAME.test(name) ? CHECKSUM_TOOLS[platform][1](name) : null;
}

/** How to check a download against the release's checksums, when it has them: a command for each system, named for its first installer. */
function checkDownload(downloads: Downloads): Html {
  if (!downloads.checksumsUrl) return html``;
  const commands = PLATFORMS.flatMap(([platform, name]) => {
    const first = downloads.files.find((file) => file.platform === platform);
    const command = first ? checksumCommand(platform, first.name) : null;
    return command ? [html`<li><strong>${name}</strong>, ${CHECKSUM_TOOLS[platform][0]}: <code class="command">${command}</code></li>`] : [];
  });
  return html`<div class="install-note">
      <h3>Check your download</h3>
      <p>Every installer’s SHA-256 checksum is in <a href="${downloads.checksumsUrl}">SHA256SUMS.txt</a>. To check yours, run the command for your system, with the name of the file you downloaded, and compare what it prints with that file’s line in SHA256SUMS.txt.</p>
      ${commands.length > 0 ? html`<ul class="ticks">${commands}</ul>` : ''}
    </div>`;
}

/** What each system needs and how to install a new version. */
function requirements(): Html {
  return html`<div class="install-note">
      <h3>What it needs</h3>
      <ul class="ticks">
        <li><strong>macOS:</strong> ${OLDEST_MACOS} or later, on Apple silicon or an Intel processor.</li>
        <li><strong>Windows:</strong> Windows 10 or 11, 64-bit.</li>
        <li><strong>Linux:</strong> 64-bit Linux, with FUSE 2 for the AppImage.</li>
        <li><strong>Disk space:</strong> about 650 MB once installed, and room for the installer while you install. On Linux, leave room for the new AppImage while it downloads.</li>
        <li><strong>Graphics:</strong> graphics that can draw WebGL 2. Without graphics acceleration BrickBench still runs, but skips shadows and draws in less detail.</li>
      </ul>
      <p>Choose <strong>Help › Check for Updates…</strong> in the desktop app. On Windows and Linux, versions with automatic updates download the new version in the background. Save your work before choosing <strong>Restart and install</strong>. On Mac and in older versions, follow the link to download the installer. The newest version is listed here, and every version in <a href="${RELEASES_URL}">BrickBench’s releases on GitHub</a>: download it and install it the same way.</p>
    </div>`;
}

function withRelease(context: SiteContext, downloads: Downloads): Html {
  const published = downloads.published ? html`, out ${longDate(downloads.published)}` : '';
  return html`
<section class="page-hero">
  <div class="wrap">
    <h1 class="display">Download BrickBench.</h1>
    <p class="lede">The desktop app is the same BrickBench with the parts library inside, so it works offline. It opens LDraw and Studio files from your desktop, and it is where AI agents build.</p>
    <div class="actions">${downloadButton(context, 'primary')}${buildButton(context, 'secondary')}</div>
    <p class="fine">BrickBench ${downloads.version}${published}. <a href="${downloads.notesUrl}">Release notes</a></p>
  </div>
</section>
<section class="feature" id="installers" aria-labelledby="installers-heading">
  <div class="wrap">
    <div class="section-head"><h2 id="installers-heading">Every installer.</h2><p class="lede">Each one is a direct download from the release on GitHub.</p></div>
    ${installers(downloads)}
    ${firstOpen()}
    ${checkDownload(downloads)}
    ${requirements()}
  </div>
</section>
${fromSource()}`;
}

function beforeRelease(context: SiteContext): Html {
  return html`
<section class="page-hero">
  <div class="wrap">
    <h1 class="display">Download BrickBench.</h1>
    <p class="lede">The desktop app is the same BrickBench with the parts library inside, so it works offline. It opens LDraw and Studio files from your desktop, and it is where AI agents build.</p>
  </div>
</section>
<section class="feature" id="installers" aria-labelledby="installers-heading">
  <div class="wrap">
    <div class="notice">
      <h2 id="installers-heading">The first release is on its way.</h2>
      <p>Installers for macOS, Windows and Linux will be here with BrickBench’s first release, once they are signed so your computer opens them without a warning (<a href="${SIGNING_ISSUE_URL}">issue 13</a>). Until then, build in your browser, which is the same app, or build the desktop app from its source.</p>
      <div class="actions">${buildButton(context)}${button(RELEASES_URL, 'Watch for releases on GitHub', 'secondary')}</div>
    </div>
    <div class="platforms">${PLATFORMS.map(
      ([platform, name, text]) => html`<section class="platform" aria-labelledby="platform-${platform}"><h3 id="platform-${platform}">${name}</h3><p>${text}</p><p class="fine">With the first release</p></section>`,
    )}</div>
  </div>
</section>
${fromSource()}`;
}

function fromSource(): Html {
  return html`
<section class="feature band-sheet" id="source" aria-labelledby="source-heading">
  <div class="wrap open-grid">
    <div>
      <h2 id="source-heading">Build it yourself.</h2>
      <p class="lede">With <a href="https://bun.sh">Bun</a> 1.4 or later, these commands make an installer for the computer they run on: a disk image on a Mac, an installer on Windows, an AppImage on Linux.</p>
      <p>The parts library downloads once and takes about five minutes to convert. The installer lands in <code>release/</code>: about 400 MB, most of it the parts library.</p>
      <p><a class="text-link" href="${doc('desktop.md')}">More about the desktop app</a></p>
    </div>
    ${codeBlock('build-commands', BUILD_STEPS, 'Commands that build the desktop app from its source')}
  </div>
</section>`;
}

export const downloadPage: Page = {
  path: '/download/',
  file: 'download/index.html',
  title: 'Download BrickBench: free for macOS, Windows and Linux',
  description: `BrickBench’s desktop app: the free 3D brick builder with over ${thousands(FACTS.allParts)} parts inside, so it works offline. Opens LDraw and Studio files; AI agents build in it.`,
  nav: 'download',
  body: (context) => (context.downloads ? withRelease(context, context.downloads) : beforeRelease(context)),
};
