/** Compare angles (spec §7, decisions R, AC, AE). Every number comes from src/geometry. */
import { useMemo } from 'react';
import {
  displayAngle,
  displayBoard,
  displayDelta,
  displayFeet,
  displayRatio,
  locationLabel,
  traced,
  type CompareRow,
  type Issue,
  type LaneConfig,
} from '../../geometry/index';
import { IssueList } from '../components/IssueList';
import { ValueChip } from '../components/ValueChip';
import { splitCommonIssues } from '../components/issueGroups';
import { computeCalc, type CalcState } from '../state/calculator';
import { computeCompare } from '../state/generator';

const signed = (shown: string) => (shown.startsWith('-') || shown === '—' || Number(shown) === 0 ? shown : `+${shown}`);

export function Compare({ cfg, calc }: { cfg: LaneConfig; calc: CalcState }) {
  const view = useMemo(() => computeCompare(calc, computeCalc(calc, cfg), cfg), [calc, cfg]);
  return (
    <div className="compare">
      <h1 className="screen-title">Compare angles</h1>
      <p className="screen-note">
        Keeps the Calculator&apos;s exit point fixed and moves your feet. While the laydown offset stays the same, moving the slide moves the laydown by the
        same number of boards.
      </p>
      {view.status === 'noLine' ? (
        <section className="results" aria-label="Comparison">
          <p className="status status-warn">{view.message.replace(/\.$/, '')}. Set up a line on the Calculator first.</p>
        </section>
      ) : !view.result.ok ? (
        <section className="results" aria-label="Comparison">
          <p className="status status-error">{view.result.kind === 'missing' ? view.result.message : "Can't compare from these inputs."}</p>
          <IssueList issues={view.result.issues} />
        </section>
      ) : (
        <CompareTable cfg={cfg} calc={calc} base={view.result.value.base} rows={view.result.value.rows} ratio={view.result.value.feetToEyesRatio} />
      )}
    </div>
  );
}

function CompareTable({
  cfg,
  calc,
  base,
  rows,
  ratio,
}: {
  cfg: LaneConfig;
  calc: CalcState;
  base: CompareRow;
  rows: readonly CompareRow[];
  ratio: ReturnType<typeof traced>;
}) {
  const all = [...rows, base].sort((a, b) => a.laydownDelta - b.laydownDelta);
  const ratioShown = displayRatio(ratio.value, cfg);
  const { common, perRow } = splitCommonIssues(all.map((r) => r.issues));
  return (
    <>
      <section className="results" aria-label="Feet to eyes ratio">
        <dl className="summary">
          <div>
            <dt>Feet:eyes ratio</dt>
            <dd>
              <ValueChip name="Feet to eyes ratio" display={ratioShown} traced={ratio} size="large" />
              <span className="at">eye boards per foot board</span>
            </dd>
          </div>
        </dl>
        <p className="field-hint">
          Visual target at {displayFeet(calc.visualTargetY, cfg).shown}. Check a &quot;2 and 1&quot; style move against this number.
        </p>
      </section>
      <IssueList issues={common} />
      <ol className="gen-rows" aria-label="Comparison">
        {all.map((r, i) => (
          <CompareCard key={r.laydownDelta} r={r} cfg={cfg} issues={perRow[i] ?? []} />
        ))}
      </ol>
    </>
  );
}

function CompareCard({ r, cfg, issues }: { r: CompareRow; cfg: LaneConfig; issues: readonly Issue[] }) {
  const isBase = r.laydownDelta === 0;
  const move = traced(r.laydownDelta, isBase ? 'user' : 'config', isBase ? 'the Calculator line' : 'compare move (spec §7: ±5 boards)');
  const title = isBase ? 'Your line' : `Feet ${signed(displayDelta(r.laydownDelta, cfg).shown)} boards (${r.laydownDelta > 0 ? 'inside' : 'outside'})`;
  return (
    <li className={`gen-row${isBase ? ' gen-base' : ''}`} aria-label={title}>
      <h3>{title}</h3>
      <dl className="summary">
        {!isBase && (
          <div>
            <dt>Laydown move</dt>
            <dd>
              <ValueChip name="Laydown move" display={withSign(displayDelta(r.laydownDelta, cfg))} traced={move} />
            </dd>
          </div>
        )}
        <div>
          <dt>Slide</dt>
          <dd>{r.slide.status === 'ok' ? <ValueChip name="Slide position" display={displayBoard(r.slide.value.value, cfg)} traced={r.slide.value} /> : <span className="gap">{r.slide.message}</span>}</dd>
        </div>
        <div>
          <dt>Laydown</dt>
          <dd>
            <ValueChip name="Laydown" display={displayBoard(r.laydown.value, cfg)} traced={r.laydown} />
          </dd>
        </div>
        <div>
          <dt>Visual target</dt>
          <dd>
            <ValueChip name="Visual target board" display={displayBoard(r.visualTarget.value, cfg)} traced={r.visualTarget} />
            {!isBase && <ValueChip name="Visual target move" display={withSign(displayDelta(r.visualTargetDelta.value, cfg))} traced={r.visualTargetDelta} />}
          </dd>
        </div>
        <div>
          <dt>Focal point</dt>
          <dd>
            <ValueChip name="Focal point board" display={displayBoard(r.focal.value, cfg)} traced={r.focal} />
            {!isBase && <ValueChip name="Focal point move" display={withSign(displayDelta(r.focalDelta.value, cfg))} traced={r.focalDelta} />}
            <span className={`loc loc-${r.focalLocation.zone}`}>{locationLabel(r.focalLocation)}</span>
          </dd>
        </div>
        <div>
          <dt>Launch angle</dt>
          <dd>
            <ValueChip name="Launch angle" display={displayAngle(r.angleDegrees, cfg)} traced={traced(r.angleDegrees, 'derived', 'atan(|m| · board width in / 12)')} />
          </dd>
        </div>
      </dl>
      <IssueList issues={issues} />
    </li>
  );
}

/** Moves read as "+3.1" / "-3.1" so the direction is obvious. */
function withSign(d: ReturnType<typeof displayDelta>): ReturnType<typeof displayDelta> {
  return d.rounded === null ? d : { ...d, shown: signed(d.shown) };
}
