/**
 * The feet chain (spec §2, §5; decision A):
 *   laydown = slide − laydownOffset
 *   start   = slide − drift      (drift > 0 means toward the far gutter)
 * A missing measurement is a named gap, never a guess (rule 5).
 */

import type { LaneConfig } from './config';
import {
  invalid,
  isUsableNumber,
  missingDerived,
  nonFiniteIssue,
  ok,
  traced,
  type Derived,
  type Issue,
  type Result,
  type Traced,
} from './result';
import type { Board } from './types';
import { approachIssues, laydownOffsetIssues } from './validate';

/** A measurement the user may not have given yet. */
export type Measurement = number | null | undefined;

function given(v: Measurement): v is number {
  return v !== null && v !== undefined;
}

export function laydownFromSlide(slide: Board, laydownOffset: Measurement): Derived {
  if (!given(laydownOffset)) return missingDerived('laydownOffset');
  return {
    status: 'ok',
    value: traced(slide - laydownOffset, 'derived', 'slide position − laydown offset', { slide, laydownOffset }),
  };
}

export function slideFromLaydown(laydown: Board, laydownOffset: Measurement): Derived {
  if (!given(laydownOffset)) return missingDerived('laydownOffset');
  return {
    status: 'ok',
    value: traced(laydown + laydownOffset, 'derived', 'laydown point + laydown offset', { laydown, laydownOffset }),
  };
}

export function startFromSlide(slide: Board, drift: Measurement): Derived {
  if (!given(drift)) return missingDerived('drift');
  return { status: 'ok', value: traced(slide - drift, 'derived', 'slide position − drift', { slide, drift }) };
}

export function slideFromStart(start: Board, drift: Measurement): Derived {
  if (!given(drift)) return missingDerived('drift');
  return { status: 'ok', value: traced(start + drift, 'derived', 'starting position + drift', { start, drift }) };
}

export type FeetAnchor = { readonly from: 'slide'; readonly slide: Board } | { readonly from: 'laydown'; readonly laydown: Board };

export interface FeetInput {
  readonly anchor: FeetAnchor;
  readonly laydownOffset?: Measurement;
  readonly drift?: Measurement;
}

export interface FeetChain {
  readonly laydown: Derived;
  readonly slide: Derived;
  readonly start: Derived;
}

/**
 * Full chain from either the slide or the laydown. Each link that needs a
 * missing measurement is a named gap; the links that don't still compute.
 */
export function feetChain(input: FeetInput, cfg: LaneConfig): Result<FeetChain> {
  const anchorValue = input.anchor.from === 'slide' ? input.anchor.slide : input.anchor.laydown;
  const errors: Issue[] = [];
  if (!isUsableNumber(anchorValue, cfg)) errors.push(nonFiniteIssue(`${input.anchor.from} position`));
  if (given(input.laydownOffset) && !isUsableNumber(input.laydownOffset, cfg)) errors.push(nonFiniteIssue('laydown offset'));
  if (given(input.drift) && !isUsableNumber(input.drift, cfg)) errors.push(nonFiniteIssue('drift'));
  if (errors.length > 0) return invalid(errors);

  let laydown: Derived;
  let slide: Derived;
  if (input.anchor.from === 'slide') {
    slide = { status: 'ok', value: traced(input.anchor.slide, 'user', 'slide position (input)') };
    laydown = laydownFromSlide(input.anchor.slide, input.laydownOffset);
  } else {
    laydown = { status: 'ok', value: traced(input.anchor.laydown, 'user', 'laydown point (input)') };
    slide = slideFromLaydown(input.anchor.laydown, input.laydownOffset);
  }
  const start: Derived = slide.status === 'ok' ? startFromSlide(slide.value.value, input.drift) : slide;

  const issues: Issue[] = [];
  if (given(input.laydownOffset)) issues.push(...laydownOffsetIssues(input.laydownOffset));
  if (slide.status === 'ok') issues.push(...approachIssues('slide position', slide.value.value, cfg));
  if (start.status === 'ok') issues.push(...approachIssues('starting position', start.value.value, cfg));
  return ok({ laydown, slide, start }, issues);
}

/** Convenience: the traced value of a Derived, or null for a gap. */
export function derivedValue(d: Derived): Traced | null {
  return d.status === 'ok' ? d.value : null;
}
