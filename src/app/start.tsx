import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { agentStorage, startAgent } from '../agent/connection';
import { SHARE_FRAGMENT } from '../core/io/shareLink';
import { editorStore, restoreLastSession } from '../state/editorStore';
import { startInventoryMatching } from '../state/inventory';
import { partLibrary } from '../state/library';
import { retryWhenOnline, watchLibraryFailures } from '../state/libraryNotices';
import { modelStorage } from '../state/modelStorage';
import { GALLERY_FRAGMENT, startOnline } from '../state/online';
import { startPartPicks } from '../state/partPicks';
import { startAutosave } from '../state/persistence';
import { startShareLinks } from '../state/shareLinks';
import { showAfterLink, showStartScreen } from '../state/startScreen';
import { agentLink } from './agent';
import { App } from './App';
import { startDesktop } from './desktop';

/** Where the model is that the address names, if it names one: in the link itself, or in the gallery. */
function linkedModel(hash: string): 'shared' | 'gallery' | null {
  if (hash.startsWith(SHARE_FRAGMENT)) return 'shared';
  return hash.startsWith(GALLERY_FRAGMENT) ? 'gallery' : null;
}

/** Starts the editor, with the last model open; with none, it asks where to start. */
export async function startEditor(container: HTMLElement): Promise<void> {
  let isNew = false;
  // the last model may need the parts library, so restore it before anything can autosave over it
  try {
    isNew = (await restoreLastSession()) === 'none';
  } catch {
    editorStore.getState().toast('Your last session could not be restored, so a fresh model was started.', 'error');
  }
  startAutosave(editorStore, { storage: modelStorage });
  watchLibraryFailures(editorStore);
  retryWhenOnline();
  startPartPicks(editorStore);
  startInventoryMatching(partLibrary.store);
  // only the desktop app has an agent
  if (agentLink) startAgent({ link: agentLink, storage: agentStorage(), target: window });
  const linked = linkedModel(window.location.hash);
  if (isNew && linked === null) showStartScreen(editorStore);
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  // in the desktop app: its menu, and files opened from the desktop (those waiting come now)
  startDesktop();
  const tried = {
    // a model in a share link opens once the editor is up, in place of the one just restored
    shared: startShareLinks(window),
    // who is signed in, how a sign-in went, and a gallery link the page was opened with
    gallery: startOnline(window),
  };
  // a link that could not be opened leaves them with nothing, so ask after all
  if (isNew && linked !== null) void showAfterLink(tried[linked], editorStore);
}
