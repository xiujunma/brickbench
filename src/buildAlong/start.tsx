import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../app/styles/build-along.css';
import { retryWhenOnline } from '../state/libraryNotices';
import { BuildAlong } from './BuildAlong';

/**
 * Starts the page a build-along link opens. It is a page of its own: the
 * editor never starts, so the visitor's own models are left as they are.
 */
export function startBuildAlong(container: HTMLElement): void {
  retryWhenOnline();
  // another link in the address, or the model to be opened in the editor: the page starts again on it
  window.addEventListener('hashchange', () => window.location.reload());
  createRoot(container).render(
    <StrictMode>
      <BuildAlong fragment={window.location.hash} />
    </StrictMode>,
  );
}
