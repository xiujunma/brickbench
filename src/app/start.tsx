import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { agentStorage, startAgent } from '../agent/connection';
import { editorStore, restoreLastSession } from '../state/editorStore';
import { startInventoryMatching } from '../state/inventory';
import { partLibrary } from '../state/library';
import { retryWhenOnline, watchLibraryFailures } from '../state/libraryNotices';
import { modelStorage } from '../state/modelStorage';
import { startOnline } from '../state/online';
import { startPartPicks } from '../state/partPicks';
import { startAutosave } from '../state/persistence';
import { startShareLinks } from '../state/shareLinks';
import { agentLink } from './agent';
import { App } from './App';
import { startDesktop } from './desktop';

/** Starts the editor, with the last model open. */
export async function startEditor(container: HTMLElement): Promise<void> {
  // the last model may need the parts library, so restore it before anything can autosave over it
  try {
    await restoreLastSession();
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
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  // in the desktop app: its menu, and files opened from the desktop (those waiting come now)
  startDesktop();
  // a model in a share link opens once the editor is up, in place of the one just restored
  startShareLinks(window);
  // who is signed in, how a sign-in went, and a gallery link the page was opened with
  void startOnline(window);
}
