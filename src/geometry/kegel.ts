/**
 * Kegel canonical mode (spec §3 steps 2, 3, 5; decisions B, K, T).
 * Every rule here is labeled "Kegel default". The laydown-gap note is an app extension.
 */

import type { LaneConfig } from './config';
import { locate } from './coords';
import { startFromSlide, type Measurement } from './feet';
import type { LockState } from './locks';
import type { PinNumber, PinPart } from './pins';
import {
  invalid,
  isUsableNumber,
  issue,
  missingResult,
  nonFiniteIssue,
  ok,
  traced,
  type Derived,
  type Issue,
  type Result,
  type Traced,
} from './result';
import { solve, type Solved } from './solver';
import type { Board, Feet, Hand } from './types';
import { approachIssues } from './validate';

/** Step 2: exit board = PL − 31, at distance PL. Not clamped; warns when off the lane. */
export function kegelExitBoard(patternLength: Feet, cfg: LaneConfig): Result<Traced> {
  if (!isUsableNumber(patternLength, cfg)) return invalid([nonFiniteIssue('pattern length', ['exit'])]);
  const board = patternLength - cfg.kegel.exitOffsetFt;
  const value = traced(board, 'kegelDefault', `pattern length − ${cfg.kegel.exitOffsetFt} (Kegel default)`, { patternLength });
  const issues: Issue[] = [];
  if (locate(board, cfg).zone !== 'lane') {
    issues.push(
      issue('warning', 'KEGEL_EXIT_OFF_LANE', "Kegel's exit rule puts the exit point off the lane; it doesn't fit a pattern this short", {
        points: ['exit'],
        data: { exitBoard: board, patternLength },
      }),
    );
  }
  return ok(value, issues);
}

/** Step 5 as interpreted in decision B: laydown = exit board, slide = laydown + 6. */
export function kegelSlide(exitBoard: Board, cfg: LaneConfig): { laydown: Traced; slide: Traced } {
  const laydown = traced(exitBoard, 'kegelDefault', 'laydown assumed at the exit board (Kegel default, straight up)', {
    exitBoard,
  });
  const slide = traced(exitBoard + cfg.kegel.slideInsideBoards, 'kegelDefault', `laydown + ${cfg.kegel.slideInsideBoards} boards (Kegel default)`, {
    laydown: exitBoard,
    insideBoards: cfg.kegel.slideInsideBoards,
  });
  return { laydown, slide };
}

export interface KegelInput {
  readonly hand: Hand;
  readonly patternLength: Feet;
  /** Step 3: a pin part chosen by the user (the pin guide is reference text only). */
  readonly focal: { readonly pin: PinNumber; readonly part: PinPart };
  readonly visualTargetY: Feet;
  readonly drift?: Measurement;
}

export interface KegelCanonical {
  readonly exit: Traced;
  /** Line through the exit point and the chosen pin part. */
  readonly line: Solved;
  readonly assumedLaydown: Traced;
  readonly slide: Traced;
  readonly start: Derived;
  /** App extension: line's laydown − assumed laydown (T1: 11.71 − 12 ≈ −0.29). */
  readonly laydownGap: Traced;
}

const UNLOCKED: LockState = { locked: false, x: null };

export function kegelCanonical(input: KegelInput, cfg: LaneConfig): Result<KegelCanonical> {
  const exitRes = kegelExitBoard(input.patternLength, cfg);
  if (!exitRes.ok) return exitRes;
  const exit = exitRes.value;

  const result = solve(
    {
      hand: input.hand,
      patternLength: input.patternLength,
      visualTargetY: input.visualTargetY,
      focal: { kind: 'pinPart', pin: input.focal.pin, part: input.focal.part },
      points: {
        laydown: UNLOCKED,
        visualTarget: UNLOCKED,
        exit: { locked: true, x: exit.value },
        focal: { locked: true, x: null },
      },
    },
    cfg,
  );
  if (result.status === 'invalid') return invalid([...exitRes.issues, ...result.issues]);
  if (result.status === 'missing') return missingResult(result.missing, [...exitRes.issues, ...result.issues]);
  if (result.status === 'underLocked') {
    return invalid([issue('error', 'INVALID_INPUT', result.message), ...result.issues]);
  }

  const { laydown, slide } = kegelSlide(exit.value, cfg);
  if (input.drift !== null && input.drift !== undefined && !isUsableNumber(input.drift, cfg)) {
    return invalid([nonFiniteIssue('drift')]);
  }
  const start = startFromSlide(slide.value, input.drift);
  const lineLaydown = result.points.laydown.status === 'ok' ? result.points.laydown.x.value : laydown.value;
  const laydownGap = traced(lineLaydown - laydown.value, 'appExtension', "line's laydown − Kegel's assumed laydown", {
    lineLaydown,
    assumedLaydown: laydown.value,
  });

  const issues: Issue[] = [...exitRes.issues, ...result.issues, ...approachIssues('slide position', slide.value, cfg)];
  if (start.status === 'ok') issues.push(...approachIssues('starting position', start.value.value, cfg));
  return ok({ exit, line: result, assumedLaydown: laydown, slide, start, laydownGap }, issues);
}
