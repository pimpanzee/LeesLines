/** The lock model (spec §5 "Locks", decisions H and M). */

import { issue, type Issue } from './result';
import { POINT_NAMES, type Board, type PointId } from './types';

export interface LockState {
  readonly locked: boolean;
  /** The board for a locked point. Ignored for a pin-part focal (the pin sets x). */
  readonly x: Board | null;
}

/** Default primary-pair priority when the user marks none (decision H). */
export const DEFAULT_PRIMARY_ORDER: readonly PointId[] = ['exit', 'visualTarget', 'laydown', 'focal'];

export type PairSelection =
  | { readonly ok: true; readonly pair: readonly [PointId, PointId]; readonly source: 'user' | 'defaultOrder' }
  | { readonly ok: false; readonly issues: readonly Issue[] };

/**
 * Choose the two points the line is built from. Call only with ≥ 2 locked points.
 * A user-marked pair must be two different locked points; otherwise error, no fallback.
 */
export function selectPrimaryPair(locked: readonly PointId[], primary?: readonly [PointId, PointId]): PairSelection {
  if (primary !== undefined) {
    const [a, b] = primary;
    const problems: Issue[] = [];
    if (a === b) {
      problems.push(issue('error', 'PRIMARY_NOT_LOCKED', 'The two primary points must be different points', { points: [a] }));
    }
    for (const id of new Set([a, b])) {
      if (!locked.includes(id)) {
        problems.push(
          issue('error', 'PRIMARY_NOT_LOCKED', `The ${POINT_NAMES[id]} is marked primary but is not locked`, { points: [id] }),
        );
      }
    }
    if (problems.length > 0) return { ok: false, issues: problems };
    return { ok: true, pair: [a, b], source: 'user' };
  }
  const ordered = DEFAULT_PRIMARY_ORDER.filter((id) => locked.includes(id));
  const [a, b] = ordered;
  if (a === undefined || b === undefined) {
    return { ok: false, issues: [issue('error', 'PRIMARY_NOT_LOCKED', 'Two locked points are needed to build the line')] };
  }
  return { ok: true, pair: [a, b], source: 'defaultOrder' };
}

/** Signed residual of a locked point that is not in the primary pair: locked x − line x. */
export interface Residual {
  readonly id: PointId;
  readonly lockedX: Board;
  readonly lineX: Board;
  readonly signed: Board;
}

export function residual(id: PointId, lockedX: Board, lineX: Board): Residual {
  return { id, lockedX, lineX, signed: lockedX - lineX };
}
