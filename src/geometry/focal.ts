/** Focal point types and their y (spec §5: no single global "focal y"). */

import type { LaneConfig } from './config';
import { PIN_PART_NAMES, pinPartPoint, type PinNumber, type PinPart } from './pins';
import { invalid, isUsableNumber, issue, nonFiniteIssue, ok, type Result } from './result';
import type { Board, Feet, Hand } from './types';

export type FocalSpec =
  /** A pin part: x and y both come from the pin. */
  | { readonly kind: 'pinPart'; readonly pin: PinNumber; readonly part: PinPart }
  /** A board on the pin deck. y defaults to 60, labeled "assumed". */
  | { readonly kind: 'deckBoard'; readonly y?: Feet }
  /** Gutter or beyond the lane: a named real object and its y, else 60 "assumed". */
  | { readonly kind: 'offLane'; readonly reference?: { readonly name: string; readonly y: Feet } };

export type FocalYSource = 'pinRow' | 'user' | 'assumed';

export interface ResolvedFocal {
  readonly y: Feet;
  readonly ySource: FocalYSource;
  /** Set for pin parts: the focal x is the pin part's x when the focal is locked. */
  readonly pinX: Board | null;
  readonly label: string;
}

export function resolveFocal(spec: FocalSpec, hand: Hand, cfg: LaneConfig): Result<ResolvedFocal> {
  switch (spec.kind) {
    case 'pinPart': {
      const p = pinPartPoint(spec.pin, spec.part, hand, cfg);
      return ok({ y: p.y, ySource: 'pinRow', pinX: p.x, label: `${spec.pin}-pin ${PIN_PART_NAMES[spec.part]}` });
    }
    case 'deckBoard': {
      if (spec.y === undefined) {
        return ok({ y: cfg.defaultFocalY, ySource: 'assumed', pinX: null, label: 'board on the pin deck' }, [
          issue('info', 'FOCAL_Y_ASSUMED', `Focal distance assumed at ${cfg.defaultFocalY} ft`, {
            points: ['focal'],
            data: { y: cfg.defaultFocalY },
          }),
        ]);
      }
      if (!isUsableNumber(spec.y, cfg)) return invalid([nonFiniteIssue('focal distance', ['focal'])]);
      const end = cfg.pinDeckEndY;
      if (spec.y < cfg.headpinY || (end !== null && spec.y > end)) {
        const range = end === null ? `at least ${cfg.headpinY} ft` : `between ${cfg.headpinY} and ${end} ft`;
        return invalid([
          issue('error', 'FOCAL_Y_OUT_OF_RANGE', `A pin-deck focal distance must be ${range}`, {
            points: ['focal'],
            data: { y: spec.y },
          }),
        ]);
      }
      return ok({ y: spec.y, ySource: 'user', pinX: null, label: 'board on the pin deck' });
    }
    case 'offLane': {
      if (spec.reference === undefined) {
        return ok({ y: cfg.defaultFocalY, ySource: 'assumed', pinX: null, label: 'off-lane reference' }, [
          issue('info', 'FOCAL_Y_ASSUMED', 'Assumed y, pick a real object for accuracy', {
            points: ['focal'],
            data: { y: cfg.defaultFocalY },
          }),
        ]);
      }
      if (!isUsableNumber(spec.reference.y, cfg)) return invalid([nonFiniteIssue('focal reference distance', ['focal'])]);
      if (spec.reference.y <= cfg.laydownY) {
        return invalid([
          issue('error', 'FOCAL_Y_OUT_OF_RANGE', 'An off-lane focal reference must be past the foul line', {
            points: ['focal'],
            data: { y: spec.reference.y },
          }),
        ]);
      }
      return ok({ y: spec.reference.y, ySource: 'user', pinX: null, label: spec.reference.name });
    }
  }
}
