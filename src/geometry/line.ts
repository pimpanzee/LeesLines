/** The launch line x(y) = x0 + m·y (spec §5). */

import type { LaneConfig } from './config';
import { invalid, isUsableNumber, issue, nonFiniteIssue, ok, type Result } from './result';
import type { Feet, Line, Pt } from './types';

/** Line through two points. SAME_Y error when |Δy| < sameYEpsilonFt. */
export function lineThrough(a: Pt, b: Pt, cfg: LaneConfig): Result<Line> {
  const bad = [
    ['first point x', a.x],
    ['first point y', a.y],
    ['second point x', b.x],
    ['second point y', b.y],
  ] as const;
  const nonFinite = bad.filter(([, v]) => !isUsableNumber(v, cfg)).map(([name]) => nonFiniteIssue(name));
  if (nonFinite.length > 0) return invalid(nonFinite);
  if (Math.abs(a.y - b.y) < cfg.sameYEpsilonFt) {
    return invalid([issue('error', 'SAME_Y', 'The two points have the same distance (y), so they do not define a line', { data: { y: a.y } })]);
  }
  const m = (b.x - a.x) / (b.y - a.y);
  return ok({ x0: a.x - m * a.y, m });
}

export function xAt(line: Line, y: Feet): number {
  return line.x0 + line.m * y;
}

export interface LaunchAngle {
  /** |m| in boards per foot. */
  readonly boardsPerFt: number;
  /** atan(|m| · boardWidthIn / inchesPerFoot), in degrees. */
  readonly degrees: number;
  /** m with its sign: negative means the line moves toward the ball-side gutter downlane. */
  readonly signedM: number;
}

export function launchAngle(line: Line, cfg: LaneConfig): LaunchAngle {
  const boardsPerFt = Math.abs(line.m);
  const radians = Math.atan((boardsPerFt * cfg.boardWidthIn) / cfg.inchesPerFoot);
  return { boardsPerFt, degrees: (radians * 180) / Math.PI, signedM: line.m };
}
