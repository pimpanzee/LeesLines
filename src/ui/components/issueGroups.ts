import type { Issue } from '../../geometry/index';

const key = (i: Issue) => `${i.severity}|${i.code}|${i.message}`;

/**
 * Messages that every row shares are shown once above the rows; each row keeps
 * only its own. Presentation only: no message is dropped.
 */
export function splitCommonIssues(rows: readonly (readonly Issue[])[]): { common: Issue[]; perRow: Issue[][] } {
  if (rows.length < 2) return { common: [], perRow: rows.map((r) => [...r]) };
  const [first, ...rest] = rows;
  const common = (first ?? []).filter((i) => rest.every((r) => r.some((j) => key(j) === key(i))));
  const commonKeys = new Set(common.map(key));
  return { common, perRow: rows.map((r) => r.filter((i) => !commonKeys.has(key(i)))) };
}
