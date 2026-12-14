/** Unit tests per module, beyond the golden and property tests. */
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG as cfg,
  DEFAULT_PRIMARY_ORDER,
  compareAngles,
  displayAngle,
  displayBoard,
  displayBoardAbsolute,
  displayDelta,
  displayRatio,
  feetChain,
  feetToEyesRatio,
  formatExact,
  nearestPinPart,
  generateAlignments,
  kegelExitBoard,
  laydownFromSlide,
  launchAngle,
  locate,
  locationLabel,
  pinCenter,
  pinPartPoint,
  pinRowY,
  pinZoneAt,
  resolveFocal,
  selectPrimaryPair,
  slideFromStart,
  solve,
  startFromSlide,
  toAbsolute,
  toHanded,
  type LaneConfig,
  type SolveInput,
} from '../index';
import { UNLOCKED, allFinite, expectClose, lockedAt } from './helpers';

const t2: SolveInput = {
  hand: 'right',
  patternLength: 40,
  visualTargetY: 15,
  focal: { kind: 'offLane' },
  points: { laydown: UNLOCKED, visualTarget: lockedAt(20), exit: lockedAt(9), focal: UNLOCKED },
};

describe('config', () => {
  it('derives the §4 constants', () => {
    expectClose(cfg.boardWidthIn, 1.0641, 0.0001);
    expectClose(cfg.gutterWidthIn / cfg.boardWidthIn, 8.69);
    expect(cfg.cappingWidthIn).toBeNull();
    expect(cfg.pinDeckEndY).toBeNull();
    expect(cfg.arrowDistanceFt).toHaveLength(cfg.arrowBoards.length);
  });
});

describe('coords', () => {
  it('mirrors for lefties only', () => {
    expect(toAbsolute(9, 'right', cfg)).toBe(9);
    expect(toAbsolute(9, 'left', cfg)).toBe(31);
    expect(toHanded(toAbsolute(-3.8, 'left', cfg), 'left', cfg)).toBeCloseTo(-3.8, 12);
  });

  it('counts the lane edges as on the lane', () => {
    expect(locate(0.5, cfg).zone).toBe('lane');
    expect(locate(39.5, cfg).zone).toBe('lane');
    expect(locate(0.49, cfg)).toMatchObject({ zone: 'gutter', side: 'ballSide' });
    expect(locate(39.51, cfg)).toMatchObject({ zone: 'gutter', side: 'farSide' });
  });

  it('measures distance past the edge from the lane edge (decision D)', () => {
    const loc = locate(-3.8, cfg);
    expect(loc.zone).toBe('gutter');
    if (loc.zone === 'gutter') expectClose(loc.pastEdge, 4.3);
  });

  it('labels beyond the gutter as a named gap while capping is unset (decision F)', () => {
    const loc = locate(-9, cfg);
    expect(loc).toMatchObject({ zone: 'beyondGutter', side: 'ballSide', missing: 'cappingWidth' });
    expect(locationLabel(loc)).toContain('capping width not set');
  });

  it('separates capping and adjacent lane once capping is set', () => {
    const withCapping: LaneConfig = { ...cfg, cappingWidthIn: 3 * cfg.boardWidthIn };
    // gutter ends 8.69 boards past the edge (x ≈ −8.19); capping is 3 boards more.
    expect(locate(-9, withCapping).zone).toBe('capping');
    expect(locate(-12, withCapping).zone).toBe('adjacentLane');
    expect(locate(52, withCapping)).toMatchObject({ zone: 'adjacentLane', side: 'farSide' });
  });
});

describe('line', () => {
  it('reports a signed slope and an unsigned angle', () => {
    const a = launchAngle({ x0: 26.6, m: -0.44 }, cfg);
    expect(a.signedM).toBe(-0.44);
    expect(a.boardsPerFt).toBe(0.44);
    expect(launchAngle({ x0: 0, m: 0.44 }, cfg).degrees).toBeCloseTo(a.degrees, 12);
  });
});

