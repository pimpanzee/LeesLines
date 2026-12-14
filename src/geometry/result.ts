/** Structured results: validation never throws (CLAUDE.md rule 6). */

import type { LaneConfig } from './config';
import type { PointId } from './types';

export type Severity = 'error' | 'warning' | 'info';

export type IssueCode =
  // errors
  | 'NON_FINITE_INPUT'
  | 'INVALID_INPUT'
  | 'SAME_Y'
  | 'EXIT_NOT_BEYOND_VT'
  | 'VT_NOT_PAST_FOUL_LINE'
  | 'PRIMARY_NOT_LOCKED'
  | 'LOCKED_POINT_HAS_NO_BOARD'
  | 'FOCAL_Y_OUT_OF_RANGE'
  // warnings
  | 'LAYDOWN_INSIDE_SLIDE'
  | 'OFF_APPROACH'
  | 'FOCAL_NOT_BEYOND_EXIT'
  | 'KEGEL_EXIT_OFF_LANE'
  // info
  | 'POINT_OFF_LANE'
  | 'FOCAL_Y_ASSUMED';

export interface Issue {
  readonly severity: Severity;
  readonly code: IssueCode;
  readonly message: string;
  readonly points?: readonly PointId[];
  /** Only finite numbers or strings, so results never carry NaN. */
  readonly data?: Readonly<Record<string, number | string>>;
}

/** A measurement or value the engine needs but was not given (rule 5). */
export type MissingKey =
  | 'laydownOffset'
  | 'drift'
  | 'patternLength'
  | 'cappingWidth'
  | 'pinDeckEnd';

export const MISSING_NAMES: Readonly<Record<MissingKey, string>> = {
  laydownOffset: 'laydown offset',
  drift: 'drift',
  patternLength: 'pattern length',
  cappingWidth: 'capping width',
  pinDeckEnd: 'pin deck end',
};

/** Where a number comes from, for the "tap to see inputs" view. */
export type Provenance = 'user' | 'kegelDefault' | 'config' | 'assumed' | 'appExtension' | 'derived';

export interface Traced {
  readonly value: number;
  readonly source: Provenance;
  /** Human-readable formula, e.g. "slide − laydown offset". */
  readonly formula: string;
  readonly inputs: Readonly<Record<string, number | string>>;
}

export interface Assumption {
  readonly key: string;
  readonly value: number | string;
  readonly source: Provenance;
  readonly note: string;
}

export type Result<T> =
  | { readonly ok: true; readonly value: T; readonly issues: readonly Issue[] }
  | {
      readonly ok: false;
      readonly kind: 'missing';
      readonly missing: readonly MissingKey[];
      readonly message: string;
      readonly issues: readonly Issue[];
    }
  | { readonly ok: false; readonly kind: 'invalid'; readonly issues: readonly Issue[] };

/** A derived value that may be a named gap instead of a number. */
export type Derived =
  | { readonly status: 'ok'; readonly value: Traced }
  | { readonly status: 'missing'; readonly missing: MissingKey; readonly message: string };

export function ok<T>(value: T, issues: readonly Issue[] = []): Result<T> {
  return { ok: true, value, issues };
}

export function missingResult<T>(missing: readonly MissingKey[], issues: readonly Issue[] = []): Result<T> {
  return { ok: false, kind: 'missing', missing, message: missingMessage(missing), issues };
}

export function invalid<T>(issues: readonly Issue[]): Result<T> {
  return { ok: false, kind: 'invalid', issues };
}

export function missingMessage(missing: readonly MissingKey[]): string {
  return `missing: ${missing.map((k) => MISSING_NAMES[k]).join(', ')}`;
}

export function missingDerived(key: MissingKey): Derived {
  return { status: 'missing', missing: key, message: missingMessage([key]) };
}

export function traced(
  value: number,
  source: Provenance,
  formula: string,
  inputs: Readonly<Record<string, number | string>> = {},
): Traced {
  return { value, source, formula, inputs };
}

export function issue(
  severity: Severity,
  code: IssueCode,
  message: string,
  extra: { points?: readonly PointId[]; data?: Readonly<Record<string, number | string>> } = {},
): Issue {
  return { severity, code, message, ...extra };
}

export function hasErrors(issues: readonly Issue[]): boolean {
  return issues.some((i) => i.severity === 'error');
}

export function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/** A finite number within ±cfg.maxAbsInput: safe to compute with. */
export function isUsableNumber(v: unknown, cfg: Pick<LaneConfig, 'maxAbsInput'>): v is number {
  return isFiniteNumber(v) && Math.abs(v) <= cfg.maxAbsInput;
}

/** Error issue for a non-finite input. Carries no number, so the result stays NaN-free. */
export function nonFiniteIssue(name: string, points?: readonly PointId[]): Issue {
  return issue('error', 'NON_FINITE_INPUT', `${name} must be a finite number within the supported range`, points ? { points } : {});
}
