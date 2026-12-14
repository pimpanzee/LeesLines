/**
 * Pin positions and pin parts (spec §4, decisions G and I).
 * Pins are physical: positions are defined in absolute coordinates
 * (a rightie's handed frame) and converted to the bowler's handed x.
 */

import type { LaneConfig } from './config';
import { inchesToBoards } from './config';
import { toHanded } from './coords';
import type { Board, Feet, Hand, Pt } from './types';

export type PinNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export const PIN_NUMBERS: readonly PinNumber[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export type PinPart = 'insideEdge' | 'center' | 'outsideEdge' | 'insideBase' | 'outsideBase';
export const PIN_PARTS: readonly PinPart[] = ['insideEdge', 'center', 'outsideEdge', 'insideBase', 'outsideBase'];

export const PIN_PART_NAMES: Readonly<Record<PinPart, string>> = {
  insideEdge: 'inside edge',
  center: 'center',
  outsideEdge: 'outside edge',
  insideBase: 'inside base',
  outsideBase: 'outside base',
};

/**
 * Row (0 = headpin row) and lateral offset in half pin-spacings, in absolute
 * coordinates where board 1 is on the right. Positive = toward higher absolute x
 * (the left side, seen from the approach).
 */
const PIN_LAYOUT: Readonly<Record<PinNumber, { row: number; halfSpacings: number }>> = {
  1: { row: 0, halfSpacings: 0 },
  2: { row: 1, halfSpacings: 1 },
  3: { row: 1, halfSpacings: -1 },
  4: { row: 2, halfSpacings: 2 },
  5: { row: 2, halfSpacings: 0 },
  6: { row: 2, halfSpacings: -2 },
  7: { row: 3, halfSpacings: 3 },
  8: { row: 3, halfSpacings: 1 },
  9: { row: 3, halfSpacings: -1 },
  10: { row: 3, halfSpacings: -3 },
};

/** Pin that sits in the mirrored spot (a rightie's 3-pin ↔ a leftie's 2-pin). */
export const MIRROR_PIN: Readonly<Record<PinNumber, PinNumber>> = {
  1: 1, 2: 3, 3: 2, 4: 6, 5: 5, 6: 4, 7: 10, 8: 9, 9: 8, 10: 7,
};

/** Distance between pin rows in ft: spacing · sin 60°. */
export function rowSpacingFt(cfg: LaneConfig): Feet {
  return (cfg.pinSpacingIn * Math.sin(Math.PI / 3)) / cfg.inchesPerFoot;
}

export function pinRadiusBoards(cfg: LaneConfig): Board {
  return inchesToBoards(cfg.pinDiameterIn / 2, cfg);
}

export function pinRowY(pin: PinNumber, cfg: LaneConfig): Feet {
  return cfg.headpinY + PIN_LAYOUT[pin].row * rowSpacingFt(cfg);
}

/** Pin center in the bowler's handed coordinates. */
export function pinCenter(pin: PinNumber, hand: Hand, cfg: LaneConfig): Pt {
  const halfSpacingBoards = inchesToBoards(cfg.pinSpacingIn / 2, cfg);
  const xAbs = cfg.headpinX + PIN_LAYOUT[pin].halfSpacings * halfSpacingBoards;
  return { x: toHanded(xAbs, hand, cfg), y: pinRowY(pin, cfg) };
}

/**
 * A pin part in handed x. "Outside" = toward the bowler's ball-side gutter
 * (lower handed x) for every pin (decision I).
 */
export function pinPartPoint(pin: PinNumber, part: PinPart, hand: Hand, cfg: LaneConfig): Pt {
  const c = pinCenter(pin, hand, cfg);
  const offset: Record<PinPart, number> = {
    center: 0,
    outsideEdge: -pinRadiusBoards(cfg),
    insideEdge: pinRadiusBoards(cfg),
    outsideBase: -cfg.pinBaseHalfWidthBoards,
    insideBase: cfg.pinBaseHalfWidthBoards,
  };
  return { x: c.x + offset[part], y: c.y };
}

export interface PinZone {
  readonly pin: PinNumber;
  /** Handed x − pin center x. */
  readonly offsetFromCenter: Board;
  readonly withinBase: boolean;
}

/**
 * App extension (decision G): which pin's zone (center ± 3 boards) a point is in.
 * Only pins in the point's row count when y matches a row; otherwise all pins do.
 * Overlaps go to the nearest center. Returns null when no zone contains x.
 */
export function pinZoneAt(x: Board, y: Feet, hand: Hand, cfg: LaneConfig): PinZone | null {
  const inRow = PIN_NUMBERS.filter((p) => Math.abs(pinRowY(p, cfg) - y) < cfg.sameYEpsilonFt);
  const candidates = inRow.length > 0 ? inRow : PIN_NUMBERS;
  let best: PinZone | null = null;
  for (const pin of candidates) {
    const offset = x - pinCenter(pin, hand, cfg).x;
    if (Math.abs(offset) > cfg.pinZoneHalfWidthBoards) continue;
    if (best === null || Math.abs(offset) < Math.abs(best.offsetFromCenter)) {
      best = { pin, offsetFromCenter: offset, withinBase: Math.abs(offset) <= cfg.pinBaseHalfWidthBoards };
    }
  }
  return best;
}

/**
 * Decision Z: the pin part nearest to handed x among the pins in a row.
 * Ties go to the earlier pin and part in table order.
 */
export function nearestPinPart(x: Board, rowY: Feet, hand: Hand, cfg: LaneConfig): { pin: PinNumber; part: PinPart } | null {
  if (!Number.isFinite(x)) return null;
  const inRow = PIN_NUMBERS.filter((p) => Math.abs(pinRowY(p, cfg) - rowY) < cfg.sameYEpsilonFt);
  let best: { pin: PinNumber; part: PinPart; d: number } | null = null;
  for (const pin of inRow) {
    for (const part of PIN_PARTS) {
      const d = Math.abs(pinPartPoint(pin, part, hand, cfg).x - x);
      if (best === null || d < best.d) best = { pin, part, d };
    }
  }
  return best && { pin: best.pin, part: best.part };
}
