import type { ReactNode } from 'react';
import { getColor } from '../../core/colors';
import { LEAN_DEGREES } from '../../core/placement/connect';
import { useEditor } from '../../state/editorStore';
import type { Tool } from '../../state/types';

const HINTS: Readonly<Record<Tool, ReactNode>> = {
  build: (
    <>
      Click to place · <kbd>R</kbd> rotate · <kbd>Alt</kbd>-click picks up a brick · <kbd>Esc</kbd> stop building
    </>
  ),
  select: (
    <>
      Click or drag a box to select · drag bricks to move · arrows nudge · <kbd>Del</kbd> deletes
    </>
  ),
  paint: <>Click bricks to paint them</>,
  erase: <>Click bricks to remove them</>,
};

function Hint() {
  const tool = useEditor((s) => s.tool);
  const isPasting = useEditor((s) => s.pastePayload !== null);
  const isBlocked = useEditor((s) => s.placementValid === false);
  const choice = useEditor((s) => s.plugChoice);
  const depth = useEditor((s) => s.depthChoice);
  const lean = useEditor((s) => s.leanChoice);
  const side = useEditor((s) => s.sideChoice);
  const colorName = useEditor((s) => getColor(s.activeColorId)?.name ?? '');

  // where the part being built, pasted or dragged could plug in more than one way, C steps through them
  const another =
    choice && choice.of > 1 ? (
      <>
        {' '}
        · <kbd>C</kbd> by another connection ({choice.at + 1} of {choice.of})
      </>
    ) : null;
  // where it is an axle that could go further into a hole, or less far, D steps through the places it could go to
  const further =
    depth && depth.of > 1 ? (
      <>
        {' '}
        · <kbd>D</kbd> further in ({depth.at + 1} of {depth.of})
      </>
    ) : null;
  // on a ball joint, T leans it toward one side of itself and Y toward the other, a step further, round to straight out of the socket
  const leaning = lean ? (
    <>
      {' '}
      · <kbd>T</kbd> lean ({lean.at * LEAN_DEGREES}°) · <kbd>Y</kbd> to the side ({(side?.at ?? 0) * LEAN_DEGREES}°)
    </>
  ) : null;
  const choices = (
    <>
      {another}
      {further}
      {leaning}
    </>
  );
  const plugs = Boolean(another || further || leaning);
  if (isBlocked) {
    return <span className="status-hint is-blocked">No room here: the part would overlap another brick.{choices}</span>;
  }
  if (tool === 'build' && !isPasting && plugs) {
    return (
      <span className="status-hint">
        Click to plug in · <kbd>R</kbd> rotate{choices} · <kbd>Esc</kbd> stop building
      </span>
    );
  }
  if (isPasting) {
    return (
      <span className="status-hint">
        Click to {plugs ? 'plug in' : 'place'} the copy · <kbd>R</kbd> rotate{choices} · <kbd>Esc</kbd> cancel
      </span>
    );
  }
  // bricks being dragged that plug in where they are: only then has the select tool ways to choose from
  if (tool === 'select' && plugs) {
    return (
      <span className="status-hint">
        Release to plug in · <kbd>R</kbd> rotate{choices} · <kbd>Esc</kbd> cancel
      </span>
    );
  }
  if (tool === 'paint') return <span className="status-hint">Click bricks to paint them {colorName}</span>;
  return <span className="status-hint">{HINTS[tool]}</span>;
}

/** A coordinate as the status bar shows it: to a thousandth, enough for an LDraw unit, without a loose part's rounding noise. */
function shown(value: number): string {
  return String(Math.round(value * 1000) / 1000 + 0);
}

export function StatusBar() {
  const cursor = useEditor((s) => s.cursor);
  const count = useEditor((s) => s.history.present.bricks.size);
  const selected = useEditor((s) => s.selection.size);

  return (
    <footer className="statusbar">
      <Hint />
      <span className="status-coords" aria-label="Cursor position">
        {cursor ? (
          <>
            <span>X</span>
            {shown(cursor.x)} <span>Y</span>
            {shown(cursor.y)} <span>Z</span>
            {shown(cursor.z)}
          </>
        ) : (
          '—'
        )}
      </span>
      <span className="status-counts" data-testid="status-counts">
        {count} brick{count === 1 ? '' : 's'}
        {selected > 0 ? ` · ${selected} selected` : ''}
      </span>
    </footer>
  );
}
