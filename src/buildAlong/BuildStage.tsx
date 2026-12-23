import { useEffect, useRef, useState } from 'react';
import { getPart } from '../core/parts/catalog';
import { partLibrary } from '../state/library';
import { Icon } from '../ui/components/Icon';
import { BuildScene, type Shot } from './BuildScene';
import type { Build } from './openBuild';

/** How long the page has to be in sight before graphics are asked for again: a phone may still be waking up. */
const WAKE_MS = 400;

/** Calls back once the page has been in sight for a moment; returns the call that stops waiting. */
function onceInSight(callback: () => void): () => void {
  let timer = 0;
  const look = (): void => {
    window.clearTimeout(timer);
    if (document.visibilityState === 'visible') timer = window.setTimeout(callback, WAKE_MS);
  };
  look();
  document.addEventListener('visibilitychange', look);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', look);
  };
}

/** Says so when library parts cannot be loaded, and offers to try them again; the connection coming back does that too. */
function LostParts() {
  const [lost, setLost] = useState(false);
  useEffect(() => {
    const stops = [partLibrary.meshes.onFailure(() => setLost(true)), partLibrary.meshes.onRetry(() => setLost(false))];
    return () => stops.forEach((stop) => stop());
  }, []);
  if (!lost) return null;
  return (
    <div className="stage-notice" role="alert">
      <span>Some parts could not be loaded, so they are shown as plain boxes.</span>
      <button type="button" className="btn btn-outline" onClick={() => partLibrary.retry()}>
        Try again
      </button>
    </div>
  );
}

type Props = {
  readonly build: Build;
  readonly shot: Shot;
  /** Whether the shot is a step on from the one before, rather than back. */
  readonly forward: boolean;
  /** What the view shows, for those who cannot see it. */
  readonly label: string;
};

/** The model in 3D as far as it is built. */
export function BuildStage({ build, shot, forward, label }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<BuildScene | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  /** The browser took the graphics memory away, as phones do with pages out of sight. */
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (lost) return onceInSight(() => setLost(false));
    const container = ref.current;
    if (!container) return;
    let made: BuildScene;
    try {
      const { settings, bricks, view } = build;
      made = new BuildScene(container, { lookup: getPart, meshes: partLibrary.meshes, settings, bricks, view, onLost: () => setLost(true) });
    } catch (error: unknown) {
      setFailure(error instanceof Error ? error.message : 'Unknown error');
      return;
    }
    setScene(made);
    return () => {
      setScene(null);
      made.dispose();
    };
  }, [build, lost]);

  useEffect(() => scene?.show(shot, forward), [scene, shot, forward]);

  return (
    <div className="build-stage">
      <div ref={ref} className="viewport" role="img" aria-label={label} />
      {failure ? (
        <div className="viewport-error" role="alert">
          <strong>The 3D view could not start.</strong>
          <span>Try reloading the page. If that does not help, your browser may have WebGL turned off. ({failure})</span>
        </div>
      ) : (
        <button type="button" className="icon-btn stage-reset" aria-label="Reset view" onClick={() => scene?.resetView()}>
          <Icon name="home" />
        </button>
      )}
      <LostParts />
    </div>
  );
}
