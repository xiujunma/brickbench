import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { BookletStep } from '../core/instructions/planView';
import { buildPartsList } from '../core/io/partsList';
import { shareFragment } from '../core/io/shareLink';
import { getPart } from '../core/parts/catalog';
import { BrandMark, Icon } from '../ui/components/Icon';
import { HOME_URL } from '../ui/siteLinks';
import type { Shot } from './BuildScene';
import { BuildStage } from './BuildStage';
import { createKeepAwake, type KeepAwake } from './keepAwake';
import { openBuild, type Build, type OpenedBuild } from './openBuild';
import { PartCards, PartCardsRoom } from './PartCards';
import { progress } from './progress';

/** Where someone is in a build: 0 at its cover, then each step, then one more for the finished model. */
const COVER = 0;

/** Keys that go a step on or back. */
const STEP_KEYS: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1, ']': 1, '[': -1 };
/** So do these at a step; on the cover, they scroll through the parts. */
const SCROLL_KEYS: Readonly<Record<string, number>> = { PageDown: 1, PageUp: -1, ' ': 1 };

const plural = (count: number, noun: string): string => `${count.toLocaleString('en')} ${noun}${count === 1 ? '' : 's'}`;

/** Opens a copy of the model in the editor: the address becomes a share link, which the page starts again on (see ./start.tsx). */
async function openInEditor(build: Build): Promise<void> {
  window.location.hash = await shareFragment(build.text);
}

function shotOf(build: Build, at: number, step: BookletStep | undefined): Shot {
  if (!step) return { subject: at === COVER ? 'cover' : 'finished', built: build.bricks, added: [], grounded: true };
  const onItsOwn = step.assembly !== undefined && !step.assembly.adds;
  return { subject: onItsOwn ? `sub-assembly ${step.assembly.name}` : 'model', built: step.built, added: step.added, grounded: !onItsOwn, view: step.view };
}

/** What a step is about, when it is more than adding parts to the model: a sub-assembly on its own, or adding one. */
function captionOf({ assembly }: BookletStep): string | null {
  if (!assembly) return null;
  return assembly.adds ? `Add the ${assembly.name}` : assembly.name;
}

/** Keeps the screen on while a step is on show, asking again at each step if the browser would not before. */
function useKeepAwake(at: number, onStep: boolean): void {
  const awake = useRef<KeepAwake | null>(null);
  useEffect(() => {
    const made = createKeepAwake(navigator.wakeLock, document);
    awake.current = made;
    return () => made.dispose();
  }, []);
  useEffect(() => {
    if (onStep) awake.current?.on();
    else awake.current?.off();
  }, [at, onStep]);
}

function useStepKeys(onStep: boolean, move: (by: number) => void): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const by = STEP_KEYS[event.key] ?? (onStep ? SCROLL_KEYS[event.key] : undefined);
      if (by === undefined || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const { target } = event;
      // the slider has these keys itself, and space presses the button it is on
      if (target instanceof HTMLInputElement || (event.key === ' ' && target instanceof Element && target.closest('button, a'))) return;
      event.preventDefault();
      move(by);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStep, move]);
}

/** The heading of a screen: where the keyboard, and whoever has the page read out, go on from when it comes up. */
type Heading = RefObject<HTMLHeadingElement | null>;

function Cover({ build, heading }: { readonly build: Build; readonly heading: Heading }) {
  const touch = window.matchMedia('(pointer: coarse)').matches;
  return (
    <>
      <h1 ref={heading} tabIndex={-1}>
        {build.name}
      </h1>
      <p className="build-size">
        {plural(build.bricks.length, 'part')} · {plural(build.steps.count, 'step')}
      </p>
      {build.warnings.map((warning) => (
        <p key={warning} className="build-warning">
          {warning}
        </p>
      ))}
      <p className="lede">
        Build it with your own bricks, one step at a time. Drag the model to turn it, {touch ? 'pinch' : 'scroll'} to zoom.
      </p>
      <h2>Parts you need</h2>
      <PartCards rows={build.parts} label="Parts you need" />
      <p className="build-made">
        Made with BrickBench, a free 3D brick builder.{' '}
        <button type="button" className="link-btn" onClick={() => void openInEditor(build)}>
          Make your own version of this model
        </button>
      </p>
    </>
  );
}

function Finished({ build, heading, onAgain }: { readonly build: Build; readonly heading: Heading; readonly onAgain: () => void }) {
  return (
    <>
      <h1 ref={heading} tabIndex={-1}>
        Finished!
      </h1>
      <p className="lede">
        You built {build.name}: {plural(build.bricks.length, 'part')} in {plural(build.steps.count, 'step')}.
      </p>
      <p className="lede">Now change it: BrickBench opens your own copy, free and without an account.</p>
      <div className="build-actions">
        <button type="button" className="btn btn-primary" onClick={() => void openInEditor(build)}>
          Make your own version
        </button>
        <button type="button" className="btn btn-outline" onClick={onAgain}>
          Build it again
        </button>
      </div>
    </>
  );
}

/** The parts a step adds, in the room the build's longest list needs: the 3D view above keeps its size from step to step. */
function StepParts({ step, mostKinds }: { readonly step: BookletStep; readonly mostKinds: number }) {
  const rows = useMemo(() => buildPartsList(step.parts, getPart), [step]);
  return (
    <>
      <div className="step-parts">
        {rows.length > 0 ? <PartCards rows={rows} label="Parts for this step" /> : <p className="lede">No new parts: put the {step.assembly?.name} you just built in place.</p>}
      </div>
      <PartCardsRoom kinds={mostKinds} />
    </>
  );
}

