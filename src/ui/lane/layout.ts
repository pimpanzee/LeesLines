/**
 * View-only layout constants for the lane drawing. These are drawing choices,
 * not bowling facts: lane facts live in src/geometry/config.ts.
 */
export const LAYOUT = {
  /** Feet of approach shown behind the deepest approach-dot row. */
  approachMarginFt: 1,
  /** Feet shown past the last pin row. */
  deckMarginFt: 1.5,
  /** Boards shown past each gutter, so off-lane focal points have room. */
  beyondGutterBoards: 6,
  /** Extra boards kept around any marker outside the default view. */
  markerMarginBoards: 2,
  markerRadiusPx: 8,
  /** Minimum touch target (spec §6). */
  touchTargetPx: 44,
  /** Show every board number once a board is at least this wide on screen; otherwise every 5th. */
  allBoardNumbersMinPx: 14,
  boardNumberEvery: 5,
  /** Pins are drawn as ellipses: height = width × this, capped so rows don't overlap. */
  pinAspect: 0.6,
  /** Max pin height as a share of the on-screen row spacing. */
  pinRowShare: 0.45,
  /** Slide marker is drawn this far behind the foul line (display only, spec §4). */
  slideDisplayY: -1.5,
  dotRadiusPx: 1.6,
  largeDotRadiusPx: 2.6,
  /** Arrow glyph length in feet. */
  arrowLengthFt: 1.2,
  rangeFinderWidthBoards: 0.6,
} as const;
