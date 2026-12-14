/**
 * Calculator state. The reducer only stores inputs; every number shown is
 * computed by src/geometry in `computeCalc` (CLAUDE.md rule 2).
 */
import {
  arrowDistance,
  feetChain,
  kegelCanonical,
  laydownFromSlide,
  nearestPinPart,
  pinRowY,
  solve,
  type FeetChain,
  type FocalSpec,
  type Hand,
  type KegelCanonical,
  type LaneConfig,
  type LockState,
  type PinNumber,
  type PinPart,
  type PointId,
  type Result,
  type SolveResult,
} from '../../geometry/index';

export type Mode = 'extended' | 'kegel';

/** Anything the lane can drag or assign a board to. */
export type MarkerId = PointId | 'slide';

export interface CalcState {
  readonly mode: Mode;
  readonly hand: Hand;
  readonly patternLength: number | null;
  readonly visualTargetY: number;
  readonly focal: FocalSpec;
  readonly points: Readonly<Record<PointId, LockState>>;
  readonly primary: readonly [PointId, PointId] | null;
  /** Session-only until the Phase 4 profile (decision AB). */
  readonly laydownOffset: number | null;
  readonly drift: number | null;
  readonly kegelFocal: { readonly pin: PinNumber; readonly part: PinPart };
  readonly trueScale: boolean;
  /** True while the opening example is untouched (decision AA). */
  readonly isExample: boolean;
  /** The point a tapped board goes to (spec §6). */
  readonly activePoint: MarkerId;
}

const UNLOCKED: LockState = { locked: false, x: null };

/** Decision AA: open on golden test T3, labeled "example line". */
export const INITIAL_STATE: CalcState = {
  mode: 'extended',
  hand: 'right',
  patternLength: 40,
  visualTargetY: 15,
  focal: { kind: 'offLane' },
  points: {
    laydown: UNLOCKED,
    visualTarget: { locked: true, x: 25 },
    exit: { locked: true, x: 9 },
    focal: UNLOCKED,
  },
  primary: null,
  laydownOffset: null,
  drift: null,
  kegelFocal: { pin: 3, part: 'outsideEdge' },
  trueScale: false,
  isExample: true,
  activePoint: 'visualTarget',
};

/** Interaction steps for drags (view choices, not bowling facts). */
export interface DragSteps {
  readonly boardStep: number;
  readonly distanceStepFt: number;
  readonly distanceMarginFt: number;
}

export type CalcAction =
  | { type: 'setMode'; mode: Mode }
  | { type: 'setHand'; hand: Hand }
  | { type: 'setPatternLength'; value: number | null }
  | { type: 'setVisualTargetY'; value: number }
  /** Sets the distance from the arrow on that board (per-arrow picker). */
  | { type: 'pickArrow'; board: number; cfg: LaneConfig }
  | { type: 'setFocal'; focal: FocalSpec }
  | { type: 'setPointX'; id: PointId; x: number | null }
  /** Locking keeps the point where it is: pass its current solved x. */
  | { type: 'toggleLock'; id: PointId; currentX: number | null }
  | { type: 'setPrimary'; primary: readonly [PointId, PointId] | null }
  | { type: 'setLaydownOffset'; value: number | null }
  | { type: 'setDrift'; value: number | null }
  | { type: 'setKegelFocal'; pin: PinNumber; part: PinPart }
  | { type: 'setTrueScale'; value: boolean }
  | { type: 'setActive'; id: MarkerId }
  /** A marker dragged to handed (x, y): applies decisions L, Y, Z and M. */
  | { type: 'dragPoint'; id: MarkerId; x: number; y: number; cfg: LaneConfig; steps: DragSteps }
  /** A tapped board, given to the active point (spec §6). */
  | { type: 'assignBoard'; board: number; cfg: LaneConfig }
  /** Decision AF: load a generator row into the calculator. */
  | { type: 'useLine'; laydown: number; exit: number; focal: FocalSpec }
  | { type: 'reset' };

function touched(state: CalcState, patch: Partial<CalcState>): CalcState {
  return { ...state, ...patch, isExample: false };
}

export function calcReducer(state: CalcState, action: CalcAction): CalcState {
  switch (action.type) {
    case 'setMode':
      return touched(state, { mode: action.mode });
    case 'setHand':
      return touched(state, { hand: action.hand });
    case 'setPatternLength':
      return touched(state, { patternLength: action.value });
    case 'setVisualTargetY':
      return touched(state, { visualTargetY: action.value });
    case 'pickArrow': {
      const y = arrowDistance(action.board, action.cfg);
      if (y === null) return state;
      return touched(state, { visualTargetY: y });
    }
    case 'setFocal':
      return touched(state, { focal: action.focal });
    case 'setPointX':
      return touched(state, { points: { ...state.points, [action.id]: { locked: true, x: action.x } } });
    case 'toggleLock': {
      const p = state.points[action.id];
      const next: LockState = p.locked ? { locked: false, x: null } : { locked: true, x: action.currentX };
      const points = { ...state.points, [action.id]: next };
      // A primary pair that is no longer fully locked is dropped (default order applies).
      const primary = state.primary && state.primary.every((id) => points[id].locked) ? state.primary : null;
      return touched(state, { points, primary });
    }
    case 'setPrimary':
      return touched(state, { primary: action.primary });
    case 'setLaydownOffset':
      return touched(state, { laydownOffset: action.value });
    case 'setDrift':
      return touched(state, { drift: action.value });
    case 'setKegelFocal':
      return touched(state, { kegelFocal: { pin: action.pin, part: action.part } });
    case 'setTrueScale':
      // A view toggle: it doesn't change the line, so the example label stays.
      return { ...state, trueScale: action.value };
    case 'setActive':
      return { ...state, activePoint: action.id };
    case 'dragPoint':
      return dragPoint(state, action.id, action.x, action.y, action.cfg, action.steps);
    case 'assignBoard':
      return placeBoard(state, state.activePoint, action.board, action.cfg);
    case 'useLine':
      return touched(state, {
        mode: 'extended',
        focal: action.focal,
        primary: null,
        points: {
          laydown: { locked: true, x: action.laydown },
          visualTarget: UNLOCKED,
          exit: { locked: true, x: action.exit },
          focal: UNLOCKED,
        },
      });
    case 'reset':
      return INITIAL_STATE;
  }
}

