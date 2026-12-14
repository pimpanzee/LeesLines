import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG as cfg, pinRowY } from '../../geometry/index';
import { absToPx, handedToPx, makeViewport, pxToAbs, pxToY, yToPx } from '../lane/viewport';

const lastRow = pinRowY(7, cfg);
const phone = { widthPx: 360, heightPx: 480, hand: 'right' as const, trueScale: false, keepInViewX: [] };

describe('viewport', () => {
  it('round-trips screen and lane coordinates', () => {
    const vp = makeViewport(phone, cfg, lastRow);
    for (const x of [-12, 0.5, 20, 39.5, 52]) expect(pxToAbs(vp, absToPx(vp, x))).toBeCloseTo(x, 9);
    for (const y of [-15, 0, 15, 60]) expect(pxToY(vp, yToPx(vp, y))).toBeCloseTo(y, 9);
  });

  it('puts absolute board 1 on the right and the pins above the foul line', () => {
    const vp = makeViewport(phone, cfg, lastRow);
    expect(absToPx(vp, 1)).toBeGreaterThan(absToPx(vp, 39));
    expect(yToPx(vp, 60)).toBeLessThan(yToPx(vp, 0));
  });

  it('mirrors handed x for lefties in the render layer only', () => {
    const right = makeViewport(phone, cfg, lastRow);
    const left = makeViewport({ ...phone, hand: 'left' }, cfg, lastRow);
    expect(handedToPx(left, 9, cfg)).toBeCloseTo(absToPx(left, 31), 9);
    expect(handedToPx(right, 9, cfg)).toBeCloseTo(absToPx(right, 9), 9);
  });

  it('uses a whole-number lateral factor that fits the width (decision V)', () => {
    const vp = makeViewport(phone, cfg, lastRow);
    expect(Number.isInteger(vp.lateralFactor)).toBe(true);
    expect(vp.lateralFactor).toBeGreaterThan(1);
    expect((vp.xAbsMax - vp.xAbsMin) * vp.pxPerBoard).toBeLessThanOrEqual(phone.widthPx + 1e-9);
    const truePxPerBoard = (vp.pxPerFt * cfg.boardWidthIn) / cfg.inchesPerFoot;
    expect(vp.pxPerBoard / truePxPerBoard).toBeCloseTo(vp.lateralFactor, 9);
  });

  it('is ×1 at true scale', () => {
    expect(makeViewport({ ...phone, trueScale: true }, cfg, lastRow).lateralFactor).toBe(1);
  });

  it('widens to keep far off-lane markers in view (never clamps them)', () => {
    const base = makeViewport(phone, cfg, lastRow);
    const wide = makeViewport({ ...phone, keepInViewX: [-30] }, cfg, lastRow);
    expect(wide.xAbsMin).toBeLessThan(base.xAbsMin);
    expect(wide.xAbsMin).toBeLessThanOrEqual(-30);
  });
});
