interface Props {
  readonly locked: boolean;
  readonly name: string;
  readonly onToggle: () => void;
}

/** Lock toggle for a targeting point (spec §5, §6). At least 44 px. */
export function LockToggle({ locked, name, onToggle }: Props) {
  return (
    <button
      type="button"
      className={`lock ${locked ? 'lock-on' : 'lock-off'}`}
      aria-pressed={locked}
      aria-label={`${locked ? 'Unlock' : 'Lock'} ${name}`}
      onClick={onToggle}
    >
      <span aria-hidden="true">{locked ? '🔒' : '🔓'}</span>
    </button>
  );
}