/** A model being built: its cover, its steps one by one, and the model finished. */
function Builder({ build }: { readonly build: Build }) {
  const { id, steps } = build;
  const finished = steps.count + 1;
  const [leftAt, setLeftAt] = useState(() => {
    const left = progress.leftAt(id);
    return left === null ? null : Math.min(left, steps.count);
  });
  const [{ at, forward }, setPlace] = useState(() => ({ at: progress.wasOpen(id) ? (leftAt ?? COVER) : COVER, forward: true }));
  const step = useMemo(() => steps.at(at - 1), [steps, at]);
  const shot = useMemo(() => shotOf(build, at, step), [build, at, step]);
  const onStep = step !== undefined;
  const goesOn = leftAt !== null && leftAt > 1;
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  const go = (to: number): void => {
    const next = Math.max(COVER, Math.min(to, finished));
    moved.current = true;
    setPlace((place) => ({ at: next, forward: next >= place.at }));
    if (next === finished) setLeftAt(null);
    else if (next !== COVER) setLeftAt(next);
  };
  const begin = (): void => go(leftAt ?? 1);
  const moveBy = (by: number): void => {
    if (at !== COVER) go(at + by);
    else if (by > 0) begin();
  };

  useStepKeys(onStep, moveBy);
  useKeepAwake(at, onStep);
  // the button that led to the cover or the end is gone
  useEffect(() => {
    if (!onStep && moved.current) heading.current?.focus();
  }, [onStep]);
  useEffect(() => {
    document.title = `${build.name} · BrickBench`;
  }, [build.name]);
  useEffect(() => {
    if (at === COVER) progress.pause();
    else if (at === finished) progress.forget(id);
    else progress.reach(id, at);
  }, [id, at, finished]);

  const count = `Step ${at} of ${steps.count}`;
  const caption = step ? captionOf(step) : null;
  const label = onStep ? `The model at step ${at}` : `${build.name}, finished`;

  return (
    <div className="build-along" data-screen={onStep ? 'step' : at === COVER ? 'cover' : 'finished'}>
      <header className="build-head">
        {onStep ? (
          <>
            <div className="build-title">
              <button type="button" className="icon-btn" aria-label="Overview" onClick={() => go(COVER)}>
                <Icon name="list" />
              </button>
              <div>
                <h1 className="build-name">{build.name}</h1>
                <strong role="status">
                  {count}
                  {caption && `: ${caption}`}
                </strong>
              </div>
            </div>
            {steps.count > 1 && (
              <input type="range" className="build-scrub" min={1} max={steps.count} value={at} aria-label="Step" aria-valuetext={count} onChange={(event) => go(Number(event.target.value))} />
            )}
          </>
        ) : (
          <a className="brand" href={HOME_URL} target="_blank" rel="noopener noreferrer" aria-label="BrickBench home page">
            <BrandMark />
            <span className="wordmark">
              Brick<em>Bench</em>
            </span>
          </a>
        )}
      </header>
      <BuildStage build={build} shot={shot} forward={forward} label={label} />
      <main className="build-panel">
        {step ? (
          <StepParts step={step} mostKinds={steps.mostKinds} />
        ) : at === COVER ? (
          <Cover build={build} heading={heading} />
        ) : (
          <Finished build={build} heading={heading} onAgain={() => go(1)} />
        )}
      </main>
      <nav className="build-nav" aria-label="Steps">
        {at !== COVER ? (
          <button type="button" className="btn btn-outline" onClick={() => go(at - 1)}>
            <Icon name="chevronLeft" size={22} /> Back
          </button>
        ) : (
          goesOn && (
            <button type="button" className="btn btn-outline" onClick={() => go(1)}>
              Start again
            </button>
          )
        )}
        {/* one button from the cover to the last step, so the keyboard stays on it; none at the end, where a tap too many would land on it */}
        {at !== finished && (
          <button key="next" type="button" className="btn btn-primary" onClick={() => (at === COVER ? begin() : go(at + 1))}>
            {at === COVER ? (goesOn ? `Go on from step ${leftAt}` : 'Start building') : at === steps.count ? 'Finish' : 'Next'}
            {at !== COVER && <Icon name="chevronRight" size={22} />}
          </button>
        )}
      </nav>
    </div>
  );
}

/** Why a link cannot be built along with, and what to do about it. */
function Problem({ error, onRetry }: { readonly error: string; readonly onRetry: (() => void) | null }) {
  return (
    <main className="build-problem">
      <BrandMark />
      <h1>This model could not be opened</h1>
      <p className="lede" role="alert">
        {error}
      </p>
      <div className="build-actions">
        {onRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            Try again
          </button>
        )}
        <a className="btn btn-outline" href={`${window.location.pathname}${window.location.search}`}>
          Go to BrickBench
        </a>
      </div>
    </main>
  );
}

/** The build-along page: the model a link carries, to build with real bricks one step at a time. */
export function BuildAlong({ fragment }: { readonly fragment: string }) {
  const [opened, setOpened] = useState<OpenedBuild | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let wanted = true;
    void openBuild(fragment).then((next) => {
      if (wanted) setOpened(next);
    });
    return () => {
      wanted = false;
    };
  }, [fragment, tries]);

  if (!opened) return <p className="boot-note">Loading the model…</p>;
  if (opened.ok) return <Builder build={opened.build} />;
  const again = (): void => {
    setOpened(null);
    setTries((n) => n + 1);
  };
  return <Problem error={opened.error} onRetry={opened.retry ? again : null} />;
}
