import type { Issue } from '../../geometry/index';

const ORDER = { error: 0, warning: 1, info: 2 } as const;
const ICON = { error: '⛔', warning: '⚠️', info: 'ℹ️' } as const;

/** Structured errors, warnings and info from the engine (spec §5 validation). */
export function IssueList({ issues }: { issues: readonly Issue[] }) {
  if (issues.length === 0) return null;
  const sorted = [...issues].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  return (
    <ul className="issues" aria-label="Messages">
      {sorted.map((i, n) => (
        <li key={`${i.code}-${n}`} className={`issue issue-${i.severity}`}>
          <span aria-hidden="true">{ICON[i.severity]}</span> {i.message}
        </li>
      ))}
    </ul>
  );
}