describe('pins', () => {
  it('matches the §4 pin centers for righties', () => {
    expectClose(pinCenter(3, 'right', cfg).x, 14.361);
    expectClose(pinCenter(6, 'right', cfg).x, 8.723);
    expectClose(pinCenter(10, 'right', cfg).x, 3.084);
    expect(pinCenter(1, 'right', cfg)).toEqual({ x: 20, y: 60 });
  });

  it('puts the rows at 60, 60.866, 61.732, 62.598', () => {
    expectClose(pinRowY(1, cfg), 60);
    expectClose(pinRowY(3, cfg), 60.866);
    expectClose(pinRowY(5, cfg), 61.732);
    expectClose(pinRowY(7, cfg), 62.598);
  });

  it('places outside toward the ball-side gutter for every pin (decision I)', () => {
    expectClose(pinPartPoint(3, 'outsideEdge', 'right', cfg).x, 12.122);
    expectClose(pinPartPoint(3, 'insideEdge', 'right', cfg).x, 16.601);
    const two = pinCenter(2, 'right', cfg).x;
    expect(pinPartPoint(2, 'outsideEdge', 'right', cfg).x).toBeLessThan(two);
  });

  it('puts the base at center ± 1 board (decision G)', () => {
    const c = pinCenter(6, 'right', cfg).x;
    expectClose(pinPartPoint(6, 'outsideBase', 'right', cfg).x, c - 1);
    expectClose(pinPartPoint(6, 'insideBase', 'right', cfg).x, c + 1);
  });

  it("mirrors physical pins for lefties: a lefty's 2-pin is at handed 14.361", () => {
    expectClose(pinCenter(2, 'left', cfg).x, 14.361);
    expectClose(pinCenter(10, 'left', cfg).x, pinCenter(7, 'right', cfg).x);
  });

  it('labels pin zones (center ± 3) with nearest center winning', () => {
    expect(pinZoneAt(12.12, pinRowY(3, cfg), 'right', cfg)?.pin).toBe(3);
    expect(pinZoneAt(14.4, pinRowY(3, cfg), 'right', cfg)?.withinBase).toBe(true);
    expect(pinZoneAt(20, pinRowY(3, cfg), 'right', cfg)).toBeNull(); // between the 2 and 3 pins
    // Off-row y: all pins compete. 11.5 is in both the 6-pin and 3-pin zones;
    // the 6-pin center (8.72, 2.78 away) is nearer than the 3-pin's (14.36, 2.86 away).
    expect(pinZoneAt(11.5, 60.4, 'right', cfg)?.pin).toBe(6);
  });
});

describe('focal', () => {
  it('uses the pin row y for pin parts', () => {
    const r = resolveFocal({ kind: 'pinPart', pin: 7, part: 'center' }, 'right', cfg);
    expect(r.ok && r.value.ySource).toBe('pinRow');
    if (r.ok) expectClose(r.value.y, 62.598);
  });

  it('assumes 60 for a deck board without y, with an info note', () => {
    const r = resolveFocal({ kind: 'deckBoard' }, 'right', cfg);
    expect(r.ok && r.value).toMatchObject({ y: 60, ySource: 'assumed' });
    expect(r.issues.some((i) => i.code === 'FOCAL_Y_ASSUMED')).toBe(true);
  });

  it('rejects a deck y before the headpin, and past the deck end once set', () => {
    expect(resolveFocal({ kind: 'deckBoard', y: 59 }, 'right', cfg).ok).toBe(false);
    expect(resolveFocal({ kind: 'deckBoard', y: 70 }, 'right', cfg).ok).toBe(true); // deck end unset
    expect(resolveFocal({ kind: 'deckBoard', y: 70 }, 'right', { ...cfg, pinDeckEndY: 63 }).ok).toBe(false);
  });

  it('labels an unnamed off-lane focal as assumed y', () => {
    const r = resolveFocal({ kind: 'offLane' }, 'right', cfg);
    expect(r.issues[0]?.message).toBe('Assumed y, pick a real object for accuracy');
    const named = resolveFocal({ kind: 'offLane', reference: { name: "next lane's 10-pin", y: 62.598 } }, 'right', cfg);
    expect(named.ok && named.value).toMatchObject({ ySource: 'user', label: "next lane's 10-pin" });
  });
});

