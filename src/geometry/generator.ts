/** Alignment generator (spec §7). One row per slide position. */

import type { LaneConfig } from './config';
import type { FocalSpec } from './focal';
import { laydownFromSlide, type Measurement } from './feet';
import { kegelExitBoard } from './kegel';
import type { LockState } from './locks';
import {
  invalid,
  isUsableNumber,
  missingResult,
  nonFiniteIssue,
  ok,
  traced,
  type Issue,
  type Result,
  type Traced,
} from './result';
import { solve, type SolveResult } from './solver';
import type { Board, Feet, Hand } from './types';
import { approachIssues, laydownOffsetIssues } from './validate';

export interface GeneratorInput {
  readonly hand: Hand;
  readonly patternLength: Feet;
  /** Editable exit board. null/undefined = Kegel default (PL − 31). */
  readonly exitBoard?: Board | null;
  readonly visualTargetY: Feet;
  readonly focal: FocalSpec;
  readonly laydownOffset?: Measurement;
  /** Defaults to cfg.generatorDefaultSlides (25, 30, 35, 40). */
  readonly slides?: readonly Board[];
}

export interface AlignmentRow {
  readonly slide: Board;
  readonly laydown: Traced;
  /** slide → laydown → visual target → exit → focal, plus angle and labels. */
  readonly result: SolveResult;
  readonly issues: readonly Issue[];
}

export interface Alignments {
  readonly exit: Traced;
  readonly rows: readonly AlignmentRow[];
}

const UNLOCKED: LockState = { locked: false, x: null };

export function generateAlignments(input: GeneratorInput, cfg: LaneConfig): Result<Alignments> {
  const errors: Issue[] = [];
  if (!isUsableNumber(input.patternLength, cfg)) errors.push(nonFiniteIssue('pattern length', ['exit']));
  const exitGiven = input.exitBoard !== null && input.exitBoard !== undefined;
  if (exitGiven && !isUsableNumber(input.exitBoard, cfg)) errors.push(nonFiniteIssue('exit board', ['exit']));
  const slides = input.slides ?? cfg.generatorDefaultSlides;
  slides.forEach((s, i) => {
    if (!isUsableNumber(s, cfg)) errors.push(nonFiniteIssue(`slide position ${i + 1}`));
  });
  const offset = input.laydownOffset;
  const offsetGiven = offset !== null && offset !== undefined;
  if (offsetGiven && !isUsableNumber(offset, cfg)) errors.push(nonFiniteIssue('laydown offset', ['laydown']));
  if (errors.length > 0) return invalid(errors);

  // Rule 5: without a laydown offset, no row can place the laydown. No numbers.
  if (!offsetGiven) return missingResult(['laydownOffset']);

  const topIssues: Issue[] = [...laydownOffsetIssues(offset)];
  let exit: Traced;
  if (exitGiven && input.exitBoard !== null && input.exitBoard !== undefined) {
    exit = traced(input.exitBoard, 'user', 'exit board (input)');
  } else {
    const k = kegelExitBoard(input.patternLength, cfg);
    if (!k.ok) return k;
    exit = k.value;
    topIssues.push(...k.issues);
  }

  const rows: AlignmentRow[] = slides.map((slide) => {
    const d = laydownFromSlide(slide, offset);
    // offset is given, so d is always ok here.
    const laydown = d.status === 'ok' ? d.value : traced(slide, 'derived', 'slide position');
    const result = solve(
      {
        hand: input.hand,
        patternLength: input.patternLength,
        visualTargetY: input.visualTargetY,
        focal: input.focal,
        points: {
          laydown: { locked: true, x: laydown.value },
          visualTarget: UNLOCKED,
          exit: { locked: true, x: exit.value },
          focal: UNLOCKED,
        },
      },
      cfg,
    );
    return { slide, laydown, result, issues: approachIssues('slide position', slide, cfg) };
  });
  return ok({ exit, rows }, topIssues);
}
