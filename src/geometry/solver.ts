/**
 * The solver (spec §5). Builds the launch line from exactly two locked points
 * with distinct y, evaluates every other point on it, labels locations, and
 * reports residuals for extra locked points. Total: never throws.
 */

import type { LaneConfig } from './config';
import { locate, locationLabel, offLaneMessage, toAbsolute } from './coords';
import { displayDelta } from './display';
import { resolveFocal, type FocalSpec, type ResolvedFocal } from './focal';
import { launchAngle, lineThrough, xAt, type LaunchAngle } from './line';
import { residual, selectPrimaryPair, type LockState, type Residual } from './locks';
import { pinZoneAt, type PinZone } from './pins';
import {
  isUsableNumber,
  issue,
  missingMessage,
  nonFiniteIssue,
  traced,
  type Assumption,
  type Issue,
  type MissingKey,
  type Provenance,
  type Traced,
} from './result';
import { POINT_IDS, POINT_NAMES, type Board, type Feet, type Hand, type Line, type Location, type PointId } from './types';

export interface SolveInput {
  readonly hand: Hand;
  /** Exit point y. null = not given: the exit point is then a named gap. */
  readonly patternLength: Feet | null;
  /** Visual target distance (y). */
  readonly visualTargetY: Feet;
  readonly focal: FocalSpec;
  readonly points: Readonly<Record<PointId, LockState>>;
  /** Primary pair when more than two points are locked. Default order otherwise. */
  readonly primary?: readonly [PointId, PointId];
}

export type PointRole = 'primary' | 'locked' | 'computed';

export interface SolvedPoint {
  readonly status: 'ok';
  readonly id: PointId;
  /** Handed x. For a locked non-primary point this is the line's x; see residuals. */
  readonly x: Traced;
  readonly y: Traced;
  readonly xAbs: number;
  readonly role: PointRole;
  readonly location: Location;
  readonly locationLabel: string;
}

export interface MissingPoint {
  readonly status: 'missing';
  readonly id: PointId;
  readonly missing: MissingKey;
  readonly message: string;
}

export type PointOutput = SolvedPoint | MissingPoint;

export interface Solved {
  readonly status: 'solved';
  readonly line: Line;
  readonly angle: LaunchAngle;
  readonly primary: readonly [PointId, PointId];
  readonly points: Readonly<Record<PointId, PointOutput>>;
  readonly residuals: readonly Residual[];
  readonly focal: ResolvedFocal & { readonly pinZone: PinZone | null };
  readonly issues: readonly Issue[];
  readonly assumptions: readonly Assumption[];
}

export type SolveResult =
  | Solved
  | {
      readonly status: 'underLocked';
      readonly locked: readonly PointId[];
      readonly needed: number;
      readonly message: string;
      readonly issues: readonly Issue[];
    }
  | { readonly status: 'invalid'; readonly issues: readonly Issue[] }
  | {
      readonly status: 'missing';
      readonly missing: readonly MissingKey[];
      readonly message: string;
      readonly issues: readonly Issue[];
    };

/** Points needed to define one straight line. */
const POINTS_PER_LINE = 2;

const Y_SOURCE_PROVENANCE: Readonly<Record<ResolvedFocal['ySource'], Provenance>> = {
  pinRow: 'derived',
  user: 'user',
  assumed: 'assumed',
};