describe('feet chain (decision A: drift > 0 means toward the far gutter)', () => {
  it('start = slide − drift: start 30, slide 25 is drift −5', () => {
    const r = startFromSlide(25, -5);
    expect(r.status === 'ok' && r.value.value).toBe(30);
    const back = slideFromStart(30, -5);
    expect(back.status === 'ok' && back.value.value).toBe(25);
  });

  it('names missing measurements instead of guessing', () => {
    expect(laydownFromSlide(26, undefined)).toMatchObject({ status: 'missing', missing: 'laydownOffset', message: 'missing: laydown offset' });
    expect(startFromSlide(26, null)).toMatchObject({ status: 'missing', missing: 'drift' });
  });

  it('computes the links it can and leaves the rest as gaps', () => {
    const r = feetChain({ anchor: { from: 'slide', slide: 26 }, drift: -5 }, cfg);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.laydown.status).toBe('missing');
    expect(r.value.start.status === 'ok' && r.value.start.value.value).toBe(31);
  });

  it('from the laydown, a missing offset makes slide and start gaps too', () => {
    const r = feetChain({ anchor: { from: 'laydown', laydown: 28 }, drift: -5 }, cfg);
    expect(r.ok && r.value.slide.status).toBe('missing');
    expect(r.ok && r.value.start.status).toBe('missing');
  });

  it('warns when slide or start is off the approach', () => {
    const r = feetChain({ anchor: { from: 'slide', slide: 40 }, laydownOffset: 3, drift: 2 }, cfg);
    expect(r.issues.filter((i) => i.code === 'OFF_APPROACH')).toHaveLength(1); // slide 40 off, start 38 on
    expect(r.issues.some((i) => i.code === 'LAYDOWN_INSIDE_SLIDE')).toBe(false);
  });

  it('warns at offset exactly 0', () => {
    const r = feetChain({ anchor: { from: 'slide', slide: 26 }, laydownOffset: 0 }, cfg);
    expect(r.issues.some((i) => i.code === 'LAYDOWN_INSIDE_SLIDE')).toBe(true);
  });
});

describe('locks (decision H)', () => {
  it('uses exit → visual target → laydown → focal by default', () => {
    expect(DEFAULT_PRIMARY_ORDER).toEqual(['exit', 'visualTarget', 'laydown', 'focal']);
    expect(selectPrimaryPair(['laydown', 'focal', 'visualTarget'])).toMatchObject({ ok: true, pair: ['visualTarget', 'laydown'] });
  });

  it('rejects a primary point that is not locked, and a repeated point', () => {
    expect(selectPrimaryPair(['exit', 'visualTarget'], ['exit', 'focal']).ok).toBe(false);
    expect(selectPrimaryPair(['exit', 'visualTarget'], ['exit', 'exit']).ok).toBe(false);
  });

  it('errors on a same-y primary pair instead of falling back', () => {
    const r = solve(
      {
        ...t2,
        focal: { kind: 'offLane', reference: { name: 'x', y: 40 } },
        points: { ...t2.points, focal: lockedAt(0) },
        primary: ['exit', 'focal'],
      },
      cfg,
    );
    expect(r.status).toBe('invalid');
    expect(r.issues.some((i) => i.code === 'SAME_Y')).toBe(true);
  });

  it('honours a user-marked primary pair and reports the other residuals', () => {
    const r = solve({ ...t2, points: { ...t2.points, laydown: lockedAt(28) }, primary: ['laydown', 'exit'] }, cfg);
    expect(r.status).toBe('solved');
    if (r.status !== 'solved') return;
    expect(r.primary).toEqual(['laydown', 'exit']);
    expect(r.residuals.map((x) => x.id)).toEqual(['visualTarget']);
  });

  it('uses the pin x for a locked pin-part focal', () => {
    const r = solve(
      {
        ...t2,
        focal: { kind: 'pinPart', pin: 3, part: 'outsideEdge' },
        points: { ...t2.points, visualTarget: UNLOCKED, focal: { locked: true, x: null } },
      },
      cfg,
    );
    expect(r.status).toBe('solved');
    if (r.status === 'solved' && r.points.focal.status === 'ok') expectClose(r.points.focal.x.value, 12.122);
  });
});

