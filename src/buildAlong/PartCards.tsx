import type { PartsListRow } from '../core/io/partsList';
import { cssVars } from '../ui/platform';
import { useThumbnail } from '../ui/thumbnails';

function PartCard({ row }: { readonly row: PartsListRow }) {
  const picture = useThumbnail(row.partId, row.colorId);
  return (
    <li className="part-card">
      <span className="part-card-picture">{picture && <img src={picture} alt="" draggable={false} />}</span>
      <span className="part-card-text">
        <strong>{row.quantity}×</strong>
        <span className="part-card-name">{row.partName}</span>
        <span className="part-card-colour">
          <span className="part-card-dot" style={cssVars({ '--c': row.colorHex })} />
          {row.colorName}
        </span>
      </span>
    </li>
  );
}

/** Parts to find, each with its picture, how many of it, and its name and colour. */
export function PartCards({ rows, label }: { readonly rows: readonly PartsListRow[]; readonly label: string }) {
  return (
    <ul className="part-cards" aria-label={label}>
      {rows.map((row) => (
        <PartCard key={`${row.partId}|${row.colorId}`} row={row} />
      ))}
    </ul>
  );
}

/** Room for a list of this many kinds of part, with nothing in it. */
export function PartCardsRoom({ kinds }: { readonly kinds: number }) {
  return (
    <ul className="part-cards part-cards-room" aria-hidden="true">
      {Array.from({ length: kinds }, (_, i) => (
        <li key={i} className="part-card" />
      ))}
    </ul>
  );
}
