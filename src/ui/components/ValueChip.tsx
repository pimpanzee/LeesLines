/**
 * A displayed number. Shows the rounded value; a tap reveals the exact value,
 * where it came from, and its inputs (spec §5 display precision, §13).
 */
import { useId, useState } from 'react';
import { formatExact, type DisplayValue, type Provenance, type Traced } from '../../geometry/index';

export const SOURCE_LABELS: Readonly<Record<Provenance, string>> = {
  user: 'your input',
  kegelDefault: 'Kegel default',
  config: 'constant',
  assumed: 'assumed',
  appExtension: 'app extension',
  derived: 'computed',
};

interface Props {
  readonly display: DisplayValue;
  readonly traced?: Traced;
  /** Accessible name, e.g. "Visual target board". */
  readonly name: string;
  readonly size?: 'large' | 'normal';
}

function formatInput(v: number | string): string {
  return typeof v === 'number' ? formatExact(v) : v;
}

export function ValueChip({ display, traced, name, size = 'normal' }: Props) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  return (
    <span className="chip-wrap">
      <button
        type="button"
        className={`chip chip-${size}`}
        aria-expanded={open}
        aria-controls={detailsId}
        aria-label={`${name}: ${display.shown}. Tap for the exact value.`}
        onClick={() => setOpen((o) => !o)}
      >
        {display.shown}
      </button>
      {open && (
        <span id={detailsId} className="chip-details" role="note">
          <span className="chip-exact">
            Exact: <strong>{display.exact === null ? '—' : formatExact(display.exact)}</strong>
          </span>
          {traced && (
            <>
              <span>
                Source: <em>{SOURCE_LABELS[traced.source]}</em>
              </span>
              <span>Formula: {traced.formula}</span>
              {Object.keys(traced.inputs).length > 0 && (
                <span className="chip-inputs">
                  Inputs:{' '}
                  {Object.entries(traced.inputs)
                    .map(([k, v]) => `${k} = ${formatInput(v)}`)
                    .join(', ')}
                </span>
              )}
            </>
          )}
        </span>
      )}
    </span>
  );
}