describe('solver validation (decision N)', () => {
  const codes = (input: SolveInput) => solve(input, cfg).issues.map((i) => i.code);

  it('errors on a visual target at or behind the foul line', () => {
    expect(codes({ ...t2, visualTargetY: 0 })).toContain('VT_NOT_PAST_FOUL_LINE');
  });

  it('errors when the exit is not beyond the visual target', () => {
    expect(codes({ ...t2, visualTargetY: 41 })).toContain('EXIT_NOT_BEYOND_VT');
  });

  it('errors on non-finite input and on a locked point with no board', () => {
    expect(codes({ ...t2, points: { ...t2.points, exit: lockedAt(NaN) } })).toContain('NON_FINITE_INPUT');
    expect(codes({ ...t2, points: { ...t2.points, exit: { locked: true, x: null } } })).toContain('LOCKED_POINT_HAS_NO_BOARD');
  });

  it('warns when the focal is not past the exit point', () => {
    expect(codes({ ...t2, patternLength: 61, focal: { kind: 'deckBoard', y: 60 } })).toContain('FOCAL_NOT_BEYOND_EXIT');
  });

  it('labels every point and only gives the focal the off-lane info', () => {
    const r = solve({ ...t2, points: { ...t2.points, visualTarget: lockedAt(45) } }, cfg);
    expect(r.status).toBe('solved');
    if (r.status !== 'solved') return;
    expect(r.points.visualTarget.status === 'ok' && r.points.visualTarget.location.zone).toBe('gutter');
    expect(r.issues.filter((i) => i.code === 'POINT_OFF_LANE').every((i) => i.points?.[0] === 'focal')).toBe(true);
  });

  it('makes the exit a named gap when pattern length is missing and exit is unlocked', () => {
    const r = solve(
      { ...t2, patternLength: null, points: { ...t2.points, exit: UNLOCKED, laydown: lockedAt(26.6) } },
      cfg,
    );
    expect(r.status).toBe('solved');
    if (r.status === 'solved') expect(r.points.exit).toMatchObject({ status: 'missing', missing: 'patternLength' });
  });

  it('returns missing: pattern length when the exit is locked without it', () => {
    const r = solve({ ...t2, patternLength: null }, cfg);
    expect(r).toMatchObject({ status: 'missing', missing: ['patternLength'], message: 'missing: pattern length' });
  });

  it('rejects inputs beyond the numeric-safety bound', () => {
    expect(codes({ ...t2, points: { ...t2.points, exit: lockedAt(1e300) } })).toContain('NON_FINITE_INPUT');
  });

  it('lists its assumptions', () => {
    const r = solve(t2, cfg);
    expect(r.status === 'solved' && r.assumptions.map((a) => a.key)).toEqual(['boardWidthIn', 'laydownY', 'focalY', 'primaryPair']);
  });
});

describe('kegel', () => {
  it('warns but does not clamp an exit off the lane (decision T)', () => {
    const r = kegelExitBoard(30, cfg);
    expect(r.ok && r.value.value).toBe(-1);
    expect(r.issues.some((i) => i.code === 'KEGEL_EXIT_OFF_LANE')).toBe(true);
    expect(kegelExitBoard(40, cfg).issues).toHaveLength(0);
  });
});

describe('generator (spec §7)', () => {
  it('defaults to slides 25, 30, 35, 40, warning on 40 (decision S)', () => {
    const r = generateAlignments(
      { hand: 'right', patternLength: 40, visualTargetY: 15, focal: { kind: 'offLane' }, laydownOffset: 3 },
      cfg,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.rows.map((row) => row.slide)).toEqual([25, 30, 35, 40]);
    expect(r.value.exit).toMatchObject({ value: 9, source: 'kegelDefault' });
    expect(r.value.rows.map((row) => row.issues.length)).toEqual([0, 0, 0, 1]);
    expect(r.value.rows[0]?.laydown.value).toBe(22);
    expect(allFinite(r)).toBe(true);
  });

  it('uses an edited exit board', () => {
    const r = generateAlignments(
      { hand: 'right', patternLength: 40, exitBoard: 11, visualTargetY: 15, focal: { kind: 'offLane' }, laydownOffset: 3, slides: [30] },
      cfg,
    );
    expect(r.ok && r.value.exit).toMatchObject({ value: 11, source: 'user' });
  });
});

describe('compare angles (decision R)', () => {
  it('runs without a laydown offset; slide boards are named gaps', () => {
    const r = compareAngles(
      { hand: 'right', patternLength: 40, exitBoard: 9, visualTargetY: 15, focal: { kind: 'offLane' }, laydown: 26.6 },
      cfg,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.rows.map((row) => row.laydownDelta)).toEqual([-5, 5]);
    expect(r.value.rows.every((row) => row.slide.status === 'missing')).toBe(true);
    expectClose(r.value.rows[0]?.visualTargetDelta.value ?? NaN, -3.125);
  });

  it('shows absolute slides once the offset is set', () => {
    const r = compareAngles(
      { hand: 'right', patternLength: 40, exitBoard: 9, visualTargetY: 15, focal: { kind: 'offLane' }, laydown: 26.6, laydownOffset: 3 },
      cfg,
    );
    expect(r.ok && r.value.base.slide.status === 'ok' && r.value.base.slide.value.value).toBeCloseTo(29.6, 9);
  });

  it('computes the feet:eyes ratio', () => {
    const r = feetToEyesRatio(15, 40, cfg);
    expect(r.ok && r.value.value).toBe(0.625);
    expect(feetToEyesRatio(15, 0, cfg).ok).toBe(false);
  });
});

