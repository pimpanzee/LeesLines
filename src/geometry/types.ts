/** Core geometry types. All x values are handed boards (spec §4). */

export type Hand = 'right' | 'left';
/** Handed x in boards: board 1 = ball-side gutter. Continuous, never clamped. */
export type Board = number;
/** Distance downlane in feet; foul line = 0. */
export type Feet = number;

export type PointId = 'laydown' | 'visualTarget' | 'exit' | 'focal';
export const POINT_IDS: readonly PointId[] = ['laydown', 'visualTarget', 'exit', 'focal'];

export const POINT_NAMES: Readonly<Record<PointId, string>> = {
  laydown: 'laydown point',
  visualTarget: 'visual target',
  exit: 'exit point',
  focal: 'focal point',
};

export interface Pt {
  readonly x: Board;
  readonly y: Feet;
}

/** x(y) = x0 + m·y, m in boards per foot (spec §5). */
export interface Line {
  readonly x0: Board;
  readonly m: number;
}

export type Side = 'ballSide' | 'farSide';

export type Location =
  | { readonly zone: 'lane' }
  | {
      readonly zone: 'gutter' | 'capping' | 'adjacentLane';
      readonly side: Side;
      /** Boards past the lane edge (0.5 or 39.5), decision D. */
      readonly pastEdge: Board;
    }
  | {
      readonly zone: 'beyondGutter';
      readonly side: Side;
      readonly pastEdge: Board;
      readonly missing: 'cappingWidth';
    };
