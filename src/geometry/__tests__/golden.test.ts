/**
 * Golden tests T1–T14 (spec §11a). Tolerance ±0.01 boards.
 * FIXED once Phase 1 is approved: never edit this file afterwards (CLAUDE.md rule 3).
 * All values are handed coordinates unless named "absolute".
 */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG as cfg,
  compareAngles,
  displayBoard,
  displayDelta,
  feetChain,
  generateAlignments,
  kegelCanonical,
  kegelExitBoard,
  lineThrough,
  pointX,
  solve,
  type SolveInput,
  type Solved,
} from '../index';
import { UNLOCKED, allFinite, expectClose, hasNoNumbersOutsideIssues, lockedAt } from './helpers';

/** Line from exit (exitX, exitY) and visual target (vtX, vtY); bare-board focal at y = 60. */
function exitVt(exitX: number, exitY: number, vtX: number, vtY: number, hand: 'right' | 'left' = 'right'): SolveInput {
  return {
    hand,
    patternLength: exitY,
    visualTargetY: vtY,
    focal: { kind: 'offLane' },
    points: { laydown: UNLOCKED, visualTarget: lockedAt(vtX), exit: lockedAt(exitX), focal: UNLOCKED },
  };
}

function solved(input: SolveInput): Solved {
  const r = solve(input, cfg);
  expect(r.status).toBe('solved');
  expect(allFinite(r)).toBe(true);
  return r as Solved;
}

function abs(r: Solved, id: 'exit' | 'visualTarget' | 'focal' | 'laydown'): number {
  const p = r.points[id];
  if (p.status !== 'ok') throw new Error(`${id} missing`);
  return p.xAbs;
}

