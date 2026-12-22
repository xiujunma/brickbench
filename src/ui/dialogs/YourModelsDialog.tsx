import { useCallback, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { desktopApi } from '../../desktop/protocol';
import { newModel } from '../../state/commands';
import { useEditor } from '../../state/editorStore';
import { openModelStore } from '../../state/openModel';
import type { SavedModel } from '../../state/savedModels';
import { deleteSavedModel, duplicateSavedModel, listSavedModels, openSavedModel, savedPictures } from '../../state/yourModels';
import { Dialog } from '../components/Dialog';
import { Icon } from '../components/Icon';
import { bricksText, dateText, ModelCard, ModelPicture } from './ModelCard';

type Listing = { readonly state: 'loading' } | { readonly state: 'failed' } | { readonly state: 'ready'; readonly models: readonly SavedModel[] };

const TIME = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** "saved at 14:05", or on which day if not today. */
function savedText(time: number): string {
  const today = new Date().toDateString() === new Date(time).toDateString();
  return today ? `saved at ${TIME.format(new Date(time))}` : `saved ${dateText(time)}`;
}

/** Drawn while the list is open, when the model has changed since the last one. */
function SavedPicture({ model }: { readonly model: SavedModel }) {
  const [url, setUrl] = useState<string | null>(null);
  const { id, mark } = model;
  useEffect(() => {
    const controller = new AbortController();
    void savedPictures.show(model, setUrl, controller.signal);
    return () => controller.abort();
    // a new list of the same saves needs no new pictures
  }, [id, mark.page, mark.count]);
  return <ModelPicture url={url} />;
}

/** Where the models are, and what would lose them. */
function whereText(): string {
  return desktopApi() === null
    ? 'Every model you build is saved here, in this browser, until you delete it. Clearing the browser’s data deletes them all, so save the ones that matter to a file too.'
    : 'Every model you build is saved here, on this computer, until you delete it.';
}

/** The models saved in this browser: go on with one, make a copy of it, delete it. */
export function YourModelsDialog() {
  const isOpen = useEditor((s) => s.dialog === 'your-models');
  const close = useEditor((s) => s.closeDialog);
  const openId = useStore(openModelStore, (s) => s.id);
  const [listing, setListing] = useState<Listing>({ state: 'loading' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setListing({ state: 'ready', models: await listSavedModels() });
    } catch {
      setListing({ state: 'failed' });
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setListing({ state: 'loading' });
    void load();
  }, [isOpen, load]);

  const run = async (work: () => Promise<unknown>): Promise<void> => {
    setBusy(true);
    try {
      await work();
    } finally {
      setBusy(false);
    }
  };

  const footer = (
    <>
      <span>{listing.state === 'ready' && listing.models.length > 0 ? `${listing.models.length} ${listing.models.length === 1 ? 'model' : 'models'}` : ''}</span>
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            close('your-models');
            await newModel();
          })
        }
      >
        <Icon name="plus" size={16} />
        New model
      </button>
    </>
  );

  return (
    <Dialog id="your-models" title="Your models" open={isOpen} onClose={() => close('your-models')} footer={footer} wide>
      {listing.state === 'loading' ? (
        <p className="cloud-empty" role="status">
          Looking for your models…
        </p>
      ) : listing.state === 'failed' ? (
        <p className="cloud-empty" role="alert">
          This browser is not letting BrickBench keep your models, so only the open one is saved as you build. Save models to files to keep them.
        </p>
      ) : listing.models.length === 0 ? (
        <p className="cloud-empty">Nothing here yet. {whereText()}</p>
      ) : (
        <>
          <p className="models-lead">{whereText()}</p>
          <ul className="model-grid" aria-label="Your models">
            {listing.models.map((model) => (
              <ModelCard
                key={model.id}
                name={model.name}
                picture={<SavedPicture model={model} />}
                details={
                  <>
                    {bricksText(model.bricks)} · {savedText(model.savedAt)}
                    {model.id === openId && <span className="model-card-badge">Open now</span>}
                  </>
                }
                actions={
                  <>
                    {model.id !== openId && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            if (await openSavedModel(model)) close('your-models');
                          })
                        }
                      >
                        Open
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await duplicateSavedModel(model);
                          await load();
                        })
                      }
                    >
                      <Icon name="copy" size={16} />
                      Duplicate
                    </button>
                    <button
                      type="button"
                      className="icon-btn btn-danger"
                      aria-label={`Delete ${model.name}`}
                      title="Delete"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          if (await deleteSavedModel(model)) await load();
                        })
                      }
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </>
                }
              />
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
