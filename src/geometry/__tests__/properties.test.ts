/** Property tests (spec §11b): fast-check, ≥ 1,000 runs each. */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG as cfg,
  MIRROR_PIN,
  PIN_NUMBERS,
  PIN_PARTS,
  POINT_IDS,
  compareAngles,
  displayAngle,
  displayBoard,
  displayDelta,
  feetChain,
  generateAlignments,
  kegelCanonical,
  lineThrough,
  locate,
  solve,
  xAt,
  type FocalSpec,
  type Hand,
  type LockState,
  type PointId,
  type SolveInput,
  type Solved,
} from '../index';
import { UNLOCKED, allFinite, lockedAt } from './helpers';

const RUNS = { numRuns: 1000 };
const MIN_GAP = 0.1; // decision Q

const xArb = fc.double({ min: -20, max: 60, noNaN: true, noDefaultInfinity: true });

/** VT y, PL and an off-lane focal y in (0, 65], with PL ≥ VT y + 0.1. */
const ysArb = fc
  .record({
    vtY: fc.double({ min: MIN_GAP, max: 65 - MIN_GAP, noNaN: true }),
    plFrac: fc.double({ min: 0, max: 1, noNaN: true }),
    focalY: fc.double({ min: MIN_GAP, max: 65, noNaN: true }),
  })
  .map(({ vtY, plFrac, focalY }) => ({ vtY, pl: vtY + MIN_GAP + plFrac * (65 - vtY - MIN_GAP), focalY }));

type Ys = { vtY: number; pl: number; focalY: number };

function yOf(id: PointId, ys: Ys): number {
  return id === 'laydown' ? cfg.laydownY : id === 'visualTarget' ? ys.vtY : id === 'exit' ? ys.pl : ys.focalY;
}

const pairArb = fc
  .tuple(fc.constantFrom(...POINT_IDS), fc.constantFrom(...POINT_IDS))
  .filter(([a, b]) => a !== b);

function inputFor(ys: Ys, locks: Partial<Record<PointId, number>>, hand: Hand = 'right', focal?: FocalSpec): SolveInput {
  const lock = (id: PointId): LockState => (locks[id] === undefined ? UNLOCKED : lockedAt(locks[id] as number));
  return {
    hand,
    patternLength: ys.pl,
    visualTargetY: ys.vtY,
    focal: focal ?? { kind: 'offLane', reference: { name: 'test object', y: ys.focalY } },
    points: { laydown: lock('laydown'), visualTarget: lock('visualTarget'), exit: lock('exit'), focal: lock('focal') },
  };
}

function solvedOrFail(input: SolveInput): Solved {
  const r = solve(input, cfg);
  if (r.status !== 'solved') throw new Error(`expected solved, got ${r.status}: ${JSON.stringify(r.issues)}`);
  return r;
}

function outputs(r: Solved): { id: PointId; x: number; y: number }[] {
  return POINT_IDS.flatMap((id) => {
    const p = r.points[id];
    return p.status === 'ok' ? [{ id, x: p.x.value, y: p.y.value }] : [];
  });
}

/** Line-comparison tolerance scaled to the magnitudes involved. */
function lineTol(x0: number, m: number): number {
  return 1e-9 * (1 + Math.abs(x0) + Math.abs(m) * 65);
}

