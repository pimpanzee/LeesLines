import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG as cfg, pinPartPoint } from '../../geometry/index';
import { calcReducer, INITIAL_STATE, type CalcAction, type CalcState, type MarkerId } from '../state/calculator';

const steps = { boardStep: 0.5, distanceStepFt: 0.5, distanceMarginFt: 0.5 };
const drag = (s: CalcState, id: MarkerId, x: number, y: number) => calcReducer(s, { type: 'dragPoint', id, x, y, cfg, steps });
const act = (s: CalcState, ...a: CalcAction[]) => a.reduce(calcReducer, s);

describe('drag rules (spec §5, decisions L, Y, Z, M)', () => {
  it('an unlocked exit or laydown locks at the dragged board, snapped to 0.5 (L)', () => {
    const s = drag(INITIAL_STATE, 'laydown', 30.3, 7);
    expect(s.points.laydown).toEqual({ locked: true, x: 30.5 });
    const u = drag(act(INITIAL_STATE, { type: 'toggleLock', id: 'exit', currentX: 9 }), 'exit', 11.8, 12);
    expect(u.points.exit).toEqual({ locked: true, x: 12 });
  });

  it('a locked visual target changes board only, never distance (Y)', () => {
    const s = drag(INITIAL_STATE, 'visualTarget', 22.2, 30);
    expect(s.points.visualTarget).toEqual({ locked: true, x: 22 });
    expect(s.visualTargetY).toBe(INITIAL_STATE.visualTargetY);
  });

  it('an unlocked visual target slides along the line: distance only, kept inside the pattern', () => {
    const unlocked = act(INITIAL_STATE, { type: 'toggleLock', id: 'visualTarget', currentX: 25 });
    const s = drag(unlocked, 'visualTarget', 3, 20.2);
    expect(s.visualTargetY).toBe(20);
    expect(s.points.visualTarget.locked).toBe(false);
    expect(drag(unlocked, 'visualTarget', 3, 80).visualTargetY).toBe(39.5);
    expect(drag(unlocked, 'visualTarget', 3, -5).visualTargetY).toBe(0.5);
  });

  it('an unlocked off-lane focal slides to a new distance past the exit point', () => {
    const s = drag(INITIAL_STATE, 'focal', 0, 61.3);
    expect(s.focal).toEqual({ kind: 'offLane', reference: { name: 'Dragged distance (name a real object)', y: 61.5 } });
    const named = act(INITIAL_STATE, { type: 'setFocal', focal: { kind: 'offLane', reference: { name: "next lane's 10-pin", y: 62.6 } } });
    expect(drag(named, 'focal', 0, 61.3).focal).toEqual({ kind: 'offLane', reference: { name: "next lane's 10-pin", y: 61.5 } });
  });

  it('an unlocked deck focal stays at or past the headpin', () => {
    const deck = act(INITIAL_STATE, { type: 'setFocal', focal: { kind: 'deckBoard' } });
    expect(drag(deck, 'focal', 10, 55).focal).toEqual({ kind: 'deckBoard', y: 60 });
    expect(drag(deck, 'focal', 10, 61.2).focal).toEqual({ kind: 'deckBoard', y: 61 });
  });

  it('a locked focal moves sideways only (Y), and is not clamped to the lane (rule 4)', () => {
    const locked = act(INITIAL_STATE, { type: 'toggleLock', id: 'focal', currentX: -3.8 });
    const s = drag(locked, 'focal', -7.2, 70);
    expect(s.points.focal).toEqual({ locked: true, x: -7 });
    expect(s.focal).toEqual(INITIAL_STATE.focal);
  });

  it('an unlocked pin-part focal snaps to the nearest pin part in its row, then locks (Z)', () => {
    const pin = act(INITIAL_STATE, { type: 'setFocal', focal: { kind: 'pinPart', pin: 3, part: 'center' } });
    const target = pinPartPoint(2, 'insideBase', 'right', cfg).x;
    const s = drag(pin, 'focal', target + 0.1, 0);
    expect(s.focal).toEqual({ kind: 'pinPart', pin: 2, part: 'insideBase' });
    expect(s.points.focal.locked).toBe(true);
  });

  it('a dragged slide locks the laydown through the offset, or does nothing without one (M)', () => {
    expect(drag(INITIAL_STATE, 'slide', 20, -1)).toBe(INITIAL_STATE);
    const s = drag(act(INITIAL_STATE, { type: 'setLaydownOffset', value: 6 }), 'slide', 20.2, -1);
    expect(s.points.laydown).toEqual({ locked: true, x: 14 });
  });

  it('Kegel mode drags only the visual target distance and the focal pin', () => {
    const k = act(INITIAL_STATE, { type: 'setMode', mode: 'kegel' });
    expect(drag(k, 'exit', 5, 40)).toBe(k);
    expect(drag(k, 'visualTarget', 5, 12.2).visualTargetY).toBe(12);
    expect(drag(k, 'focal', pinPartPoint(2, 'center', 'right', cfg).x, 0).kegelFocal).toEqual({ pin: 2, part: 'center' });
  });

  it('non-finite drags are ignored', () => {
    expect(drag(INITIAL_STATE, 'exit', Number.NaN, 1)).toBe(INITIAL_STATE);
    expect(drag(INITIAL_STATE, 'exit', 1, Number.POSITIVE_INFINITY)).toBe(INITIAL_STATE);
  });
});

describe('tap a board (spec §6)', () => {
  it('gives the board to the active point and locks it', () => {
    const s = act(INITIAL_STATE, { type: 'setActive', id: 'laydown' }, { type: 'assignBoard', board: 31, cfg });
    expect(s.activePoint).toBe('laydown');
    expect(s.points.laydown).toEqual({ locked: true, x: 31 });
  });

  it('accepts boards off the lane (rule 4)', () => {
    const s = act(INITIAL_STATE, { type: 'setActive', id: 'focal' }, { type: 'assignBoard', board: -4, cfg });
    expect(s.points.focal).toEqual({ locked: true, x: -4 });
  });

  it('defaults to the visual target', () => {
    expect(calcReducer(INITIAL_STATE, { type: 'assignBoard', board: 20, cfg }).points.visualTarget).toEqual({ locked: true, x: 20 });
  });
});
