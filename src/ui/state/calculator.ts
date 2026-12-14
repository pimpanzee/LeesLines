/**
 * Calculator state. The reducer only stores inputs; every number shown is
 * computed by src/geometry in `computeCalc` (CLAUDE.md rule 2).
 */
import {
  arrowDistance,
  feetChain,
  kegelCanonical,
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
};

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
    case 'reset':
      return INITIAL_STATE;
  }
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