describe('golden tests (spec §11a)', () => {
  it('T1 Kegel canonical, PL 43: VT at 15 ft = 11.81, Kegel slide = 18', () => {
    const r = kegelCanonical(
      { hand: 'right', patternLength: 43, focal: { pin: 3, part: 'outsideEdge' }, visualTargetY: 15 },
      cfg,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(allFinite(r)).toBe(true);
    expectClose(r.value.exit.value, 12);
    expect(r.value.exit.source).toBe('kegelDefault');
    const line = r.value.line;
    expectClose(pointX(line, 'focal'), 12.122);
    const focal = line.points.focal;
    expect(focal.status === 'ok' && focal.y.value).toBeCloseTo(60.866, 2);
    expectClose(pointX(line, 'visualTarget'), 11.81);
    expectClose(r.value.slide.value, 18);
    expect(r.value.slide.source).toBe('kegelDefault');
    // Decision K: line's laydown (11.71) vs Kegel's assumed laydown (12).
    expectClose(r.value.laydownGap.value, -0.29);
  });

  it('T2 conventional inside line: focal 0.20 in the ball-side gutter, laydown 26.60, m −0.44, 2.23°', () => {
    const r = solved({ ...exitVt(9, 40, 20, 15), focal: { kind: 'deckBoard' } });
    expectClose(pointX(r, 'focal'), 0.2);
    const focal = r.points.focal;
    expect(focal.status === 'ok' && focal.location).toMatchObject({ zone: 'gutter', side: 'ballSide' });
    if (focal.status === 'ok' && focal.location.zone === 'gutter') expectClose(focal.location.pastEdge, 0.3);
    expectClose(pointX(r, 'laydown'), 26.6);
    expectClose(r.line.m, -0.44);
    expectClose(r.angle.degrees, 2.23);
  });

  it('T3 deep inside: focal −3.80 in the ball-side gutter, 4.30 past the edge; laydown 34.60; 3.25°', () => {
    const r = solved(exitVt(9, 40, 25, 15));
    expectClose(pointX(r, 'focal'), -3.8);
    const focal = r.points.focal;
    expect(focal.status === 'ok' && focal.location).toMatchObject({ zone: 'gutter', side: 'ballSide' });
    if (focal.status === 'ok' && focal.location.zone === 'gutter') expectClose(focal.location.pastEdge, 4.3);
    expect(focal.status === 'ok' && focal.locationLabel).toBe('ball-side gutter');
    const info = r.issues.find((i) => i.code === 'POINT_OFF_LANE');
    expect(info?.severity).toBe('info');
    expect(info?.message).toContain('4.3 boards into the ball-side gutter');
    expectClose(pointX(r, 'laydown'), 34.6);
    expectClose(r.angle.degrees, 3.25);
  });

  it('T4 20 ft visual target: focal −2.67, laydown 37.33, 3.38°', () => {
    const r = solved(exitVt(10, 41, 24, 20));
    expectClose(pointX(r, 'focal'), -2.67);
    expectClose(pointX(r, 'laydown'), 37.33);
    expectClose(r.angle.degrees, 3.38);
  });

  it('T5 left-handed mirror of T3: same handed outputs; absolute exit 31, VT 15, focal 43.80', () => {
    const right = solved(exitVt(9, 40, 25, 15, 'right'));
    const left = solved(exitVt(9, 40, 25, 15, 'left'));
    for (const id of ['laydown', 'visualTarget', 'exit', 'focal'] as const) {
      expect(pointX(left, id)).toBe(pointX(right, id));
    }
    expect(left.line).toEqual(right.line);
    expectClose(abs(left, 'exit'), 31);
    expectClose(abs(left, 'visualTarget'), 15);
    expectClose(abs(left, 'focal'), 43.8);
  });

  it('T6 target distance invariance on T2\'s line: VT at 20 ft = 17.80, at 12 ft = 21.32', () => {
    const t2 = solved(exitVt(9, 40, 20, 15));
    const laydown = pointX(t2, 'laydown') as number;
    for (const [vtY, expected] of [
      [20, 17.8],
      [12, 21.32],
    ] as const) {
      const r = solved({
        hand: 'right',
        patternLength: 40,
        visualTargetY: vtY,
        focal: { kind: 'offLane' },
        points: { laydown: lockedAt(laydown), visualTarget: UNLOCKED, exit: lockedAt(9), focal: UNLOCKED },
      });
      expectClose(pointX(r, 'visualTarget'), expected);
      expectClose(r.line.m, t2.line.m);
      expectClose(r.line.x0, t2.line.x0);
    }
  });

  it('T7 pattern length → Kegel exit board: 35, 40, 43, 47 → 4, 9, 12, 16', () => {
    for (const [pl, board] of [
      [35, 4],
      [40, 9],
      [43, 12],
      [47, 16],
    ] as const) {
      const r = kegelExitBoard(pl, cfg);
      expect(r.ok).toBe(true);
      if (r.ok) expectClose(r.value.value, board);
    }
  });

  it('T8 compare angles: T2 with laydown +5 to 31.6, exit fixed → VT 23.125 (moves 3.125), focal −2.30', () => {
    const t2 = solved(exitVt(9, 40, 20, 15));
    const r = compareAngles(
      {
        hand: 'right',
        patternLength: 40,
        exitBoard: 9,
        visualTargetY: 15,
        focal: { kind: 'offLane' },
        laydown: pointX(t2, 'laydown') as number,
        deltas: [5],
      },
      cfg,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(allFinite(r)).toBe(true);
    const row = r.value.rows[0];
    expect(row).toBeDefined();
    if (!row) return;
    expectClose(row.laydown.value, 31.6);
    expectClose(row.visualTarget.value, 23.125);
    expectClose(row.visualTargetDelta.value, 3.125);
    expectClose(r.value.feetToEyesRatio.value, 0.625);
    expectClose(row.visualTargetDelta.value, 5 * r.value.feetToEyesRatio.value);
    expectClose(row.focal.value, -2.3);
  });

  it('T9 invalid input: two points with equal y → structured error, no NaN', () => {
    const line = lineThrough({ x: 9, y: 40 }, { x: 20, y: 40 }, cfg);
    expect(line.ok).toBe(false);
    expect(!line.ok && line.kind).toBe('invalid');
    expect(!line.ok && line.issues.some((i) => i.code === 'SAME_Y' && i.severity === 'error')).toBe(true);
    expect(allFinite(line)).toBe(true);

    const r = solve(exitVt(9, 40, 20, 40), cfg);
    expect(r.status).toBe('invalid');
    expect(r.issues.some((i) => i.code === 'SAME_Y' && i.severity === 'error')).toBe(true);
    expect(allFinite(r)).toBe(true);
    expect(hasNoNumbersOutsideIssues(r as unknown as Record<string, unknown>)).toBe(true);
  });

  it('T10 missing measurement: generator without a laydown offset → "missing: laydown offset", no numbers', () => {
    const r = generateAlignments(
      { hand: 'right', patternLength: 40, visualTargetY: 15, focal: { kind: 'offLane' } },
      cfg,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.kind).toBe('missing');
    if (r.kind !== 'missing') return;
    expect(r.missing).toEqual(['laydownOffset']);
    expect(r.message).toBe('missing: laydown offset');
    expect(hasNoNumbersOutsideIssues(r as unknown as Record<string, unknown>)).toBe(true);
  });

  it('T11 laydown sanity: slide 26, laydown offset −2 → warning "laydown inside slide foot"', () => {
    const r = feetChain({ anchor: { from: 'slide', slide: 26 }, laydownOffset: -2 }, cfg);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const laydown = r.value.laydown;
    expect(laydown.status === 'ok' && laydown.value.value).toBe(28);
    const w = r.issues.find((i) => i.code === 'LAYDOWN_INSIDE_SLIDE');
    expect(w?.severity).toBe('warning');
    expect(w?.message.toLowerCase()).toContain('laydown inside slide foot');
  });

  it('T12 under-locked: only the exit point locked → "needs one more locked point", no numbers', () => {
    const r = solve(
      {
        hand: 'right',
        patternLength: 40,
        visualTargetY: 15,
        focal: { kind: 'offLane' },
        points: { laydown: UNLOCKED, visualTarget: UNLOCKED, exit: lockedAt(9), focal: UNLOCKED },
      },
      cfg,
    );
    expect(r.status).toBe('underLocked');
    if (r.status !== 'underLocked') return;
    expect(r.needed).toBe(1);
    expect(r.message.toLowerCase()).toBe('needs one more locked point');
    expect(r.locked).toEqual(['exit']);
    const { needed: _needed, ...rest } = r;
    void _needed;
    expect(hasNoNumbersOutsideIssues(rest as unknown as Record<string, unknown>)).toBe(true);
  });

  it("T13 over-locked residual: T2's exit and VT plus laydown locked at 28.0 → T2's line, residual +1.40", () => {
    const t2 = solved(exitVt(9, 40, 20, 15));
    const r = solved({ ...exitVt(9, 40, 20, 15), points: { ...exitVt(9, 40, 20, 15).points, laydown: lockedAt(28) } });
    expect(r.primary).toEqual(['exit', 'visualTarget']);
    expectClose(r.line.m, t2.line.m);
    expectClose(r.line.x0, t2.line.x0);
    const res = r.residuals.find((x) => x.id === 'laydown');
    expect(res).toBeDefined();
    expectClose(res?.signed, 1.4);
    expect(displayDelta(res?.signed ?? NaN, cfg).shown).toBe('1.4');
  });

  it('T14 display rounding: 23.125 displays 23.0; exact view shows 23.125', () => {
    const d = displayBoard(23.125, cfg);
    expect(d.shown).toBe('23.0');
    expect(d.exact).toBe(23.125);
  });
});
