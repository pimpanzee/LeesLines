import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG as cfg, pinRowY } from '../../geometry/index';
import { absToPx, boardPx, clampZoomPan, handedToPx, makeViewport, NO_ZOOM, panBy, pxToAbs, pxToLane, pxToY, yToPx, zoomAbout } from '../lane/viewport';
import { LAYOUT } from '../lane/layout';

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

  it('zooms about a fixed screen point and round-trips while zoomed and panned', () => {
    const base = makeViewport(phone, cfg, lastRow);
    const before = pxToLane(base, 100, 200, cfg);
    const zp = zoomAbout(NO_ZOOM, 3, 100, 200, phone.widthPx, phone.heightPx);
    const vp = makeViewport(phone, cfg, lastRow, zp);
    const after = pxToLane(vp, 100, 200, cfg);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
    expect(boardPx(vp)).toBeCloseTo(base.pxPerBoard * 3, 9);
    const panned = makeViewport(phone, cfg, lastRow, panBy(zp, -20, 15, phone.widthPx, phone.heightPx));
    for (const x of [-5, 20, 45]) expect(pxToAbs(panned, absToPx(panned, x))).toBeCloseTo(x, 9);
  });

  it('keeps zoom within [1, max] and never pans past the drawing', () => {
    expect(clampZoomPan({ zoom: 0.2, panX: 50, panY: 50 }, 360, 480)).toEqual({ zoom: 1, panX: 0, panY: 0 });
    expect(clampZoomPan({ zoom: 99, panX: 0, panY: 0 }, 360, 480).zoom).toBe(LAYOUT.maxZoom);
    expect(clampZoomPan({ zoom: 2, panX: -9999, panY: Number.NaN }, 360, 480)).toEqual({ zoom: 2, panX: -360, panY: 0 });
  });
});
