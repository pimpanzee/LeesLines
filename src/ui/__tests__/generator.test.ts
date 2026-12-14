import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG as cfg } from '../../geometry/index';
import { calcReducer, computeCalc, INITIAL_STATE, type CalcAction, type CalcState } from '../state/calculator';
import { computeCompare, computeGenerator, genReducer, initialGenState } from '../state/generator';

const act = (s: CalcState, ...a: CalcAction[]) => a.reduce(calcReducer, s);
/** Golden T2: exit (9, 40), VT (20, 15). */
const T2 = act(INITIAL_STATE, { type: 'setPointX', id: 'visualTarget', x: 20 });

describe('generator state (spec §7)', () => {
  it('defaults to slides 25, 30, 35, 40 and the Kegel exit', () => {
    expect(initialGenState(cfg)).toEqual({ slides: [25, 30, 35, 40], exitBoard: null });
  });

  it('names the missing laydown offset and computes nothing (T10)', () => {
    const r = computeGenerator(INITIAL_STATE, initialGenState(cfg), cfg);
    expect(r.ok).toBe(false);
    if (!r.ok && r.kind === 'missing') expect(r.message).toBe('missing: laydown offset');
  });

  it('builds one row per slide through the Kegel exit; slide 40 warns off the approach (S)', () => {
    const s = act(INITIAL_STATE, { type: 'setLaydownOffset', value: 6 });
    const r = computeGenerator(s, initialGenState(cfg), cfg);
    if (!r.ok) throw new Error('expected rows');
    expect(r.value.exit.value).toBe(9);
    expect(r.value.rows.map((row) => row.laydown.value)).toEqual([19, 24, 29, 34]);
    expect(r.value.rows.map((row) => row.issues.some((i) => i.code === 'OFF_APPROACH'))).toEqual([false, false, false, true]);
  });

  it('uses the exit override and Kegel mode pin focal', () => {
    const s = act(INITIAL_STATE, { type: 'setLaydownOffset', value: 6 }, { type: 'setMode', mode: 'kegel' });
    const r = computeGenerator(s, genReducer(initialGenState(cfg), { type: 'setExitBoard', value: 12 }), cfg);
    if (!r.ok) throw new Error('expected rows');
    expect(r.value.exit.value).toBe(12);
    const first = r.value.rows[0]?.result;
    expect(first?.status === 'solved' && first.focal.label).toMatch(/3-pin/);
  });

  it('edits the slide list; a blank slide is a structured error, not a guess', () => {
    let g = genReducer(initialGenState(cfg), { type: 'addSlide' });
    expect(g.slides).toEqual([25, 30, 35, 40, 45]);
    g = genReducer(g, { type: 'removeSlide', index: 0 });
    g = genReducer(g, { type: 'setSlide', index: 0, value: null });
    expect(g.slides[0]).toBeNaN();
    const r = computeGenerator(act(INITIAL_STATE, { type: 'setLaydownOffset', value: 6 }), g, cfg);
    expect(r.ok === false && r.kind).toBe('invalid');
    expect(genReducer(g, { type: 'resetSlides', cfg }).slides).toEqual([25, 30, 35, 40]);
  });
});

describe('compare on the calculator line (spec §7, decision R)', () => {
  it('reproduces T8 from T2: VT 23.125, focal −2.30, ratio 0.625', () => {
    const v = computeCompare(T2, computeCalc(T2, cfg), cfg);
    if (v.status !== 'computed' || !v.result.ok) throw new Error('expected a comparison');
    const plus = v.result.value.rows.find((r) => r.laydownDelta === 5);
    expect(v.result.value.base.laydown.value).toBeCloseTo(26.6, 9);
    expect(plus?.visualTarget.value).toBeCloseTo(23.125, 9);
    expect(plus?.focal.value).toBeCloseTo(-2.3, 9);
    expect(plus?.visualTargetDelta.value).toBeCloseTo(3.125, 9);
    expect(v.result.value.feetToEyesRatio.value).toBeCloseTo(0.625, 12);
    expect(plus?.slide.status).toBe('missing');
  });

  it('shows the slide once the offset is set', () => {
    const s = act(T2, { type: 'setLaydownOffset', value: -2 });
    const v = computeCompare(s, computeCalc(s, cfg), cfg);
    if (v.status !== 'computed' || !v.result.ok) throw new Error('expected a comparison');
    const base = v.result.value.base.slide;
    expect(base.status === 'ok' && base.value.value).toBeCloseTo(24.6, 9);
  });

  it('needs a calculator line first', () => {
    const s = act(INITIAL_STATE, { type: 'toggleLock', id: 'exit', currentX: 9 });
    const v = computeCompare(s, computeCalc(s, cfg), cfg);
    expect(v.status).toBe('noLine');
  });

  it('works on the Kegel line too', () => {
    const s = act(INITIAL_STATE, { type: 'setMode', mode: 'kegel' });
    expect(computeCompare(s, computeCalc(s, cfg), cfg).status).toBe('computed');
  });
});

describe('use this line (decision AF)', () => {
  it('locks exactly the laydown and exit, in Extended mode, with the row focal', () => {
    const k = act(INITIAL_STATE, { type: 'setMode', mode: 'kegel' }, { type: 'setPrimary', primary: ['exit', 'visualTarget'] });
    const s = calcReducer(k, { type: 'useLine', laydown: 24, exit: 9, focal: { kind: 'pinPart', pin: 3, part: 'outsideEdge' } });
    expect(s.mode).toBe('extended');
    expect(s.primary).toBeNull();
    expect(s.points).toEqual({
      laydown: { locked: true, x: 24 },
      visualTarget: { locked: false, x: null },
      exit: { locked: true, x: 9 },
      focal: { locked: false, x: null },
    });
    expect(s.focal).toEqual({ kind: 'pinPart', pin: 3, part: 'outsideEdge' });
    const view = computeCalc(s, cfg);
    expect(view.mode === 'extended' && view.solve.status).toBe('solved');
  });
});