/** The focal the current mode uses: Kegel mode always aims at a pin part. */
export function activeFocal(state: CalcState): FocalSpec {
  return state.mode === 'kegel' ? { kind: 'pinPart', pin: state.kegelFocal.pin, part: state.kegelFocal.part } : state.focal;
}

function snap(v: number, step: number): number {
  return Math.round(v / step) * step;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Put a point on a board. Locks it there (decision L), snaps a pin-part focal
 * to the nearest pin part (decision Z), and turns a slide into a laydown
 * through the offset (decision M; no-op without an offset).
 */
function placeBoard(state: CalcState, id: MarkerId, x: number, cfg: LaneConfig): CalcState {
  if (!Number.isFinite(x)) return state;
  const focalPin = state.mode === 'kegel' ? state.kegelFocal : state.focal.kind === 'pinPart' ? state.focal : null;
  if (id === 'focal' && focalPin) {
    const np = nearestPinPart(x, pinRowY(focalPin.pin, cfg), state.hand, cfg);
    if (!np) return state;
    if (state.mode === 'kegel') return touched(state, { kegelFocal: np });
    return touched(state, { focal: { kind: 'pinPart', ...np }, points: { ...state.points, focal: { locked: true, x: null } } });
  }
  // Kegel mode derives the other points from its rules.
  if (state.mode === 'kegel') return state;
  if (id === 'slide') {
    const d = laydownFromSlide(x, state.laydownOffset);
    if (d.status !== 'ok') return state;
    return touched(state, { points: { ...state.points, laydown: { locked: true, x: d.value.value } } });
  }
  return touched(state, { points: { ...state.points, [id]: { locked: true, x } } });
}

/** Spec §5 drag rules with decisions L, Y, Z, M. */
function dragPoint(state: CalcState, id: MarkerId, x: number, y: number, cfg: LaneConfig, steps: DragSteps): CalcState {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return state;
  const pl = state.patternLength;
  const margin = steps.distanceMarginFt;
  const distance = (lo: number, hi: number) => clamp(snap(y, steps.distanceStepFt), lo, hi);

  // An unlocked visual target slides along the line: its distance changes (spec §5).
  const vtUnlocked = state.mode === 'kegel' || !state.points.visualTarget.locked;
  if (id === 'visualTarget' && vtUnlocked) {
    const hi = pl !== null && Number.isFinite(pl) ? pl - margin : Number.POSITIVE_INFINITY;
    return touched(state, { visualTargetY: distance(margin, hi) });
  }
  // An unlocked deck or off-lane focal slides along the line too.
  if (id === 'focal' && state.mode === 'extended' && !state.points.focal.locked && state.focal.kind !== 'pinPart') {
    const exitY = pl !== null && Number.isFinite(pl) ? pl : 0;
    if (state.focal.kind === 'deckBoard') {
      const focal = { kind: 'deckBoard' as const, y: distance(cfg.headpinY, cfg.pinDeckEndY ?? Number.POSITIVE_INFINITY) };
      return touched(state, { focal });
    }
    const name = state.focal.reference?.name.trim() || 'Dragged distance (name a real object)';
    return touched(state, { focal: { kind: 'offLane', reference: { name, y: distance(exitY + margin, Number.POSITIVE_INFINITY) } } });
  }
  // Everything else moves sideways only (decision Y) and is locked where it lands (decision L).
  return placeBoard(state, id, snap(x, steps.boardStep), cfg);
}

export type CalcView =
  | {
      readonly mode: 'extended';
      readonly solve: SolveResult;
      /** Feet chain from the solved laydown, when the line is solved. */
      readonly feet: Result<FeetChain> | null;
    }
  | { readonly mode: 'kegel'; readonly kegel: Result<KegelCanonical> };

/** Everything the screen shows, computed by the geometry engine. */
export function computeCalc(state: CalcState, cfg: LaneConfig): CalcView {
  if (state.mode === 'kegel') {
    return {
      mode: 'kegel',
      kegel: kegelCanonical(
        {
          hand: state.hand,
          patternLength: state.patternLength ?? Number.NaN,
          focal: state.kegelFocal,
          visualTargetY: state.visualTargetY,
          drift: state.drift,
        },
        cfg,
      ),
    };
  }
  const result = solve(
    {
      hand: state.hand,
      patternLength: state.patternLength,
      visualTargetY: state.visualTargetY,
      focal: state.focal,
      points: state.points,
      ...(state.primary ? { primary: state.primary } : {}),
    },
    cfg,
  );
  let feet: Result<FeetChain> | null = null;
  if (result.status === 'solved' && result.points.laydown.status === 'ok') {
    feet = feetChain(
      { anchor: { from: 'laydown', laydown: result.points.laydown.x.value }, laydownOffset: state.laydownOffset, drift: state.drift },
      cfg,
    );
  }
  return { mode: 'extended', solve: result, feet };
}