describe('property tests (spec §11b)', () => {
  it('collinearity: every output point satisfies x = x0 + m·y within 1e-9', () => {
    fc.assert(
      fc.property(ysArb, pairArb, xArb, xArb, (ys, [a, b], xa, xb) => {
        fc.pre(Math.abs(yOf(a, ys) - yOf(b, ys)) >= MIN_GAP);
        const r = solvedOrFail(inputFor(ys, { [a]: xa, [b]: xb }));
        for (const p of outputs(r)) {
          expect(Math.abs(p.x - (r.line.x0 + r.line.m * p.y))).toBeLessThanOrEqual(1e-9);
        }
      }),
      RUNS,
    );
  });

  it('round trip: solving from any two output points gives back the same line', () => {
    fc.assert(
      fc.property(ysArb, pairArb, pairArb, xArb, xArb, (ys, [a, b], [c, d], xa, xb) => {
        fc.pre(Math.abs(yOf(a, ys) - yOf(b, ys)) >= MIN_GAP);
        fc.pre(Math.abs(yOf(c, ys) - yOf(d, ys)) >= MIN_GAP);
        const first = solvedOrFail(inputFor(ys, { [a]: xa, [b]: xb }));
        const xs = Object.fromEntries(outputs(first).map((p) => [p.id, p.x])) as Record<PointId, number>;
        const second = solvedOrFail(inputFor(ys, { [c]: xs[c], [d]: xs[d] }));
        const tol = lineTol(first.line.x0, first.line.m);
        expect(Math.abs(second.line.x0 - first.line.x0)).toBeLessThanOrEqual(tol);
        expect(Math.abs(second.line.m - first.line.m)).toBeLessThanOrEqual(tol);
      }),
      RUNS,
    );
  });

  it('handedness symmetry: lefty handed outputs equal righty; absolute outputs mirror (incl. pin parts)', () => {
    const pinFocal = fc.record({ pin: fc.constantFrom(...PIN_NUMBERS), part: fc.constantFrom(...PIN_PARTS) });
    fc.assert(
      fc.property(ysArb, xArb, xArb, fc.boolean(), pinFocal, (ys, xExit, xOther, usePin, { pin, part }) => {
        let right: Solved;
        let left: Solved;
        if (usePin) {
          // Locked pin-part focal: the lefty bowls at the mirrored pin, which is the same handed spot.
          const base = { ...ys, pl: Math.min(ys.pl, 59) };
          fc.pre(base.pl > base.vtY);
          right = solvedOrFail(inputFor(base, { exit: xExit, focal: 0 }, 'right', { kind: 'pinPart', pin, part }));
          left = solvedOrFail(inputFor(base, { exit: xExit, focal: 0 }, 'left', { kind: 'pinPart', pin: MIRROR_PIN[pin], part }));
        } else {
          right = solvedOrFail(inputFor(ys, { exit: xExit, visualTarget: xOther }, 'right'));
          left = solvedOrFail(inputFor(ys, { exit: xExit, visualTarget: xOther }, 'left'));
        }
        for (const id of POINT_IDS) {
          const r = right.points[id];
          const l = left.points[id];
          expect(r.status).toBe(l.status);
          if (r.status !== 'ok' || l.status !== 'ok') continue;
          expect(Math.abs(l.x.value - r.x.value)).toBeLessThanOrEqual(1e-9);
          expect(Math.abs(l.xAbs - (cfg.mirrorSum - r.xAbs))).toBeLessThanOrEqual(1e-9);
          expect(r.xAbs).toBe(r.x.value);
        }
      }),
      RUNS,
    );
  });

  it('target distance invariance: moving the VT along the line and re-solving keeps the line', () => {
    fc.assert(
      fc.property(ysArb, xArb, xArb, fc.double({ min: 0, max: 1, noNaN: true }), (ys, xExit, xVt, frac) => {
        const first = solvedOrFail(inputFor(ys, { exit: xExit, visualTarget: xVt }));
        const vtY2 = MIN_GAP + frac * (ys.pl - 2 * MIN_GAP);
        fc.pre(vtY2 > 0 && ys.pl - vtY2 >= MIN_GAP);
        const second = solvedOrFail(
          inputFor({ ...ys, vtY: vtY2 }, { exit: xExit, visualTarget: xAt(first.line, vtY2) }),
        );
        const tol = lineTol(first.line.x0, first.line.m);
        expect(Math.abs(second.line.x0 - first.line.x0)).toBeLessThanOrEqual(tol);
        expect(Math.abs(second.line.m - first.line.m)).toBeLessThanOrEqual(tol);
      }),
      RUNS,
    );
  });

  it('no clamping: off-lane inputs give off-lane outputs, labeled, never NaN or Infinity', () => {
    fc.assert(
      fc.property(ysArb, pairArb, xArb, xArb, (ys, [a, b], xa, xb) => {
        fc.pre(Math.abs(yOf(a, ys) - yOf(b, ys)) >= MIN_GAP);
        const r = solvedOrFail(inputFor(ys, { [a]: xa, [b]: xb }));
        expect(allFinite(r)).toBe(true);
        for (const p of outputs(r)) {
          const expected = p.id === a ? xa : p.id === b ? xb : xAt(r.line, p.y);
          expect(p.x).toBe(expected); // unclamped
          const onLane = p.x >= cfg.ballSideEdgeX && p.x <= cfg.farEdgeX;
          expect(locate(p.x, cfg).zone === 'lane').toBe(onLane);
          const out = r.points[p.id];
          expect(out.status === 'ok' && out.location.zone === 'lane').toBe(onLane);
        }
      }),
      RUNS,
    );
  });

  describe('validation totality: every input returns a result or a structured error; nothing throws', () => {
    const anyNum = fc.oneof(
      fc.double(),
      fc.constantFrom(NaN, Infinity, -Infinity, 0, -0, 1e308, -1e308, 1e-300),
      xArb,
    );
    const maybeNum = fc.oneof(anyNum, fc.constant(null));
    const hand = fc.constantFrom('right', 'left', 'sideways') as fc.Arbitrary<Hand>;
    const focal: fc.Arbitrary<FocalSpec> = fc.oneof(
      fc.record({ kind: fc.constant('pinPart' as const), pin: fc.constantFrom(...PIN_NUMBERS), part: fc.constantFrom(...PIN_PARTS) }),
      fc.constant({ kind: 'deckBoard' as const }),
      anyNum.map((y) => ({ kind: 'deckBoard' as const, y })),
      fc.constant({ kind: 'offLane' as const }),
      anyNum.map((y) => ({ kind: 'offLane' as const, reference: { name: 'x', y } })),
    );
    const lock: fc.Arbitrary<LockState> = fc.record({ locked: fc.boolean(), x: maybeNum });
    const primary = fc.option(fc.tuple(fc.constantFrom(...POINT_IDS), fc.constantFrom(...POINT_IDS)), { nil: undefined });
    const solveInput: fc.Arbitrary<SolveInput> = fc
      .record({
        hand,
        patternLength: maybeNum,
        visualTargetY: anyNum,
        focal,
        points: fc.record({ laydown: lock, visualTarget: lock, exit: lock, focal: lock }),
        primary,
      })
      .map(({ primary: p, ...rest }) => (p === undefined ? rest : { ...rest, primary: p }));

    const STATUSES = ['solved', 'underLocked', 'invalid', 'missing'];

    it('solve', () => {
      fc.assert(
        fc.property(solveInput, (input) => {
          const r = solve(input, cfg);
          expect(STATUSES).toContain(r.status);
          expect(allFinite(r)).toBe(true);
        }),
        RUNS,
      );
    });

    it('lineThrough', () => {
      fc.assert(
        fc.property(anyNum, anyNum, anyNum, anyNum, (x1, y1, x2, y2) => {
          const r = lineThrough({ x: x1, y: y1 }, { x: x2, y: y2 }, cfg);
          expect(typeof r.ok).toBe('boolean');
          expect(allFinite(r)).toBe(true);
        }),
        RUNS,
      );
    });

    it('feetChain', () => {
      fc.assert(
        fc.property(anyNum, fc.boolean(), maybeNum, maybeNum, (v, fromSlide, laydownOffset, drift) => {
          const anchor = fromSlide ? { from: 'slide' as const, slide: v } : { from: 'laydown' as const, laydown: v };
          const r = feetChain({ anchor, laydownOffset, drift }, cfg);
          expect(typeof r.ok).toBe('boolean');
          expect(allFinite(r)).toBe(true);
        }),
        RUNS,
      );
    });

    it('kegelCanonical', () => {
      fc.assert(
        fc.property(hand, anyNum, anyNum, maybeNum, fc.constantFrom(...PIN_NUMBERS), fc.constantFrom(...PIN_PARTS), (h, pl, vtY, drift, pin, part) => {
          const r = kegelCanonical({ hand: h, patternLength: pl, visualTargetY: vtY, drift, focal: { pin, part } }, cfg);
          expect(typeof r.ok).toBe('boolean');
          expect(allFinite(r)).toBe(true);
        }),
        RUNS,
      );
    });

    it('generateAlignments', () => {
      fc.assert(
        fc.property(hand, anyNum, maybeNum, anyNum, focal, maybeNum, fc.array(anyNum, { maxLength: 5 }), (h, pl, exitBoard, vtY, f, laydownOffset, slides) => {
          const r = generateAlignments({ hand: h, patternLength: pl, exitBoard, visualTargetY: vtY, focal: f, laydownOffset, slides }, cfg);
          expect(typeof r.ok).toBe('boolean');
          expect(allFinite(r)).toBe(true);
        }),
        RUNS,
      );
    });

    it('compareAngles', () => {
      fc.assert(
        fc.property(hand, anyNum, anyNum, anyNum, focal, anyNum, maybeNum, fc.array(anyNum, { maxLength: 3 }), (h, pl, exitBoard, vtY, f, laydown, laydownOffset, deltas) => {
          const r = compareAngles({ hand: h, patternLength: pl, exitBoard, visualTargetY: vtY, focal: f, laydown, laydownOffset, deltas }, cfg);
          expect(typeof r.ok).toBe('boolean');
          expect(allFinite(r)).toBe(true);
        }),
        RUNS,
      );
    });

    it('display', () => {
      fc.assert(
        fc.property(anyNum, (v) => {
          for (const d of [displayBoard(v, cfg), displayDelta(v, cfg), displayAngle(v, cfg)]) {
            expect(typeof d.shown).toBe('string');
            expect(d.shown).not.toMatch(/NaN|Infinity/);
            expect(allFinite(d)).toBe(true);
          }
        }),
        RUNS,
      );
    });
  });
});
