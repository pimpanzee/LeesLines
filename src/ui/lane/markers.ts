/** Which markers the lane draws, from the computed view (spec §6). */
import { locate, type LaneConfig, type PointId, type SolveResult } from '../../geometry/index';
import type { CalcState, CalcView } from '../state/calculator';
import { LAYOUT } from './layout';

export type MarkerId = PointId | 'slide';

/** Spec §6 colors. */
export const MARKER_COLORS: Readonly<Record<MarkerId, string>> = {
  exit: '#3b82f6',
  focal: '#f97316',
  visualTarget: '#22c55e',
  slide: '#f8fafc',
  laydown: '#a855f7',
};

export const MARKER_NAMES: Readonly<Record<MarkerId, string>> = {
  exit: 'Exit point',
  focal: 'Focal point',
  visualTarget: 'Visual target',
  slide: 'Slide',
  laydown: 'Laydown',
};

export interface LaneMarker {
  readonly id: MarkerId;
  /** Handed x and y in ft. */
  readonly x: number;
  readonly y: number;
  readonly locked: boolean;
  /** Solid on the lane; hollow off it (spec §6). */
  readonly solid: boolean;
  readonly color: string;
}

export interface LaneScene {
  readonly markers: readonly LaneMarker[];
  /** Laydown → exit (ball path planning) and exit → focal (reference only). */
  readonly line: { readonly laydown: { x: number; y: number }; readonly exit: { x: number; y: number } | null; readonly focal: { x: number; y: number } } | null;
}

function pointMarkers(result: SolveResult, lockedIds: (id: PointId) => boolean, cfg: LaneConfig): LaneMarker[] {
  if (result.status !== 'solved') return [];
  const out: LaneMarker[] = [];
  for (const id of ['laydown', 'visualTarget', 'exit', 'focal'] as const) {
    const p = result.points[id];
    if (p.status !== 'ok') continue;
    out.push({ id, x: p.x.value, y: p.y.value, locked: lockedIds(id), solid: locate(p.x.value, cfg).zone === 'lane', color: MARKER_COLORS[id] });
  }
  return out;
}

function sceneLine(result: SolveResult): LaneScene['line'] {
  if (result.status !== 'solved') return null;
  const { laydown, exit, focal } = result.points;
  if (laydown.status !== 'ok' || focal.status !== 'ok') return null;
  return {
    laydown: { x: laydown.x.value, y: laydown.y.value },
    exit: exit.status === 'ok' ? { x: exit.x.value, y: exit.y.value } : null,
    focal: { x: focal.x.value, y: focal.y.value },
  };
}

function slideMarker(x: number, cfg: LaneConfig): LaneMarker {
  return { id: 'slide', x, y: LAYOUT.slideDisplayY, locked: false, solid: locate(x, cfg).zone === 'lane', color: MARKER_COLORS.slide };
}

export function buildScene(state: CalcState, view: CalcView, cfg: LaneConfig): LaneScene {
  if (view.mode === 'kegel') {
    if (!view.kegel.ok) return { markers: [], line: null };
    const k = view.kegel.value;
    // Kegel mode locks the exit and the pin-part focal.
    const markers = pointMarkers(k.line, (id) => id === 'exit' || id === 'focal', cfg);
    markers.push(slideMarker(k.slide.value, cfg));
    return { markers, line: sceneLine(k.line) };
  }
  const markers = pointMarkers(view.solve, (id) => state.points[id].locked, cfg);
  if (view.feet?.ok && view.feet.value.slide.status === 'ok') markers.push(slideMarker(view.feet.value.slide.value.value, cfg));
  return { markers, line: sceneLine(view.solve) };
}
