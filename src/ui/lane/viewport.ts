/**
 * Pure mapping from lane coordinates to screen pixels (render layer only).
 * Handed x → absolute x happens here and nowhere earlier (CLAUDE.md conventions).
 * The lane is drawn vertically: foul line near the bottom, pins at the top,
 * seen from the approach, so absolute board 1 is on the right.
 */
import { inchesToBoards, toAbsolute, toHanded, type Hand, type LaneConfig } from '../../geometry/index';
import { LAYOUT } from './layout';

export interface ViewportInput {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly hand: Hand;
  readonly trueScale: boolean;
  /** Handed x of markers that must stay in view. */
  readonly keepInViewX: readonly number[];
}

export interface Viewport {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly hand: Hand;
  readonly pxPerFt: number;
  readonly pxPerBoard: number;
  /** Lateral exaggeration shown in the badge; 1 at true scale. */
  readonly lateralFactor: number;
  readonly xAbsMin: number;
  readonly xAbsMax: number;
  readonly yMin: number;
  readonly yMax: number;
  readonly offsetXPx: number;
  /** User zoom (≥ 1) and pan in px, applied on top of the fitted view. */
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
}

export interface ZoomPan {
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
}

export const NO_ZOOM: ZoomPan = { zoom: 1, panX: 0, panY: 0 };

export function viewYRange(cfg: LaneConfig, lastPinRowY: number): { yMin: number; yMax: number } {
  const deepestRow = Math.max(0, ...cfg.approachDots.rowsBehindFoulLineFt);
  return { yMin: -deepestRow - LAYOUT.approachMarginFt, yMax: lastPinRowY + LAYOUT.deckMarginFt };
}

export function makeViewport(input: ViewportInput, cfg: LaneConfig, lastPinRowY: number, zp: ZoomPan = NO_ZOOM): Viewport {
  const { yMin, yMax } = viewYRange(cfg, lastPinRowY);
  const gutter = inchesToBoards(cfg.gutterWidthIn, cfg);
  const abs = input.keepInViewX.filter(Number.isFinite).map((x) => toAbsolute(x, input.hand, cfg));
  const xAbsMin = Math.min(cfg.ballSideEdgeX - gutter - LAYOUT.beyondGutterBoards, ...abs.map((x) => x - LAYOUT.markerMarginBoards));
  const xAbsMax = Math.max(cfg.farEdgeX + gutter + LAYOUT.beyondGutterBoards, ...abs.map((x) => x + LAYOUT.markerMarginBoards));

  const pxPerFt = input.heightPx / (yMax - yMin);
  const truePxPerBoard = (pxPerFt * cfg.boardWidthIn) / cfg.inchesPerFoot;
  const fitPxPerBoard = input.widthPx / (xAbsMax - xAbsMin);
  const lateralFactor = input.trueScale ? 1 : Math.max(1, Math.floor(fitPxPerBoard / truePxPerBoard));
  const pxPerBoard = lateralFactor * truePxPerBoard;
  const offsetXPx = (input.widthPx - (xAbsMax - xAbsMin) * pxPerBoard) / 2;
  const clamped = clampZoomPan(zp, input.widthPx, input.heightPx);
  return { widthPx: input.widthPx, heightPx: input.heightPx, hand: input.hand, pxPerFt, pxPerBoard, lateralFactor, xAbsMin, xAbsMax, yMin, yMax, offsetXPx, ...clamped };
}

/** Keep zoom in [1, max] and the zoomed content covering the view (no empty margins). */
export function clampZoomPan(zp: ZoomPan, widthPx: number, heightPx: number): ZoomPan {
  const zoom = Math.min(LAYOUT.maxZoom, Math.max(1, Number.isFinite(zp.zoom) ? zp.zoom : 1));
  const clampAxis = (pan: number, size: number) => Math.min(0, Math.max(size - size * zoom, Number.isFinite(pan) ? pan : 0));
  return { zoom, panX: clampAxis(zp.panX, widthPx), panY: clampAxis(zp.panY, heightPx) };
}

/** Zoom by `factor` about the screen point (cx, cy), keeping that point fixed. */
export function zoomAbout(zp: ZoomPan, factor: number, cx: number, cy: number, widthPx: number, heightPx: number): ZoomPan {
  const target = Math.min(LAYOUT.maxZoom, Math.max(1, zp.zoom * factor));
  const k = target / zp.zoom;
  return clampZoomPan({ zoom: target, panX: cx - (cx - zp.panX) * k, panY: cy - (cy - zp.panY) * k }, widthPx, heightPx);
}

export function panBy(zp: ZoomPan, dx: number, dy: number, widthPx: number, heightPx: number): ZoomPan {
  return clampZoomPan({ ...zp, panX: zp.panX + dx, panY: zp.panY + dy }, widthPx, heightPx);
}

/** On-screen width of one board, including zoom. */
export function boardPx(vp: Viewport): number {
  return vp.pxPerBoard * vp.zoom;
}

/** Absolute x → screen x. Board 1 (absolute) is on the right. */
export function absToPx(vp: Viewport, xAbs: number): number {
  return vp.panX + vp.zoom * (vp.offsetXPx + (vp.xAbsMax - xAbs) * vp.pxPerBoard);
}

export function yToPx(vp: Viewport, y: number): number {
  return vp.panY + vp.zoom * (vp.yMax - y) * vp.pxPerFt;
}

/** Handed x → screen x (mirrors for lefties). */
export function handedToPx(vp: Viewport, x: number, cfg: LaneConfig): number {
  return absToPx(vp, toAbsolute(x, vp.hand, cfg));
}

/** Inverse mappings, for taps and drags (Phase 2b). */
export function pxToAbs(vp: Viewport, px: number): number {
  return vp.xAbsMax - ((px - vp.panX) / vp.zoom - vp.offsetXPx) / vp.pxPerBoard;
}

export function pxToY(vp: Viewport, py: number): number {
  return vp.yMax - (py - vp.panY) / vp.zoom / vp.pxPerFt;
}

/** Screen point → handed lane coordinates (for drags and taps). */
export function pxToLane(vp: Viewport, px: number, py: number, cfg: LaneConfig): { x: number; y: number } {
  return { x: toHanded(pxToAbs(vp, px), vp.hand, cfg), y: pxToY(vp, py) };
}