describe('display (decision E)', () => {
  it('rounds positions to 0.5 and always shows one decimal', () => {
    expect(displayBoard(23.125, cfg).shown).toBe('23.0');
    expect(displayBoard(23.3, cfg).shown).toBe('23.5');
    expect(displayBoard(12, cfg).shown).toBe('12.0');
  });

  it('rounds ties half away from zero, including negatives', () => {
    expect(displayBoard(23.25, cfg).shown).toBe('23.5');
    expect(displayBoard(-3.75, cfg).shown).toBe('-4.0');
    expect(displayDelta(0.25, cfg).shown).toBe('0.3');
    expect(displayDelta(-0.25, cfg).shown).toBe('-0.3');
  });

  it('never shows −0.0', () => {
    expect(displayDelta(-0.01, cfg).shown).toBe('0.0');
  });

  it('rounds in handed space before mirroring, so both hands match', () => {
    // Handed 23.25 → 23.5 for both; a lefty sees absolute 16.5.
    expect(displayBoardAbsolute(23.25, 'left', cfg).shown).toBe('16.5');
    expect(displayBoardAbsolute(23.25, 'right', cfg).shown).toBe('23.5');
  });

  it('shows angles to 0.1° and non-finite values as a dash', () => {
    expect(displayAngle(2.2344, cfg).shown).toBe('2.2°');
    expect(displayBoard(NaN, cfg)).toEqual({ shown: '—', rounded: null, exact: null });
  });
});

describe('compareAngles approach warning', () => {
  it('warns when a compared slide is off the approach, only once the offset gives a slide', () => {
    const base = { hand: 'right' as const, patternLength: 40, exitBoard: 9, visualTargetY: 15, focal: { kind: 'offLane' as const }, laydown: 34.6 };
    const withOffset = compareAngles({ ...base, laydownOffset: 6 }, cfg);
    if (!withOffset.ok) throw new Error('expected ok');
    const codes = (d: number) => withOffset.value.rows.find((r) => r.laydownDelta === d)?.issues.map((i) => i.code) ?? [];
    expect(codes(5)).toContain('OFF_APPROACH');
    expect(codes(-5)).not.toContain('OFF_APPROACH');
    const noOffset = compareAngles(base, cfg);
    if (!noOffset.ok) throw new Error('expected ok');
    expect(noOffset.value.rows.flatMap((r) => r.issues).some((i) => i.code === 'OFF_APPROACH')).toBe(false);
  });
});

describe('displayRatio (decision AE)', () => {
  it('shows two decimals, ties away from zero, and keeps the exact value', () => {
    expect(displayRatio(0.625, cfg)).toEqual({ shown: '0.63', rounded: 0.63, exact: 0.625 });
    expect(displayRatio(0.5, cfg).shown).toBe('0.50');
    expect(displayRatio(-0.125, cfg).shown).toBe('-0.13');
    expect(displayRatio(Number.NaN, cfg).shown).toBe('—');
  });
});

describe('formatExact', () => {
  it('keeps real precision and drops float noise', () => {
    expect(formatExact(23.125)).toBe('23.125');
    expect(formatExact(-3.799999999999997)).toBe('-3.8');
    expect(formatExact(1 / 3)).toBe('0.333333333333');
    expect(formatExact(-0)).toBe('0');
    expect(formatExact(NaN)).toBe('—');
  });
});

describe('nearestPinPart (decision Z)', () => {
  it('snaps to the nearest part among the pins in that row', () => {
    const row2 = pinRowY(3, cfg);
    expect(nearestPinPart(12.3, row2, 'right', cfg)).toEqual({ pin: 3, part: 'outsideEdge' });
    expect(nearestPinPart(14.4, row2, 'right', cfg)).toEqual({ pin: 3, part: 'center' });
    expect(nearestPinPart(26.5, row2, 'right', cfg)).toEqual({ pin: 2, part: 'insideBase' }); // 2-pin center 25.64, inside base 26.64
    // Far off the lane still snaps (to the outermost part) rather than failing.
    expect(nearestPinPart(-5, pinRowY(7, cfg), 'right', cfg)).toEqual({ pin: 10, part: 'outsideEdge' });
    expect(nearestPinPart(NaN, row2, 'right', cfg)).toBeNull();
    expect(nearestPinPart(12, 61, 'right', cfg)).toBeNull(); // not a pin row
  });
});
