/**
 * Compare angles (spec §7, decision R). Hold the exit point fixed and move the
 * laydown (= the slide, while the offset is constant). Works without a laydown
 * offset; absolute slide boards are then named gaps.
 */

import type { LaneConfig } from './config';
import type { Location } from './types';
import type { FocalSpec } from './focal';
import { slideFromLaydown, type Measurement } from './feet';
import type { LockState } from './locks';
import {
  invalid,
  isUsableNumber,
  issue,
  missingResult,
  nonFiniteIssue,
  ok,
  traced,
  type Derived,
  type Issue,
  type Result,
  type Traced,
} from './result';
import { solve } from './solver';
import { approachIssues } from './validate';
import type { Board, Feet, Hand } from './types';

/** Eye boards per foot board: 1 − y_target / y_exit (spec §7). */
export function feetToEyesRatio(visualTargetY: Feet, exitY: Feet, cfg: LaneConfig): Result<Traced> {
  if (!isUsableNumber(visualTargetY, cfg)) return invalid([nonFiniteIssue('visual target distance', ['visualTarget'])]);
  if (!isUsableNumber(exitY, cfg)) return invalid([nonFiniteIssue('exit distance', ['exit'])]);
  if (exitY <= 0) {
    return invalid([issue('error', 'INVALID_INPUT', 'Exit distance must be greater than 0', { points: ['exit'], data: { exitY } })]);
  }
  return ok(traced(1 - visualTargetY / exitY, 'derived', '1 − visual target distance / exit distance', { visualTargetY, exitY }));
}

export interface CompareInput {
  readonly hand: Hand;
  readonly patternLength: Feet;
  readonly exitBoard: Board;
  readonly visualTargetY: Feet;
  readonly focal: FocalSpec;
  /** The base line's laydown point. */
  readonly laydown: Board;
  readonly laydownOffset?: Measurement;
  /** Laydown moves in boards. Defaults to cfg.compareDeltas (−5, +5). */
  readonly deltas?: readonly number[];
}

export interface CompareRow {
  readonly laydownDelta: number;
  readonly laydown: Traced;
  readonly slide: Derived;
  readonly visualTarget: Traced;
  readonly focal: Traced;
  readonly focalLocation: Location;
  readonly visualTargetDelta: Traced;
  readonly focalDelta: Traced;
  readonly angleDegrees: number;
  readonly issues: readonly Issue[];
}

export interface CompareAngles {
  readonly base: CompareRow;
  readonly rows: readonly CompareRow[];
  readonly feetToEyesRatio: Traced;
}

const UNLOCKED: LockState = { locked: false, x: null };

export function compareAngles(input: CompareInput, cfg: LaneConfig): Result<CompareAngles> {
  const deltas = input.deltas ?? cfg.compareDeltas;
  const errors: Issue[] = [];
  if (!isUsableNumber(input.laydown, cfg)) errors.push(nonFiniteIssue('laydown point', ['laydown']));
  if (!isUsableNumber(input.exitBoard, cfg)) errors.push(nonFiniteIssue('exit board', ['exit']));
  deltas.forEach((d, i) => {
    if (!isUsableNumber(d, cfg)) errors.push(nonFiniteIssue(`laydown move ${i + 1}`));
  });
  const offset = input.laydownOffset;
  if (offset !== null && offset !== undefined && !isUsableNumber(offset, cfg)) errors.push(nonFiniteIssue('laydown offset'));
  if (errors.length > 0) return invalid(errors);

  const ratio = feetToEyesRatio(input.visualTargetY, input.patternLength, cfg);
  if (!ratio.ok) return ratio;

  type Raw = { laydown: number; vt: number; focal: number; focalLocation: Location; angle: number; issues: readonly Issue[] };
  const rawFor = (laydown: number): Result<Raw> => {
    const r = solve(
      {
        hand: input.hand,
        patternLength: input.patternLength,
        visualTargetY: input.visualTargetY,
        focal: input.focal,
        points: {
          laydown: { locked: true, x: laydown },
          visualTarget: UNLOCKED,
          exit: { locked: true, x: input.exitBoard },
          focal: UNLOCKED,
        },
      },
      cfg,
    );
    if (r.status === 'invalid') return invalid(r.issues);
    if (r.status === 'missing') return missingResult(r.missing, r.issues);
    if (r.status === 'underLocked') return invalid([issue('error', 'INVALID_INPUT', r.message)]);
    const vt = r.points.visualTarget;
    const fp = r.points.focal;
    if (vt.status !== 'ok' || fp.status !== 'ok') return invalid([issue('error', 'INVALID_INPUT', 'Missing solved point')]);
    return ok({ laydown, vt: vt.x.value, focal: fp.x.value, focalLocation: fp.location, angle: r.angle.degrees, issues: r.issues });
  };

  const baseRaw = rawFor(input.laydown);
  if (!baseRaw.ok) return baseRaw;
  const b = baseRaw.value;

  const toRow = (delta: number, raw: Raw): CompareRow => {
    const slide = slideFromLaydown(raw.laydown, offset);
    return {
      laydownDelta: delta,
      laydown: traced(raw.laydown, delta === 0 ? 'user' : 'derived', 'base laydown + move', { base: b.laydown, move: delta }),
      slide,
      visualTarget: traced(raw.vt, 'derived', 'line through laydown and exit, at the visual target distance'),
      focal: traced(raw.focal, 'derived', 'line through laydown and exit, at the focal distance'),
      focalLocation: raw.focalLocation,
      visualTargetDelta: traced(raw.vt - b.vt, 'derived', 'visual target − base visual target', { vt: raw.vt, base: b.vt }),
      focalDelta: traced(raw.focal - b.focal, 'derived', 'focal − base focal', { focal: raw.focal, base: b.focal }),
      angleDegrees: raw.angle,
      // A slide off the approach warns here as everywhere else (spec §5).
      issues: slide.status === 'ok' ? [...approachIssues('slide position', slide.value.value, cfg), ...raw.issues] : raw.issues,
    };
  };

  const rows: CompareRow[] = [];
  for (const d of deltas) {
    const raw = rawFor(input.laydown + d);
    if (!raw.ok) return raw;
    rows.push(toRow(d, raw.value));
  }
  return ok({ base: toRow(0, b), rows, feetToEyesRatio: ratio.value });
}
