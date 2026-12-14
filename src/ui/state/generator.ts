/**
 * Generator and compare-angles state (spec §7, decisions AC, R). Inputs are
 * shared with the calculator; every number comes from src/geometry.
 */
import {
  compareAngles,
  generateAlignments,
  type Alignments,
  type CompareAngles,
  type LaneConfig,
  type Result,
} from '../../geometry/index';
import { activeFocal, type CalcState, type CalcView } from './calculator';

export interface GenState {
  /** Slide positions; NaN marks a field that isn't a number (shown as an error, never guessed). */
  readonly slides: readonly number[];
  /** Exit-board override; null = Kegel default (PL − 31). */
  readonly exitBoard: number | null;
}

export function initialGenState(cfg: LaneConfig): GenState {
  return { slides: [...cfg.generatorDefaultSlides], exitBoard: null };
}

export type GenAction =
  | { type: 'setSlide'; index: number; value: number | null }
  | { type: 'addSlide' }
  | { type: 'removeSlide'; index: number }
  | { type: 'setExitBoard'; value: number | null }
  | { type: 'resetSlides'; cfg: LaneConfig };

export function genReducer(state: GenState, action: GenAction): GenState {
  switch (action.type) {
    case 'setSlide':
      return { ...state, slides: state.slides.map((s, i) => (i === action.index ? (action.value ?? Number.NaN) : s)) };
    case 'addSlide': {
      // A new row continues the last step (app choice); blank list starts at the first default.
      const last = state.slides.at(-1);
      const prev = state.slides.at(-2);
      const next = last !== undefined && Number.isFinite(last) ? last + (prev !== undefined && Number.isFinite(prev) ? last - prev : 0) : Number.NaN;
      return { ...state, slides: [...state.slides, next] };
    }
    case 'removeSlide':
      return { ...state, slides: state.slides.filter((_, i) => i !== action.index) };
    case 'setExitBoard':
      return { ...state, exitBoard: action.value };
    case 'resetSlides':
      return { ...state, slides: [...action.cfg.generatorDefaultSlides] };
  }
}

export function computeGenerator(calc: CalcState, gen: GenState, cfg: LaneConfig): Result<Alignments> {
  return generateAlignments(
    {
      hand: calc.hand,
      patternLength: calc.patternLength ?? Number.NaN,
      exitBoard: gen.exitBoard,
      visualTargetY: calc.visualTargetY,
      focal: activeFocal(calc),
      laydownOffset: calc.laydownOffset,
      slides: gen.slides,
    },
    cfg,
  );
}

export type CompareView =
  /** The calculator has no line yet: show why, compute nothing. */
  | { readonly status: 'noLine'; readonly message: string }
  | { readonly status: 'computed'; readonly result: Result<CompareAngles> };

/** Compare angles on the calculator's current line: exit fixed, laydown ± moves (decision R). */
export function computeCompare(calc: CalcState, view: CalcView, cfg: LaneConfig): CompareView {
  let line;
  if (view.mode === 'kegel') {
    if (!view.kegel.ok) return { status: 'noLine', message: view.kegel.kind === 'missing' ? view.kegel.message : 'The calculator has no line: check its inputs.' };
    line = view.kegel.value.line;
  } else {
    const r = view.solve;
    if (r.status === 'underLocked' || r.status === 'missing') return { status: 'noLine', message: r.message };
    if (r.status !== 'solved') return { status: 'noLine', message: 'The calculator has no line: check its inputs.' };
    line = r;
  }
  const { laydown, exit } = line.points;
  if (laydown.status !== 'ok') return { status: 'noLine', message: laydown.message };
  if (exit.status !== 'ok') return { status: 'noLine', message: exit.message };
  return {
    status: 'computed',
    result: compareAngles(
      {
        hand: calc.hand,
        patternLength: calc.patternLength ?? Number.NaN,
        exitBoard: exit.x.value,
        visualTargetY: calc.visualTargetY,
        focal: activeFocal(calc),
        laydown: laydown.x.value,
        laydownOffset: calc.laydownOffset,
      },
      cfg,
    ),
  };
}
