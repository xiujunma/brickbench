import { useEffect, useId, useRef } from 'react';
import { isTypingTarget, menuIsOpen } from '../../editor/keyboard';
import { openModelFile, openSample } from '../../state/commands';
import { editorStore } from '../../state/editorStore';
import { closeStartScreen, startScreenStore, useStartScreen } from '../../state/startScreen';
import { focusBuildArea } from '../focusTargets';

/** Keys that go on to building: Escape, and the Build tool's own, which is chosen already and so would do nothing. */
const BUILD_KEYS: ReadonlySet<string> = new Set(['escape', 'b']);

/** Whether the keyboard is nowhere, as when what had it has gone. */
const isKeyboardFree = (): boolean => document.activeElement === document.body;

function useBuildKeys(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (!BUILD_KEYS.has(event.key.toLowerCase()) || isTypingTarget(event.target)) return;
      if (editorStore.getState().dialog !== null || menuIsOpen()) return;
      event.preventDefault();
      // while a file opens there is nothing to choose
      if (startScreenStore.getState().opening.length === 0) closeStartScreen();
    };
    // the scene's keys listen on the window, so this comes first: there, Escape would put the Build tool away
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
}

type ChoiceProps = {
  /** Which brick it is, for its colour. */
  readonly brick: 'open' | 'build' | 'sample';
  readonly title: string;
  readonly detail: string;
  /** While a file is being opened there is nothing to choose, but the keyboard keeps its place. */
  readonly isWaiting: boolean;
  readonly onChoose: () => void;
};

function Choice({ brick, title, detail, isWaiting, onChoose }: ChoiceProps) {
  const id = useId();
  return (
    <button
      type="button"
      className={`start-brick start-brick-${brick}`}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-detail`}
      aria-disabled={isWaiting}
      onClick={() => {
        if (!isWaiting) onChoose();
      }}
    >
      <strong id={`${id}-title`}>{title}</strong>
      <span id={`${id}-detail`}>{detail}</span>
    </button>
  );
}

function StartPanel() {
  const headingId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const file = useStartScreen((s) => s.opening.at(-1));
  const isWaiting = file !== undefined;
  const progress = isWaiting ? `Opening “${file}”…` : null;
  useBuildKeys();

  // the keyboard starts at the question, and goes on in the build area once that is answered, unless it is in use elsewhere
  useEffect(() => {
    if (isKeyboardFree()) panelRef.current?.focus({ preventScroll: true });
    return () => {
      // still open, it went only because there is no 3D view to build in
      if (!startScreenStore.getState().open && isKeyboardFree()) focusBuildArea();
    };
  }, []);

  return (
    <div className="start-layer">
      <section ref={panelRef} className="start-screen" aria-labelledby={headingId} tabIndex={-1}>
        <h2 id={headingId}>Where would you like to start?</h2>
        <div className="start-wall">
          <Choice
            brick="open"
            title="Open a file"
            detail={progress ?? 'Studio .io, LDraw .ldr or .mpd'}
            isWaiting={isWaiting}
            onChoose={() => void openModelFile()}
          />
          <Choice brick="build" title="Start building" detail="On an empty baseplate" isWaiting={isWaiting} onChoose={closeStartScreen} />
          <Choice
            brick="sample"
            title="Look round the sample"
            detail="A cottage you can make your own"
            isWaiting={isWaiting}
            onChoose={() => void openSample()}
          />
        </div>
        <p className="start-note">Free, with no account needed. Files you open stay on your device.</p>
        <p className="visually-hidden" role="status">
          {progress}
        </p>
      </section>
    </div>
  );
}

/** Over the empty baseplate, with no model to come back to: asks what someone came for (see ../../state/startScreen). */
export function StartScreen() {
  const isOpen = useStartScreen((s) => s.open);
  return isOpen ? <StartPanel /> : null;
}
