/**
 * The single constants module (spec §4, CLAUDE.md conventions).
 * Every number the geometry uses comes from here. Settings can override any
 * field by passing a different LaneConfig; geometry never reads globals.
 * `null` means "not given yet": the engine reports a named gap instead of guessing.
 */

export interface LaneConfig {
  /** Inches per board: 41.5 in / 39 boards. */
  readonly boardWidthIn: number;
  readonly inchesPerFoot: number;
  /** Handed x of the ball-side and far lane edges. On-lane is edge-inclusive. */
  readonly ballSideEdgeX: number;
  readonly farEdgeX: number;
  /** x_abs = mirrorSum − x for lefties. */
  readonly mirrorSum: number;
  readonly gutterWidthIn: number;
  /** Capping/divider to the adjacent lane. Unset until measured (decision F). */
  readonly cappingWidthIn: number | null;
  readonly arrowBoards: readonly number[];
  /** Per-arrow distance in ft, same order as arrowBoards (they form a V). */
  readonly arrowDistanceFt: readonly number[];
  readonly headpinX: number;
  readonly headpinY: number;
  readonly pinSpacingIn: number;
  readonly pinDiameterIn: number;
  /** User-supplied (decision G): base = center ± 1 board. */
  readonly pinBaseHalfWidthBoards: number;
  /** User-supplied (decision G): a pin "owns" center ± 3 boards. Labels only. */
  readonly pinZoneHalfWidthBoards: number;
  /** End of the pin deck in ft. Unset until measured (decision G). */
  readonly pinDeckEndY: number | null;
  /** Default focal y for a deck board or off-lane focal with no named object (spec §5). */
  readonly defaultFocalY: number;
  /** Laydown point y (spec §2: y ≈ 0). */
  readonly laydownY: number;
  readonly kegel: {
    /** Exit board = PL − exitOffsetFt (spec §3 step 2). */
    readonly exitOffsetFt: number;
    /** Slide = laydown + slideInsideBoards, laydown = exit board (spec §3 step 5, decision B). */
    readonly slideInsideBoards: number;
  };
  /** Slide/start warnings when outside [min, max] (spec §5). */
  readonly approachMinBoard: number;
  readonly approachMaxBoard: number;
  /** Two y values closer than this are "the same y" (decision N). */
  readonly sameYEpsilonFt: number;
  /**
   * Numeric-safety bound, not a bowling fact: inputs beyond ±this are rejected,
   * so no computation can overflow to Infinity (rule 6).
   */
  readonly maxAbsInput: number;
  readonly display: {
    readonly boardStep: number;
    readonly deltaStep: number;
    readonly angleStepDeg: number;
    readonly decimals: number;
    /** Guards half-way ties against floating-point error, e.g. 0.25 / 0.1. */
    readonly tieEpsilon: number;
  };
  /** Generator default slide positions (spec §7). */
  readonly generatorDefaultSlides: readonly number[];
  /** Compare-angles laydown moves (spec §7: ±5 boards). */
  readonly compareDeltas: readonly number[];
}

export const DEFAULT_CONFIG: LaneConfig = {
  boardWidthIn: 41.5 / 39,
  inchesPerFoot: 12,
  ballSideEdgeX: 0.5,
  farEdgeX: 39.5,
  mirrorSum: 40,
  gutterWidthIn: 9.25,
  cappingWidthIn: null,
  arrowBoards: [5, 10, 15, 20, 25, 30, 35],
  arrowDistanceFt: [15, 15, 15, 15, 15, 15, 15],
  headpinX: 20,
  headpinY: 60,
  pinSpacingIn: 12,
  pinDiameterIn: 4.766,
  pinBaseHalfWidthBoards: 1,
  pinZoneHalfWidthBoards: 3,
  pinDeckEndY: null,
  defaultFocalY: 60,
  laydownY: 0,
  kegel: { exitOffsetFt: 31, slideInsideBoards: 6 },
  approachMinBoard: 1,
  approachMaxBoard: 39,
  sameYEpsilonFt: 1e-6,
  maxAbsInput: 1e9,
  display: { boardStep: 0.5, deltaStep: 0.1, angleStepDeg: 0.1, decimals: 1, tieEpsilon: 1e-9 },
  generatorDefaultSlides: [25, 30, 35, 40],
  compareDeltas: [-5, 5],
};

/** Inches → boards. */
export function inchesToBoards(inches: number, cfg: LaneConfig): number {
  return inches / cfg.boardWidthIn;
}
