import { expect } from 'vitest';
import type { LockState } from '../locks';

export const TOL = 0.01;

export function expectClose(actual: number | null | undefined, expected: number, tol = TOL): void {
  expect(actual).not.toBeNull();
  expect(actual).not.toBeUndefined();
  expect(Math.abs((actual as number) - expected)).toBeLessThanOrEqual(tol);
}

export const UNLOCKED: LockState = { locked: false, x: null };
export const lockedAt = (x: number): LockState => ({ locked: true, x });

/** Every number anywhere in the value is finite (rule 6: no NaN or Infinity). */
export function allFinite(value: unknown, seen = new Set<unknown>()): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (value === null || typeof value !== 'object') return true;
  if (seen.has(value)) return true;
  seen.add(value);
  return Object.values(value as Record<string, unknown>).every((v) => allFinite(v, seen));
}

/** True when the value contains no numbers at all (for "no numbers" results). */
export function hasNoNumbersOutsideIssues(value: Record<string, unknown>): boolean {
  const { issues: _issues, ...rest } = value;
  void _issues;
  const walk = (v: unknown): boolean => {
    if (typeof v === 'number') return false;
    if (v === null || typeof v !== 'object') return true;
    return Object.values(v as Record<string, unknown>).every(walk);
  };
  return walk(rest);
}
