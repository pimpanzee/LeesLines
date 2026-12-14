import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG as cfg } from '../../geometry/index';
import { buildScene } from '../lane/markers';
import { calcReducer, computeCalc, INITIAL_STATE, type CalcState } from '../state/calculator';

describe('calculator state', () => {
  it('opens on golden test T3 (decision AA)', () => {
    const view = computeCalc(INITIAL_STATE, cfg);
    expect(view.mode).toBe('extended');
    if (view.mode !== 'extended' || view.solve.status !== 'solved') throw new Error('not solved');
    const f = view.solve.points.focal;
    expect(f.status === 'ok' && f.x.value).toBeCloseTo(-3.8, 9);
    expect(INITIAL_STATE.isExample).toBe(true);
  });

  it('locks a point where it is, and unlocking clears it', () => {
    const locked = calcReducer(INITIAL_STATE, { type: 'toggleLock', id: 'laydown', currentX: 34.6 });
    expect(locked.points.laydown).toEqual({ locked: true, x: 34.6 });
    expect(locked.isExample).toBe(false);
    const unlocked = calcReducer(locked, { type: 'toggleLock', id: 'laydown', currentX: 34.6 });
    expect(unlocked.points.laydown).toEqual({ locked: false, x: null });
  });

  it('drops a primary pair once one of its points is unlocked', () => {
    let s: CalcState = calcReducer(INITIAL_STATE, { type: 'toggleLock', id: 'laydown', currentX: 28 });
    s = calcReducer(s, { type: 'setPrimary', primary: ['laydown', 'exit'] });
    expect(s.primary).toEqual(['laydown', 'exit']);
    s = calcReducer(s, { type: 'toggleLock', id: 'laydown', currentX: null });
    expect(s.primary).toBeNull();
  });

  it('sets the visual target distance from the chosen arrow', () => {
    expect(calcReducer(INITIAL_STATE, { type: 'pickArrow', board: 25, cfg }).visualTargetY).toBe(14);
    expect(calcReducer(INITIAL_STATE, { type: 'pickArrow', board: 20, cfg }).visualTargetY).toBe(15);
    expect(calcReducer(INITIAL_STATE, { type: 'pickArrow', board: 21, cfg })).toBe(INITIAL_STATE);
  });

  it('keeps the example label when only the view changes', () => {
    expect(calcReducer(INITIAL_STATE, { type: 'setTrueScale', value: true }).isExample).toBe(true);
  });

  it('computes feet from the solved laydown with session offset and drift', () => {
    const s = calcReducer(calcReducer(INITIAL_STATE, { type: 'setLaydownOffset', value: 3 }), { type: 'setDrift', value: -5 });
    const view = computeCalc(s, cfg);
    if (view.mode !== 'extended' || !view.feet?.ok) throw new Error('no feet');
    const { slide, start } = view.feet.value;
    expect(slide.status === 'ok' && slide.value.value).toBeCloseTo(37.6, 9);
    expect(start.status === 'ok' && start.value.value).toBeCloseTo(42.6, 9);
  });
});

describe('lane scene', () => {
  it('draws the four points, the focal hollow when off the lane, and lock state', () => {
    const scene = buildScene(INITIAL_STATE, computeCalc(INITIAL_STATE, cfg), cfg);
    const byId = Object.fromEntries(scene.markers.map((m) => [m.id, m]));
    expect(Object.keys(byId).sort()).toEqual(['exit', 'focal', 'laydown', 'visualTarget']);
    expect(byId.focal?.solid).toBe(false);
    expect(byId.exit?.solid).toBe(true);
    expect(byId.exit?.locked).toBe(true);
    expect(byId.laydown?.locked).toBe(false);
    expect(scene.line?.exit).not.toBeNull();
  });

  it('adds the slide marker only once the laydown offset is known', () => {
    const s = calcReducer(INITIAL_STATE, { type: 'setLaydownOffset', value: 3 });
    const scene = buildScene(s, computeCalc(s, cfg), cfg);
    expect(scene.markers.find((m) => m.id === 'slide')?.x).toBeCloseTo(37.6, 9);
  });

  it('shows the Kegel slide in Kegel mode', () => {
    const s = calcReducer(calcReducer(INITIAL_STATE, { type: 'setMode', mode: 'kegel' }), { type: 'setPatternLength', value: 43 });
    const scene = buildScene(s, computeCalc(s, cfg), cfg);
    expect(scene.markers.find((m) => m.id === 'slide')?.x).toBe(18);
  });

  it('draws nothing when the line cannot be built', () => {
    const s = calcReducer(INITIAL_STATE, { type: 'toggleLock', id: 'exit', currentX: null });
    const scene = buildScene(s, computeCalc(s, cfg), cfg);
    expect(scene.markers).toHaveLength(0);
    expect(scene.line).toBeNull();
  });
});