export function solve(input: SolveInput, cfg: LaneConfig): SolveResult {
  const errors: Issue[] = [];
  const notes: Issue[] = [];
  const missing: MissingKey[] = [];

  if (input.hand !== 'right' && input.hand !== 'left') {
    errors.push(issue('error', 'INVALID_INPUT', 'Hand must be right or left'));
  }
  const hand: Hand = input.hand === 'left' ? 'left' : 'right';

  // Visual target distance.
  const vtY = input.visualTargetY;
  let vtYOk = false;
  if (!isUsableNumber(vtY, cfg)) errors.push(nonFiniteIssue('visual target distance', ['visualTarget']));
  else if (vtY <= cfg.laydownY) {
    errors.push(
      issue('error', 'VT_NOT_PAST_FOUL_LINE', 'The visual target must be past the foul line (distance > 0)', {
        points: ['visualTarget'],
        data: { y: vtY },
      }),
    );
  } else vtYOk = true;

  // Pattern length = exit point y.
  const pl = input.patternLength;
  let plOk = false;
  if (pl !== null) {
    if (!isUsableNumber(pl, cfg)) errors.push(nonFiniteIssue('pattern length', ['exit']));
    else if (pl <= cfg.laydownY) {
      errors.push(issue('error', 'INVALID_INPUT', 'Pattern length must be greater than 0', { points: ['exit'], data: { patternLength: pl } }));
    } else plOk = true;
  }
  if (vtYOk && plOk && pl !== null && pl <= vtY) {
    errors.push(
      issue('error', 'EXIT_NOT_BEYOND_VT', "The exit point's distance must be greater than the visual target's", {
        points: ['exit', 'visualTarget'],
        data: { exitY: pl, visualTargetY: vtY },
      }),
    );
  }

  // Focal point type → y.
  const focalRes = resolveFocal(input.focal, hand, cfg);
  let focal: ResolvedFocal | null = null;
  if (focalRes.ok) {
    focal = focalRes.value;
    notes.push(...focalRes.issues);
  } else errors.push(...focalRes.issues);

  const ys: Record<PointId, number | null> = {
    laydown: cfg.laydownY,
    visualTarget: vtYOk ? vtY : null,
    exit: plOk ? pl : null,
    focal: focal ? focal.y : null,
  };

  // Locked points and their boards.
  const locked = POINT_IDS.filter((id) => input.points[id]?.locked === true);
  const lockedX: Partial<Record<PointId, number>> = {};
  for (const id of locked) {
    const x = id === 'focal' && focal?.pinX != null ? focal.pinX : (input.points[id]?.x ?? null);
    if (x === null) {
      errors.push(issue('error', 'LOCKED_POINT_HAS_NO_BOARD', `The ${POINT_NAMES[id]} is locked but has no board`, { points: [id] }));
    } else if (!isUsableNumber(x, cfg)) {
      errors.push(nonFiniteIssue(`${POINT_NAMES[id]} board`, [id]));
    } else lockedX[id] = x;
  }
  if (locked.includes('exit') && pl === null) missing.push('patternLength');

  // Primary pair and its y check (reported alongside any other errors).
  let pair: readonly [PointId, PointId] | null = null;
  let pairSource: 'user' | 'defaultOrder' = 'defaultOrder';
  if (locked.length >= POINTS_PER_LINE) {
    const sel = selectPrimaryPair(locked, input.primary);
    if (!sel.ok) errors.push(...sel.issues);
    else {
      pair = sel.pair;
      pairSource = sel.source;
      const [a, b] = sel.pair;
      const ya = ys[a];
      const yb = ys[b];
      if (ya !== null && yb !== null && Math.abs(ya - yb) < cfg.sameYEpsilonFt) {
        errors.push(
          issue(
            'error',
            'SAME_Y',
            `The ${POINT_NAMES[a]} and the ${POINT_NAMES[b]} are at the same distance (y), so they do not define a line`,
            { points: [a, b], data: { y: ya } },
          ),
        );
      }
    }
  }

  if (errors.length > 0) return { status: 'invalid', issues: [...errors, ...notes] };
  if (missing.length > 0) return { status: 'missing', missing, message: missingMessage(missing), issues: notes };
  if (locked.length < POINTS_PER_LINE || pair === null || focal === null) {
    const needed = POINTS_PER_LINE - locked.length;
    const message =
      needed === 1
        ? 'Needs one more locked point'
        : `Needs ${needed} more locked points`;
    return { status: 'underLocked', locked, needed, message, issues: notes };
  }

  const [a, b] = pair;
  const xa = lockedX[a];
  const xb = lockedX[b];
  const ya = ys[a];
  const yb = ys[b];
  if (xa === undefined || xb === undefined || ya === null || yb === null) {
    // Unreachable: every locked point has a finite x and y by here. Kept for totality.
    return { status: 'invalid', issues: [issue('error', 'INVALID_INPUT', 'The primary points are incomplete'), ...notes] };
  }
  const lineRes = lineThrough({ x: xa, y: ya }, { x: xb, y: yb }, cfg);
  if (!lineRes.ok) return { status: 'invalid', issues: [...lineRes.issues, ...notes] };
  const line = lineRes.value;

  const yTraced: Record<PointId, (y: number) => Traced> = {
    laydown: (y) => traced(y, 'config', 'laydown point y (foul line)'),
    visualTarget: (y) => traced(y, 'user', 'visual target distance'),
    exit: (y) => traced(y, 'user', 'pattern length'),
    focal: (y) => traced(y, Y_SOURCE_PROVENANCE[focal.ySource], `focal y (${focal.label})`),
  };

  const points = {} as Record<PointId, PointOutput>;
  const residuals: Residual[] = [];
  for (const id of POINT_IDS) {
    const y = ys[id];
    if (y === null) {
      // Only the exit point can get here: pattern length not given.
      points[id] = { status: 'missing', id, missing: 'patternLength', message: missingMessage(['patternLength']) };
      continue;
    }
    const lineX = xAt(line, y);
    const isPrimary = id === a || id === b;
    const lx = lockedX[id];
    const role: PointRole = isPrimary ? 'primary' : lx !== undefined ? 'locked' : 'computed';
    let x: Traced;
    if (isPrimary && lx !== undefined) {
      const pinNote = id === 'focal' && focal.pinX !== null ? `${focal.label} (pin geometry)` : `locked ${POINT_NAMES[id]}`;
      x = traced(lx, id === 'focal' && focal.pinX !== null ? 'derived' : 'user', pinNote);
    } else {
      x = traced(lineX, 'derived', 'x0 + m·y', { x0: line.x0, m: line.m, y });
      if (lx !== undefined) residuals.push(residual(id, lx, lineX));
    }
    const location = locate(x.value, cfg);
    points[id] = {
      status: 'ok',
      id,
      x,
      y: yTraced[id](y),
      xAbs: toAbsolute(x.value, hand, cfg),
      role,
      location,
      locationLabel: locationLabel(location),
    };
  }

  const issues: Issue[] = [...notes];
  const focalOut = points.focal;
  if (focalOut.status === 'ok') {
    if (focalOut.location.zone !== 'lane') {
      const shown = displayDelta(focalOut.location.pastEdge, cfg).shown;
      issues.push(
        issue('info', 'POINT_OFF_LANE', `Focal point is ${offLaneMessage(focalOut.location, shown)}`, {
          points: ['focal'],
          data: { x: focalOut.x.value, pastEdge: focalOut.location.pastEdge },
        }),
      );
    }
    const exitY = ys.exit;
    if (exitY !== null && focalOut.y.value <= exitY) {
      issues.push(
        issue('warning', 'FOCAL_NOT_BEYOND_EXIT', 'The focal point is not past the exit point', {
          points: ['focal', 'exit'],
          data: { focalY: focalOut.y.value, exitY },
        }),
      );
    }
  }

  const focalX = focalOut.status === 'ok' ? focalOut.x.value : null;
  const pinZone = focalX === null ? null : pinZoneAt(focalX, focal.y, hand, cfg);

  const assumptions: Assumption[] = [
    { key: 'boardWidthIn', value: cfg.boardWidthIn, source: 'config', note: 'board width in inches' },
    { key: 'laydownY', value: cfg.laydownY, source: 'config', note: 'laydown point is at the foul line' },
    {
      key: 'focalY',
      value: focal.y,
      source: Y_SOURCE_PROVENANCE[focal.ySource],
      note: focal.ySource === 'assumed' ? 'assumed y, pick a real object for accuracy' : `focal y from ${focal.label}`,
    },
    {
      key: 'primaryPair',
      value: `${POINT_NAMES[a]} + ${POINT_NAMES[b]}`,
      source: pairSource === 'user' ? 'user' : 'config',
      note: pairSource === 'user' ? 'primary pair marked by you' : 'default order: exit, visual target, laydown, focal',
    },
  ];

  return {
    status: 'solved',
    line,
    angle: launchAngle(line, cfg),
    primary: pair,
    points,
    residuals,
    focal: { ...focal, pinZone },
    issues,
    assumptions,
  };
}

/** The handed x of a solved point, or null if the result is not solved or the point is a gap. */
export function pointX(result: SolveResult, id: PointId): Board | null {
  if (result.status !== 'solved') return null;
  const p = result.points[id];
  return p.status === 'ok' ? p.x.value : null;
}
