import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { IDLE, stepGesture, type GestureEvent, type GestureIntent, type GestureState } from '../lane/gesture';

const SLOP = 8;
const run = (events: readonly GestureEvent[], start: GestureState = IDLE) => {
  let s = start;
  const intents: GestureIntent[] = [];
  for (const e of events) {
    const r = stepGesture(s, e, SLOP);
    s = r.state;
    intents.push(...r.intents);
  }
  return { state: s, intents };
};
const p = (id: number, x: number, y: number) => ({ id, x, y });

describe('gesture state machine', () => {
  it('a tap on a marker selects it', () => {
    const r = run([{ type: 'down', p: p(1, 10, 10), markerId: 'exit' }, { type: 'move', p: p(1, 13, 12) }, { type: 'up', p: p(1, 13, 12) }]);
    expect(r.intents).toEqual([{ type: 'select', markerId: 'exit' }]);
    expect(r.state).toEqual(IDLE);
  });

  it('a tap on the background reports where it started', () => {
    const r = run([{ type: 'down', p: p(1, 50, 60), markerId: null }, { type: 'up', p: p(1, 52, 61) }]);
    expect(r.intents).toEqual([{ type: 'tap', x: 50, y: 60 }]);
  });

  it('moving past the slop drags the marker, then ends the drag', () => {
    const r = run([
      { type: 'down', p: p(1, 10, 10), markerId: 'laydown' },
      { type: 'move', p: p(1, 30, 10) },
      { type: 'move', p: p(1, 40, 12) },
      { type: 'up', p: p(1, 40, 12) },
    ]);
    expect(r.intents).toEqual([
      { type: 'select', markerId: 'laydown' },
      { type: 'dragMarker', markerId: 'laydown', x: 30, y: 10 },
      { type: 'dragMarker', markerId: 'laydown', x: 40, y: 12 },
      { type: 'dragEnd' },
    ]);
  });

  it('moving on the background pans by the pointer deltas', () => {
    const r = run([{ type: 'down', p: p(1, 0, 0), markerId: null }, { type: 'move', p: p(1, 10, 0) }, { type: 'move', p: p(1, 15, 5) }, { type: 'up', p: p(1, 15, 5) }]);
    expect(r.intents).toEqual([
      { type: 'pan', dx: 10, dy: 0 },
      { type: 'pan', dx: 5, dy: 5 },
    ]);
  });

  it('two pointers pinch about their midpoint', () => {
    const r = run([
      { type: 'down', p: p(1, 100, 100), markerId: null },
      { type: 'down', p: p(2, 200, 100), markerId: null },
      { type: 'move', p: p(2, 300, 100) },
    ]);
    expect(r.state.mode).toBe('pinch');
    expect(r.intents).toEqual([{ type: 'pinch', scale: 2, cx: 200, cy: 100, dx: 50, dy: 0 }]);
  });

  it('after a pinch the remaining finger neither pans nor taps', () => {
    const r = run([
      { type: 'down', p: p(1, 100, 100), markerId: null },
      { type: 'down', p: p(2, 200, 100), markerId: null },
      { type: 'up', p: p(2, 200, 100) },
      { type: 'move', p: p(1, 150, 150) },
      { type: 'up', p: p(1, 150, 150) },
    ]);
    expect(r.intents).toEqual([]);
    expect(r.state).toEqual(IDLE);
  });

  it('a second finger during a marker drag is ignored', () => {
    const r = run([
      { type: 'down', p: p(1, 0, 0), markerId: 'focal' },
      { type: 'move', p: p(1, 20, 0) },
      { type: 'down', p: p(2, 50, 50), markerId: null },
      { type: 'move', p: p(2, 80, 50) },
    ]);
    expect(r.state.mode).toBe('dragMarker');
    expect(r.intents.filter((i) => i.type === 'pinch' || i.type === 'pan')).toEqual([]);
  });

  it('cancel never taps, and non-finite samples are ignored', () => {
    expect(run([{ type: 'down', p: p(1, 0, 0), markerId: null }, { type: 'cancel', p: p(1, 0, 0) }]).intents).toEqual([]);
    expect(run([{ type: 'down', p: p(1, Number.NaN, 0), markerId: null }]).state).toEqual(IDLE);
  });

  it('never emits non-finite numbers and always returns to idle once every pointer lifts', () => {
    const ev = fc.oneof(
      fc.record({ type: fc.constant('down' as const), id: fc.integer({ min: 1, max: 3 }), x: fc.double({ noNaN: true, min: -1e4, max: 1e4 }), y: fc.double({ noNaN: true, min: -1e4, max: 1e4 }), marker: fc.boolean() }),
      fc.record({ type: fc.constantFrom('move' as const, 'up' as const, 'cancel' as const), id: fc.integer({ min: 1, max: 3 }), x: fc.double({ noNaN: true, min: -1e4, max: 1e4 }), y: fc.double({ noNaN: true, min: -1e4, max: 1e4 }) }),
    );
    fc.assert(
      fc.property(fc.array(ev, { maxLength: 30 }), (raw) => {
        const events: GestureEvent[] = raw.map((e) =>
          e.type === 'down' ? { type: 'down', p: p(e.id, e.x, e.y), markerId: 'marker' in e && e.marker ? 'exit' : null } : { type: e.type, p: p(e.id, e.x, e.y) },
        );
        // Lift every pointer at the end.
        for (const id of [1, 2, 3]) events.push({ type: 'up', p: p(id, 0, 0) });
        const r = run(events);
        for (const i of r.intents) for (const v of Object.values(i)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
        expect(r.state).toEqual(IDLE);
      }),
    );
  });
});
