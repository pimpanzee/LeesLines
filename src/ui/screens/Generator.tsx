/** Alignment generator (spec §7, decisions AC, AF). Every number comes from src/geometry. */
import { useMemo, type Dispatch } from 'react';
import {
  displayAngle,
  displayBoard,
  locationLabel,
  traced,
  type AlignmentRow,
  type Issue,
  type LaneConfig,
} from '../../geometry/index';
import { IssueList } from '../components/IssueList';
import { NumberField } from '../components/NumberField';
import { ValueChip } from '../components/ValueChip';
import { splitCommonIssues } from '../components/issueGroups';
import { activeFocal, type CalcAction, type CalcState } from '../state/calculator';
import { computeGenerator, type GenAction, type GenState } from '../state/generator';
import { BoardAt, SharedInputs, StatusMessage } from './Calculator';

interface Props {
  readonly cfg: LaneConfig;
  readonly calc: CalcState;
  readonly calcDispatch: Dispatch<CalcAction>;
  readonly gen: GenState;
  readonly genDispatch: Dispatch<GenAction>;
  /** Called after "Use this line" so the app can show the calculator. */
  readonly onUseLine: () => void;
}

export function Generator({ cfg, calc, calcDispatch, gen, genDispatch, onUseLine }: Props) {
  const result = useMemo(() => computeGenerator(calc, gen, cfg), [calc, gen, cfg]);
  const groups = useMemo(() => splitCommonIssues(result.ok ? result.value.rows.map((r) => r.issues.concat(r.result.issues)) : []), [result]);
  return (
    <div className="generator">
      <h1 className="screen-title">Alignment generator</h1>
      <p className="screen-note">One line per slide position, all through the same exit point. Inputs are shared with the Calculator.</p>

      <section className="results" aria-label="Alignments">
        {result.ok ? (
          <>
            <p className="gen-exit">
              Exit point{' '}
              <ValueChip name="Exit point board" display={displayBoard(result.value.exit.value, cfg)} traced={result.value.exit} /> at the end of the pattern (
              {result.value.exit.source === 'kegelDefault' ? 'Kegel default' : 'your input'})
            </p>
            <IssueList issues={result.issues.concat(groups.common)} />
            <ol className="gen-rows">
              {result.value.rows.map((row, i) => (
                <GenRow
                  key={`${i}-${row.slide}`}
                  row={row}
                  issues={groups.perRow[i] ?? []}
                  cfg={cfg}
                  onUse={(laydown, exit) => {
                    calcDispatch({ type: 'useLine', laydown, exit, focal: activeFocal(calc) });
                    onUseLine();
                  }}
                />
              ))}
            </ol>
          </>
        ) : (
          <>
            <p className="status status-warn">{result.kind === 'missing' ? `${result.message}. Enter it below to generate lines.` : "Can't generate lines from these inputs."}</p>
            <IssueList issues={result.issues} />
          </>
        )}
      </section>

      <section className="inputs" aria-label="Generator inputs">
        <h2>Inputs</h2>
        <NumberField
          label="Laydown offset"
          unit="boards"
          value={calc.laydownOffset}
          placeholder="not set"
          hint="Boards from your slide foot to where the ball lands. Positive = ball side. Shared with the Calculator."
          onChange={(v) => calcDispatch({ type: 'setLaydownOffset', value: v })}
        />
        <NumberField
          label="Exit board"
          unit="board"
          value={gen.exitBoard}
          placeholder={`Kegel default (pattern − ${cfg.kegel.exitOffsetFt})`}
          hint={`Leave blank for Kegel's pattern length − ${cfg.kegel.exitOffsetFt}.`}
          onChange={(v) => genDispatch({ type: 'setExitBoard', value: v })}
        />
        <fieldset className="slides">
          <legend>Slide positions</legend>
          {gen.slides.map((s, i) => (
            <div key={i} className="slide-row">
              <NumberField label={`Slide position ${i + 1}`} unit="board" value={Number.isNaN(s) ? null : s} onChange={(v) => genDispatch({ type: 'setSlide', index: i, value: v })} />
              <button type="button" className="secondary" aria-label={`Remove slide position ${i + 1}`} onClick={() => genDispatch({ type: 'removeSlide', index: i })}>
                Remove
              </button>
            </div>
          ))}
          <div className="slide-actions">
            <button type="button" className="secondary" onClick={() => genDispatch({ type: 'addSlide' })}>
              Add slide position
            </button>
            <button type="button" className="secondary" onClick={() => genDispatch({ type: 'resetSlides', cfg })}>
              Default slides
            </button>
          </div>
        </fieldset>
        <SharedInputs cfg={cfg} state={calc} dispatch={calcDispatch} />
      </section>
    </div>
  );
}

function GenRow({ row, issues, cfg, onUse }: { row: AlignmentRow; issues: readonly Issue[]; cfg: LaneConfig; onUse: (laydown: number, exit: number) => void }) {
  const r = row.result;
  const slide = traced(row.slide, 'user', 'slide position (input)');
  if (r.status !== 'solved') {
    return (
      <li className="gen-row">
        <h3>Slide {displayBoard(row.slide, cfg).shown}</h3>
        <StatusMessage r={r} />
        <IssueList issues={issues} />
      </li>
    );
  }
  const { laydown, visualTarget: vt, exit, focal } = r.points;
  return (
    <li className="gen-row" aria-label={`Slide ${displayBoard(row.slide, cfg).shown}`}>
      <dl className="summary">
        <div>
          <dt>Slide</dt>
          <dd>
            <ValueChip name="Slide position" display={displayBoard(row.slide, cfg)} traced={slide} />
          </dd>
        </div>
        <div>
          <dt>Laydown</dt>
          <dd>
            <ValueChip name="Laydown" display={displayBoard(row.laydown.value, cfg)} traced={row.laydown} />
          </dd>
        </div>
        <div>
          <dt>Visual target</dt>
          <dd>{vt.status === 'ok' && <BoardAt name="Visual target" x={vt.x} y={vt.y} cfg={cfg} />}</dd>
        </div>
        <div>
          <dt>Exit point</dt>
          <dd>{exit.status === 'ok' ? <BoardAt name="Exit point" x={exit.x} y={exit.y} cfg={cfg} /> : <span className="gap">{exit.message}</span>}</dd>
        </div>
        <div>
          <dt>Focal point</dt>
          <dd>
            {focal.status === 'ok' && (
              <>
                <BoardAt name="Focal point" x={focal.x} y={focal.y} cfg={cfg} />
                <span className={`loc loc-${focal.location.zone}`}>{locationLabel(focal.location)}</span>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Launch angle</dt>
          <dd>
            <ValueChip
              name="Launch angle"
              display={displayAngle(r.angle.degrees, cfg)}
              traced={{ value: r.angle.degrees, source: 'derived', formula: 'atan(|m| · board width in / 12)', inputs: { m: r.line.m, boardWidthIn: cfg.boardWidthIn } }}
            />
          </dd>
        </div>
      </dl>
      <IssueList issues={issues} />
      {laydown.status === 'ok' && exit.status === 'ok' && (
        <button type="button" className="secondary use-line" onClick={() => onUse(laydown.x.value, exit.x.value)}>
          Use this line <span className="ext">app extension</span>
        </button>
      )}
    </li>
  );
}
