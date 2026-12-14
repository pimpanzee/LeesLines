/** Handed ↔ absolute coordinates and location labels (spec §4, decisions C, D, F). */

import type { LaneConfig } from './config';
import { inchesToBoards } from './config';
import type { Board, Hand, Location, Side } from './types';

/** Handed x → absolute x. Righties: unchanged. Lefties: mirrorSum − x. */
export function toAbsolute(x: Board, hand: Hand, cfg: LaneConfig): number {
  return hand === 'right' ? x : cfg.mirrorSum - x;
}

/** Absolute x → handed x (the mirror is its own inverse). */
export function toHanded(xAbs: number, hand: Hand, cfg: LaneConfig): Board {
  return hand === 'right' ? xAbs : cfg.mirrorSum - xAbs;
}

/** Where a handed x falls. Never clamps; edges count as on the lane. */
export function locate(x: Board, cfg: LaneConfig): Location {
  if (x >= cfg.ballSideEdgeX && x <= cfg.farEdgeX) return { zone: 'lane' };
  const side: Side = x < cfg.ballSideEdgeX ? 'ballSide' : 'farSide';
  const pastEdge = side === 'ballSide' ? cfg.ballSideEdgeX - x : x - cfg.farEdgeX;
  const gutterBoards = inchesToBoards(cfg.gutterWidthIn, cfg);
  if (pastEdge <= gutterBoards) return { zone: 'gutter', side, pastEdge };
  if (cfg.cappingWidthIn === null) return { zone: 'beyondGutter', side, pastEdge, missing: 'cappingWidth' };
  if (pastEdge <= gutterBoards + inchesToBoards(cfg.cappingWidthIn, cfg)) return { zone: 'capping', side, pastEdge };
  return { zone: 'adjacentLane', side, pastEdge };
}

const SIDE_WORDS: Readonly<Record<Side, string>> = { ballSide: 'ball-side', farSide: 'far-side' };

/** Short label, e.g. "on lane", "ball-side gutter". */
export function locationLabel(loc: Location): string {
  switch (loc.zone) {
    case 'lane':
      return 'on lane';
    case 'gutter':
      return `${SIDE_WORDS[loc.side]} gutter`;
    case 'capping':
      return `${SIDE_WORDS[loc.side]} capping`;
    case 'adjacentLane':
      return `adjacent lane (${SIDE_WORDS[loc.side]})`;
    case 'beyondGutter':
      return `beyond the ${SIDE_WORDS[loc.side]} gutter (capping width not set)`;
  }
}

/**
 * Sentence for an off-lane point, e.g. "4.3 boards into the ball-side gutter".
 * `pastEdgeShown` is the display-rounded distance (decision E), passed in so this
 * module needs no display import.
 */
export function offLaneMessage(loc: Location, pastEdgeShown: string): string {
  switch (loc.zone) {
    case 'lane':
      return 'on the lane';
    case 'gutter':
      return `${pastEdgeShown} boards into the ${SIDE_WORDS[loc.side]} gutter`;
    case 'capping':
      return `${pastEdgeShown} boards past the lane edge, on the ${SIDE_WORDS[loc.side]} capping`;
    case 'adjacentLane':
      return `${pastEdgeShown} boards past the lane edge, on the adjacent lane (${SIDE_WORDS[loc.side]})`;
    case 'beyondGutter':
      return `${pastEdgeShown} boards past the lane edge, beyond the ${SIDE_WORDS[loc.side]} gutter (capping width not set)`;
  }
}
