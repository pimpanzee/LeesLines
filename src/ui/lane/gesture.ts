/**
 * Pure pointer-gesture state machine for the lane (spec §6). No DOM: the
 * component feeds it pointer events and applies the intents it returns.
 *
 * One pointer: press on a marker → tap selects it, moving drags it.
 * Press on the background → tap assigns the board, moving pans.
 * Two pointers → pinch (zoom about the midpoint, pan with it).
 */
import type { MarkerId } from '../state/calculator';

export interface PointerSample {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export type GestureEvent =
  | { readonly type: 'down'; readonly p: PointerSample; readonly markerId: MarkerId | null }
  | { readonly type: 'move'; readonly p: PointerSample }
  | { readonly type: 'up'; readonly p: PointerSample }
  | { readonly type: 'cancel'; readonly p: PointerSample };

export type GestureState =
  | { readonly mode: 'idle' }
  | { readonly mode: 'pending'; readonly start: PointerSample; readonly last: PointerSample; readonly markerId: MarkerId | null }
  | { readonly mode: 'dragMarker'; readonly pointerId: number; readonly markerId: MarkerId }
  | { readonly mode: 'pan'; readonly last: PointerSample }
  | { readonly mode: 'pinch'; readonly a: PointerSample; readonly b: PointerSample }
  /** Pinch ended with one finger still down: ignore it until it lifts. */
  | { readonly mode: 'settling'; readonly pointerId: number };

export type GestureIntent =
  | { readonly type: 'select'; readonly markerId: MarkerId }
  | { readonly type: 'dragMarker'; readonly markerId: MarkerId; readonly x: number; readonly y: number }
  | { readonly type: 'dragEnd' }
  | { readonly type: 'pan'; readonly dx: number; readonly dy: number }
  | { readonly type: 'pinch'; readonly scale: number; readonly cx: number; readonly cy: number; readonly dx: number; readonly dy: number }
  | { readonly type: 'tap'; readonly x: number; readonly y: number };

export const IDLE: GestureState = { mode: 'idle' };

export interface GestureResult {
  readonly state: GestureState;
  readonly intents: readonly GestureIntent[];
}

const dist = (a: PointerSample, b: PointerSample) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: PointerSample, b: PointerSample) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const finite = (p: PointerSample) => Number.isFinite(p.x) && Number.isFinite(p.y);

export function stepGesture(s: GestureState, e: GestureEvent, tapSlopPx: number): GestureResult {
  const same = (st: GestureState, intents: readonly GestureIntent[] = []) => ({ state: st, intents });
  if (!finite(e.p)) return same(s);

  switch (s.mode) {
    case 'idle':
      if (e.type !== 'down') return same(s);
      return same({ mode: 'pending', start: e.p, last: e.p, markerId: e.markerId });

    case 'pending': {
      if (e.type === 'down') return e.p.id === s.start.id ? same(s) : same({ mode: 'pinch', a: s.last, b: e.p });
      if (e.p.id !== s.start.id) return same(s);
      if (e.type === 'cancel') return same(IDLE);
      if (e.type === 'up') {
        const intent: GestureIntent = s.markerId ? { type: 'select', markerId: s.markerId } : { type: 'tap', x: s.start.x, y: s.start.y };
        return same(IDLE, [intent]);
      }
      if (dist(e.p, s.start) < tapSlopPx) return same({ ...s, last: e.p });
      if (s.markerId) {
        return same({ mode: 'dragMarker', pointerId: e.p.id, markerId: s.markerId }, [
          { type: 'select', markerId: s.markerId },
          { type: 'dragMarker', markerId: s.markerId, x: e.p.x, y: e.p.y },
        ]);
      }
      return same({ mode: 'pan', last: e.p }, [{ type: 'pan', dx: e.p.x - s.start.x, dy: e.p.y - s.start.y }]);
    }

    case 'dragMarker':
      // A second finger during a drag is ignored: the drag owns the gesture.
      if (e.type === 'down' || e.p.id !== s.pointerId) return same(s);
      if (e.type === 'move') return same(s, [{ type: 'dragMarker', markerId: s.markerId, x: e.p.x, y: e.p.y }]);
      return same(IDLE, [{ type: 'dragEnd' }]);

    case 'pan':
      if (e.type === 'down') return e.p.id === s.last.id ? same(s) : same({ mode: 'pinch', a: s.last, b: e.p });
      if (e.p.id !== s.last.id) return same(s);
      if (e.type === 'move') return same({ mode: 'pan', last: e.p }, [{ type: 'pan', dx: e.p.x - s.last.x, dy: e.p.y - s.last.y }]);
      return same(IDLE);

    case 'pinch': {
      if (e.type === 'down') return same(s);
      const isA = e.p.id === s.a.id;
      if (!isA && e.p.id !== s.b.id) return same(s);
      if (e.type !== 'move') return same({ mode: 'settling', pointerId: isA ? s.b.id : s.a.id });
      const a = isA ? e.p : s.a;
      const b = isA ? s.b : e.p;
      const before = dist(s.a, s.b);
      const after = dist(a, b);
      const scale = before > 0 && after > 0 ? after / before : 1;
      const m0 = mid(s.a, s.b);
      const m1 = mid(a, b);
      return same({ mode: 'pinch', a, b }, [{ type: 'pinch', scale, cx: m1.x, cy: m1.y, dx: m1.x - m0.x, dy: m1.y - m0.y }]);
    }

    case 'settling':
      if (e.type === 'down' || e.p.id !== s.pointerId || e.type === 'move') return same(s);
      return same(IDLE);
  }
}
