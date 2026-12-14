/**
 * Display rounding (spec §5, decision E). The engine keeps full precision;
 * these functions produce what the UI shows by default.
 * Positions round to 0.5 boards, differences to 0.1 boards, angles to 0.1°.
 * Ties round half away from zero, in handed space before any mirroring.
 */

import type { LaneConfig } from './config';
import type { Board, Hand } from './types';
import { toAbsolute } from './coords';

export type DisplayValue =
  | {
      /** Text the UI shows, always with a fixed number of decimals, e.g. "23.0". */
      readonly shown: string;
      readonly rounded: number;
      /** Full-precision value for the "tap to see exact" view. */
      readonly exact: number;
    }
  /** A non-finite value never reaches the screen as a number. */
  | { readonly shown: typeof NO_VALUE; readonly rounded: null; readonly exact: null };

export const NO_VALUE = '—';
const noValue: DisplayValue = { shown: NO_VALUE, rounded: null, exact: null };

/** Round to the nearest multiple of step; exact ties go away from zero. */
export function roundToStep(value: number, step: number, cfg: LaneConfig): number {
  const units = Math.floor(Math.abs(value) / step + 0.5 + cfg.display.tieEpsilon);
  const rounded = Math.sign(value) * units * step;
  // Normalise −0 to 0 so "−0.0" never shows.
  return rounded === 0 ? 0 : rounded;
}

function format(value: number, step: number, cfg: LaneConfig, suffix = '', decimals = cfg.display.decimals): DisplayValue {
  if (!Number.isFinite(value)) return noValue;
  const rounded = roundToStep(value, step, cfg);
  if (!Number.isFinite(rounded)) return noValue;
  return { shown: `${rounded.toFixed(decimals)}${suffix}`, rounded, exact: value };
}

/** A position on the lane: nearest 0.5 board. */
export function displayBoard(x: Board, cfg: LaneConfig): DisplayValue {
  return format(x, cfg.display.boardStep, cfg);
}

/** A position in absolute coordinates: rounded in handed space, then mirrored. */
export function displayBoardAbsolute(x: Board, hand: Hand, cfg: LaneConfig): DisplayValue {
  if (!Number.isFinite(x)) return noValue;
  const handed = roundToStep(x, cfg.display.boardStep, cfg);
  if (!Number.isFinite(handed)) return noValue;
  const rounded = toAbsolute(handed, hand, cfg);
  return { shown: rounded.toFixed(cfg.display.decimals), rounded, exact: toAbsolute(x, hand, cfg) };
}

/** A difference (residual, distance past the edge, compare move): nearest 0.1 board. */
export function displayDelta(d: Board, cfg: LaneConfig): DisplayValue {
  return format(d, cfg.display.deltaStep, cfg);
}

/** A launch angle in degrees: nearest 0.1°. */
export function displayAngle(deg: number, cfg: LaneConfig): DisplayValue {
  return format(deg, cfg.display.angleStepDeg, cfg, '°');
}

/** A distance in feet: nearest 0.1 ft, e.g. "60.9 ft". */
export function displayFeet(y: number, cfg: LaneConfig): DisplayValue {
  return format(y, cfg.display.feetStep, cfg, ' ft');
}

/** The feet:eyes ratio: nearest 0.01 (decision AE), e.g. 0.625 → "0.63". */
export function displayRatio(r: number, cfg: LaneConfig): DisplayValue {
  return format(r, cfg.display.ratioStep, cfg, '', cfg.display.ratioDecimals);
}

/** Significant digits kept in the "exact" view: drops floating-point noise like −3.799999999999997. */
const EXACT_SIGNIFICANT_DIGITS = 12;

/** Text for the exact view: full precision without float noise. Non-finite values show as a dash. */
export function formatExact(value: number): string {
  if (!Number.isFinite(value)) return NO_VALUE;
  const v = Number(value.toPrecision(EXACT_SIGNIFICANT_DIGITS));
  return String(v === 0 ? 0 : v);
}
