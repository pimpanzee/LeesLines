/** Shared validation checks that produce issues, never exceptions (spec §5). */

import type { LaneConfig } from './config';
import { issue, type Issue } from './result';
import type { Board } from './types';

/** Warning when the laydown offset is ≤ 0 (laydown on the inside of the slide foot). */
export function laydownOffsetIssues(laydownOffset: number): Issue[] {
  if (laydownOffset > 0) return [];
  return [
    issue('warning', 'LAYDOWN_INSIDE_SLIDE', 'Laydown inside slide foot: the laydown offset is 0 or less', {
      points: ['laydown'],
      data: { laydownOffset },
    }),
  ];
}

/** Warning when a slide or starting position is off the approach (< 1 or > 39). */
export function approachIssues(name: 'slide position' | 'starting position', x: Board, cfg: LaneConfig): Issue[] {
  if (x >= cfg.approachMinBoard && x <= cfg.approachMaxBoard) return [];
  return [
    issue(
      'warning',
      'OFF_APPROACH',
      `The ${name} is off the approach (outside boards ${cfg.approachMinBoard}–${cfg.approachMaxBoard})`,
      { data: { [name]: x } },
    ),
  ];
}
