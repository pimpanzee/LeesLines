/** Text-based number input: keeps what you type, reports a number, null (blank) or NaN (not a number). */
import { useId, useState } from 'react';

interface Props {
  readonly label: string;
  readonly value: number | null;
  readonly onChange: (value: number | null) => void;
  readonly unit?: string;
  readonly placeholder?: string;
  readonly hint?: string;
}

export function parseNumber(text: string): number | null {
  const t = text.trim();
  if (t === '') return null;
  // Number('') is 0 and Number('1e') is NaN; both are handled. NaN reaches geometry as a structured error.
  return Number(t.replace(',', '.'));
}

function same(a: number | null, b: number | null): boolean {
  return a === b || (a !== null && b !== null && Number.isNaN(a) && Number.isNaN(b));
}

export function NumberField({ label, value, onChange, unit, placeholder, hint }: Props) {
  const id = useId();
  const [text, setText] = useState(value === null ? '' : String(value));
  const [lastValue, setLastValue] = useState(value);
  // Follow external changes (e.g. reset) without clobbering what is being typed.
  if (!same(value, lastValue)) {
    setLastValue(value);
    if (!same(parseNumber(text), value)) setText(value === null ? '' : String(value));
  }
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}</span>
      <span className="field-input">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={text}
          placeholder={placeholder}
          onChange={(e) => {
            setText(e.target.value);
            const v = parseNumber(e.target.value);
            setLastValue(v);
            onChange(v);
          }}
        />
        {unit && <span className="field-unit">{unit}</span>}
      </span>
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
