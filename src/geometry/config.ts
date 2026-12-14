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
  /** Per-arrow distance in ft, same order as arrowBoards (they form a V). Decision U. */
  readonly arrowDistanceFt: readonly number[];
  /** Lane dots past the foul line (decision U). */
  readonly laneDots: { readonly boards: readonly number[]; readonly y: number };
  /** Range finders: boards and the y span each pair covers (decision U). */
  readonly rangeFinders: readonly { readonly boards: readonly number[]; readonly fromY: number; readonly toY: number }[];
  /**
   * Foul-line and approach dots (decision U). Rows are ft behind the foul line
   * (0 = at the foul line); drawn at y = −row, for display only (spec §4).
   */
  readonly approachDots: {
    readonly boards: readonly number[];
    readonly largeBoard: number;
    readonly rowsBehindFoulLineFt: readonly number[];
  };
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
    /** Distances (y) in ft: not in the spec; app choice, Phase 2. */
    readonly feetStep: number;
    readonly decimals: number;
    /** Feet:eyes ratio (decision AE): app choice, Phase 3. */
    readonly ratioStep: number;
    readonly ratioDecimals: number;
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
  arrowDistanceFt: [12, 13, 14, 15, 14, 13, 12],
  laneDots: { boards: [3, 5, 8, 11, 14, 26, 29, 32, 35, 37], y: 7.5 },
  rangeFinders: [
    { boards: [10, 30], fromY: 40, toY: 43 },
    { boards: [15, 25], fromY: 34, toY: 37 },
  ],
  approachDots: { boards: [5, 10, 15, 20, 25, 30, 35], largeBoard: 20, rowsBehindFoulLineFt: [0, 12, 15] },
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
  display: { boardStep: 0.5, deltaStep: 0.1, angleStepDeg: 0.1, feetStep: 0.1, decimals: 1, ratioStep: 0.01, ratioDecimals: 2, tieEpsilon: 1e-9 },
  generatorDefaultSlides: [25, 30, 35, 40],
  compareDeltas: [-5, 5],
};

/** Inches → boards. */
export function inchesToBoards(inches: number, cfg: LaneConfig): number {
  return inches / cfg.boardWidthIn;
}

/** Where each constant comes from, for the assumptions screen (spec §4). */
export type ConstantSource = 'spec' | 'diagram' | 'userSupplied' | 'unset' | 'derived' | 'numericSafety' | 'appChoice';

export interface ConstantInfo {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly source: ConstantSource;
}

function list(values: readonly number[]): string {
  return values.join(', ');
}

/** The active constants, labelled by origin. */
export function describeConstants(cfg: LaneConfig): ConstantInfo[] {
  const arrows = cfg.arrowBoards.map((b, i) => `${b}: ${cfg.arrowDistanceFt[i] ?? '?'} ft`).join(', ');
  return [
    { key: 'boardWidthIn', label: 'Board width', value: `${cfg.boardWidthIn.toFixed(4)} in (41.5 in / 39)`, source: 'spec' },
    { key: 'gutterWidthIn', label: 'Gutter width', value: `${cfg.gutterWidthIn} in (${inchesToBoards(cfg.gutterWidthIn, cfg).toFixed(2)} boards)`, source: 'spec' },
    {
      key: 'cappingWidthIn',
      label: 'Capping to the adjacent lane',
      value: cfg.cappingWidthIn === null ? 'not set' : `${cfg.cappingWidthIn} in`,
      source: cfg.cappingWidthIn === null ? 'unset' : 'userSupplied',
    },
    { key: 'arrows', label: 'Arrow distances', value: arrows, source: 'diagram' },
    { key: 'laneDots', label: 'Lane dots', value: `boards ${list(cfg.laneDots.boards)} at ${cfg.laneDots.y} ft`, source: 'diagram' },
    {
      key: 'rangeFinders',
      label: 'Range finders',
      value: cfg.rangeFinders.map((r) => `boards ${list(r.boards)} from ${r.fromY} to ${r.toY} ft`).join('; '),
      source: 'diagram',
    },
    {
      key: 'approachDots',
      label: 'Foul-line and approach dots',
      value: `boards ${list(cfg.approachDots.boards)}; rows ${list(cfg.approachDots.rowsBehindFoulLineFt)} ft behind the foul line`,
      source: 'diagram',
    },
    { key: 'headpin', label: 'Headpin center', value: `board ${cfg.headpinX}, ${cfg.headpinY} ft`, source: 'spec' },
    { key: 'pinSpacingIn', label: 'Pin spacing', value: `${cfg.pinSpacingIn} in`, source: 'spec' },
    { key: 'pinDiameterIn', label: 'Pin max diameter', value: `${cfg.pinDiameterIn} in`, source: 'spec' },
    { key: 'pinBase', label: 'Pin base', value: `center ± ${cfg.pinBaseHalfWidthBoards} board`, source: 'userSupplied' },
    { key: 'pinZone', label: 'Pin zone (labels only)', value: `center ± ${cfg.pinZoneHalfWidthBoards} boards`, source: 'userSupplied' },
    {
      key: 'pinDeckEndY',
      label: 'End of the pin deck',
      value: cfg.pinDeckEndY === null ? 'not set' : `${cfg.pinDeckEndY} ft`,
      source: cfg.pinDeckEndY === null ? 'unset' : 'userSupplied',
    },
    { key: 'kegelExit', label: 'Kegel exit board', value: `pattern length − ${cfg.kegel.exitOffsetFt}`, source: 'spec' },
    {
      key: 'kegelSlide',
      label: 'Kegel slide (straight up)',
      value: `laydown at the exit board, slide ${cfg.kegel.slideInsideBoards} boards inside it`,
      source: 'userSupplied',
    },
    { key: 'approach', label: 'Approach range for warnings', value: `boards ${cfg.approachMinBoard}–${cfg.approachMaxBoard}`, source: 'spec' },
    { key: 'maxAbsInput', label: 'Largest accepted input', value: `±${cfg.maxAbsInput}`, source: 'numericSafety' },
  ];
}

/** Distance of the arrow on a board, or null if no arrow is there. */
export function arrowDistance(board: number, cfg: LaneConfig): number | null {
  const i = cfg.arrowBoards.indexOf(board);
  return i < 0 ? null : (cfg.arrowDistanceFt[i] ?? null);
}
