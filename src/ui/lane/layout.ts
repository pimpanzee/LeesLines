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
  allBoardNumbersMinPx: 24,
  boardNumberEvery: 5,
  /** When zoomed, board numbers stay at least this far inside the view (px); bottom clears the scale badge. */
  numbersInsetTopPx: 14,
  numbersInsetBottomPx: 44,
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
  /** Pinch/wheel zoom limit. */
  maxZoom: 8,
  /** Wheel zoom per notch. */
  wheelZoomStep: 1.15,
  /** A pointer that moves less than this is a tap, not a drag (px). */
  tapSlopPx: 8,
  /** Dragged boards snap to this step (matches the 0.5-board display). */
  dragBoardStep: 0.5,
  /** Dragged distances (unlocked visual target or focal) snap to this step, in ft. */
  dragDistanceStepFt: 0.5,
  /** Keeps a dragged visual target strictly between the foul line and the exit point (ft). */
  dragDistanceMarginFt: 0.5,
} as const;
