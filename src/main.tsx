import '@fontsource-variable/bricolage-grotesque';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './app/styles/tokens.css';
import './app/styles/base.css';
import './app/styles/layout.css';
import './app/styles/chrome.css';
import './app/styles/panels.css';
import './app/styles/stage.css';
import './app/styles/start.css';
import './app/styles/dialogs.css';
import './app/styles/agent.css';
import './app/styles/online.css';
import { isBuildLink } from './core/io/buildLink';

const root = document.getElementById('root');
if (!root) throw new Error('BrickBench needs a #root element to mount into.');
const container = root;

function cannotLoad(error: unknown): never {
  const note = document.createElement('p');
  note.className = 'boot-note';
  note.textContent = 'BrickBench could not be loaded. Check your connection, then reload the page.';
  container.replaceChildren(note);
  throw error;
}

// a model to build along with has a page of its own, which leaves the editor, and the visitor's own models, alone
if (isBuildLink(window.location.hash)) void import('./buildAlong/start').then(({ startBuildAlong }) => startBuildAlong(container), cannotLoad);
else void import('./app/start').then(({ startEditor }) => startEditor(container), cannotLoad);
