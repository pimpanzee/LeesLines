/** The calculator: inputs, lane, and results. Every number comes from src/geometry. */
import { useMemo, useReducer, type Dispatch } from 'react';
import {
  displayAngle,
  displayBoard,
  displayDelta,
  displayFeet,
  locationLabel,
  PIN_NUMBERS,
  PIN_PART_NAMES,
  PIN_PARTS,
  POINT_NAMES,
  type Derived,
  type FocalSpec,
  type LaneConfig,
  type PinNumber,
  type PinPart,
  type PointId,
  type Solved,
  type Traced,
} from '../../geometry/index';
import { IssueList } from '../components/IssueList';
import { LockToggle } from '../components/LockToggle';
import { NumberField } from '../components/NumberField';
import { ValueChip } from '../components/ValueChip';
import { LaneSvg } from '../lane/LaneSvg';
import { calcReducer, computeCalc, INITIAL_STATE, type CalcAction, type CalcState, type CalcView } from '../state/calculator';

const POINT_ORDER: readonly PointId[] = ['laydown', 'visualTarget', 'exit', 'focal'];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Standalone calculator with its own state (tests and embedding). */
export function Calculator({ cfg }: { cfg: LaneConfig }) {
  const [state, dispatch] = useReducer(calcReducer, INITIAL_STATE);
  return <CalculatorScreen cfg={cfg} state={state} dispatch={dispatch} />;
}

/** The calculator on shared session state (decision AC). */
export function CalculatorScreen({ cfg, state, dispatch }: { cfg: LaneConfig; state: CalcState; dispatch: Dispatch<CalcAction> }) {
  const view = useMemo(() => computeCalc(state, cfg), [state, cfg]);

  return (
    <div className="calculator">
      <header className="calc-header">
        <Segmented
          label="Mode"
          value={state.mode}
          options={[
            ['extended', 'Extended'],
            ['kegel', 'Kegel canonical'],
          ]}
          onChange={(mode) => dispatch({ type: 'setMode', mode })}
        />
        <Segmented
          label="Hand"
          value={state.hand}
          options={[
            ['right', 'Right'],
            ['left', 'Left'],
          ]}
          onChange={(hand) => dispatch({ type: 'setHand', hand })}
        />
      </header>
      {state.isExample && (
        <p className="example-note">
          Example line (golden test T3): a deep inside line on a 40 ft pattern. Change any input to make it yours.
        </p>
      )}

      <section className="lane-section" aria-label="Lane">
        <LaneSvg state={state} view={view} cfg={cfg} dispatch={dispatch} />
        <label className="toggle">
          <input type="checkbox" checked={state.trueScale} onChange={(e) => dispatch({ type: 'setTrueScale', value: e.target.checked })} />
          True scale
        </label>
      </section>

      {view.mode === 'extended' ? (
        <ExtendedResults state={state} view={view} cfg={cfg} dispatch={dispatch} />
      ) : (
        <KegelResults view={view} cfg={cfg} />
      )}

      <section className="inputs" aria-label="Inputs">
        <h2>Inputs</h2>
        <SharedInputs cfg={cfg} state={state} dispatch={dispatch} />
        {state.mode === 'extended' && (
          <NumberField
            label="Laydown offset"
            unit="boards"
            value={state.laydownOffset}
            placeholder="not set"
            hint="Boards from your slide foot to where the ball lands. Positive = ball side. Kept until you reload."
            onChange={(v) => dispatch({ type: 'setLaydownOffset', value: v })}
          />
        )}
        <NumberField
          label="Drift"
          unit="boards"
          value={state.drift}
          placeholder="not set"
          hint="Positive = toward the far gutter (inside). Start 30, slide 25 is −5. Kept until you reload."
          onChange={(v) => dispatch({ type: 'setDrift', value: v })}
        />
        <button type="button" className="secondary" onClick={() => dispatch({ type: 'reset' })}>
          Reset to example
        </button>
      </section>
    </div>
  );
}

/** Inputs shared by the Calculator and the Generator (decision AC). */
export function SharedInputs({ cfg, state, dispatch }: { cfg: LaneConfig; state: CalcState; dispatch: Dispatch<CalcAction> }) {
  return (
    <>
      <NumberField label="Pattern length" unit="ft" value={state.patternLength} onChange={(v) => dispatch({ type: 'setPatternLength', value: v })} />
      <NumberField
        label="Visual target distance"
        unit="ft"
        value={state.visualTargetY}
        onChange={(v) => dispatch({ type: 'setVisualTargetY', value: v ?? Number.NaN })}
      />
      <ArrowPicker cfg={cfg} currentY={state.visualTargetY} dispatch={dispatch} />
      {state.mode === 'extended' ? <FocalPicker focal={state.focal} dispatch={dispatch} /> : <KegelFocalPicker state={state} dispatch={dispatch} />}
    </>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'seg-on' : ''} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** A board with its distance next to it, always (spec §2). */
export function BoardAt({ name, x, y, cfg, size }: { name: string; x: Traced; y: Traced; cfg: LaneConfig; size?: 'large' | 'normal' }) {
  return (
    <span className="board-at">
      <ValueChip name={`${name} board`} display={displayBoard(x.value, cfg)} traced={x} size={size ?? 'normal'} />
      <span className="at">at</span>
      <ValueChip name={`${name} distance`} display={displayFeet(y.value, cfg)} traced={y} />
    </span>
  );
}

function DerivedChip({ name, d, cfg }: { name: string; d: Derived; cfg: LaneConfig }) {
  if (d.status === 'missing') return <span className="gap">{d.message}</span>;
  return <ValueChip name={name} display={displayBoard(d.value.value, cfg)} traced={d.value} size="large" />;
}

function ExtendedResults({ state, view, cfg, dispatch }: { state: CalcState; view: Extract<CalcView, { mode: 'extended' }>; cfg: LaneConfig; dispatch: Dispatch<CalcAction> }) {
  const r = view.solve;
  return (
    <>
      <section className="results" aria-label="Results">
        {r.status === 'solved' ? <SolvedSummary r={r} feet={view.feet} cfg={cfg} /> : <StatusMessage r={r} />}
      </section>
      <section className="points" aria-label="Targeting points">
        <h2>Targeting points</h2>
        {POINT_ORDER.map((id) => (
          <PointRow key={id} id={id} state={state} solved={r.status === 'solved' ? r : null} cfg={cfg} dispatch={dispatch} />
        ))}
        <PrimaryPicker state={state} dispatch={dispatch} />
      </section>
      <IssueList issues={r.issues.concat(view.feet?.issues ?? [])} />
    </>
  );
}

export function StatusMessage({ r }: { r: Exclude<CalcView, { mode: 'kegel' }>['solve'] }) {
  if (r.status === 'underLocked') return <p className="status status-warn">{r.message}. Lock another point below.</p>;
  if (r.status === 'missing') return <p className="status status-warn">{r.message}</p>;
  if (r.status === 'invalid') return <p className="status status-error">Can't build a line from these inputs. See the messages below.</p>;
  return null;
}

function SolvedSummary({ r, feet, cfg }: { r: Solved; feet: Extract<CalcView, { mode: 'extended' }>['feet']; cfg: LaneConfig }) {
  const vt = r.points.visualTarget;
  const focal = r.points.focal;
  const exit = r.points.exit;
  return (
    <dl className="summary">
      <div>
        <dt>Feet: slide</dt>
        <dd>{feet?.ok ? <DerivedChip name="Slide position" d={feet.value.slide} cfg={cfg} /> : <span className="gap">—</span>}</dd>
      </div>
      <div>
        <dt>Feet: start</dt>
        <dd>{feet?.ok ? <DerivedChip name="Starting position" d={feet.value.start} cfg={cfg} /> : <span className="gap">—</span>}</dd>
      </div>
      <div>
        <dt>Eyes: visual target</dt>
        <dd>{vt.status === 'ok' && <BoardAt name="Visual target" x={vt.x} y={vt.y} cfg={cfg} size="large" />}</dd>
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
              <BoardAt name="Focal point" x={focal.x} y={focal.y} cfg={cfg} size="large" />
              <span className={`loc loc-${focal.location.zone}`}>{locationLabel(focal.location)}</span>
              {r.focal.pinZone && (
                <span className="ext" title="App extension">
                  {r.focal.pinZone.pin}-pin zone · app extension
                </span>
              )}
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
      {r.residuals.map((res) => (
        <div key={res.id}>
          <dt>{capitalize(POINT_NAMES[res.id])} off this line</dt>
          <dd>
            <ValueChip
              name={`${POINT_NAMES[res.id]} residual`}
              display={displayDelta(res.signed, cfg)}
              traced={{ value: res.signed, source: 'derived', formula: 'locked board − line board', inputs: { locked: res.lockedX, line: res.lineX } }}
            />{' '}
            boards
          </dd>
        </div>
      ))}
    </dl>
  );
}

function PointRow({ id, state, solved, cfg, dispatch }: { id: PointId; state: CalcState; solved: Solved | null; cfg: LaneConfig; dispatch: Dispatch<CalcAction> }) {
  const lock = state.points[id];
  const out = solved?.points[id];
  const currentX = out?.status === 'ok' ? out.x.value : lock.x;
  const pinFocal = id === 'focal' && state.focal.kind === 'pinPart';
  return (
    <div className="point-row">
      <span className="point-name">{capitalize(POINT_NAMES[id])}</span>
      {lock.locked && !pinFocal ? (
        <NumberField label={`${POINT_NAMES[id]} board`} unit="board" value={lock.x} onChange={(v) => dispatch({ type: 'setPointX', id, x: v ?? Number.NaN })} />
      ) : out?.status === 'ok' ? (
        <BoardAt name={POINT_NAMES[id]} x={out.x} y={out.y} cfg={cfg} />
      ) : (
        <span className="gap">—</span>
      )}
      <LockToggle locked={lock.locked} name={POINT_NAMES[id]} onToggle={() => dispatch({ type: 'toggleLock', id, currentX: currentX ?? null })} />
    </div>
  );
}

function PrimaryPicker({ state, dispatch }: { state: CalcState; dispatch: Dispatch<CalcAction> }) {
  const locked = POINT_ORDER.filter((id) => state.points[id].locked);
  if (locked.length <= 2) return null;
  const [a, b] = state.primary ?? [null, null];
  const set = (i: 0 | 1, v: string) => {
    const next = [a, b] as [PointId | null, PointId | null];
    next[i] = v === '' ? null : (v as PointId);
    dispatch({ type: 'setPrimary', primary: next[0] && next[1] ? [next[0], next[1]] : null });
  };
  return (
    <fieldset className="primary">
      <legend>Build the line from (more than two points are locked)</legend>
      {([0, 1] as const).map((i) => (
        <select key={i} aria-label={`Primary point ${i + 1}`} value={(i === 0 ? a : b) ?? ''} onChange={(e) => set(i, e.target.value)}>
          <option value="">Default order</option>
          {locked.map((id) => (
            <option key={id} value={id}>
              {POINT_NAMES[id]}
            </option>
          ))}
        </select>
      ))}
      <p className="field-hint">Default order: exit, visual target, laydown, focal.</p>
    </fieldset>
  );
}

export function ArrowPicker({ cfg, currentY, dispatch }: { cfg: LaneConfig; currentY: number; dispatch: Dispatch<CalcAction> }) {
  return (
    <div className="arrow-picker" role="group" aria-label="Set the distance from an arrow">
      <span className="field-label">At an arrow</span>
      <div className="arrow-buttons">
        {cfg.arrowBoards.map((b, i) => {
          const d = cfg.arrowDistanceFt[i];
          return (
            <button
              key={b}
              type="button"
              aria-pressed={d === currentY}
              aria-label={`${b} arrow, ${d} ft`}
              onClick={() => dispatch({ type: 'pickArrow', board: b, cfg })}
            >
              {b}
              <small>{d} ft</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function FocalPicker({ focal, dispatch }: { focal: FocalSpec; dispatch: Dispatch<CalcAction> }) {
  const setKind = (kind: FocalSpec['kind']) => {
    const next: FocalSpec = kind === 'pinPart' ? { kind, pin: 3, part: 'outsideEdge' } : kind === 'deckBoard' ? { kind } : { kind };
    dispatch({ type: 'setFocal', focal: next });
  };
  return (
    <fieldset className="focal-picker">
      <legend>Focal point type</legend>
      <select aria-label="Focal point type" value={focal.kind} onChange={(e) => setKind(e.target.value as FocalSpec['kind'])}>
        <option value="pinPart">Pin part</option>
        <option value="deckBoard">Board on the pin deck</option>
        <option value="offLane">Gutter or beyond the lane</option>
      </select>
      {focal.kind === 'pinPart' && (
        <PinPartSelect pin={focal.pin} part={focal.part} onChange={(pin, part) => dispatch({ type: 'setFocal', focal: { kind: 'pinPart', pin, part } })} />
      )}
      {focal.kind === 'deckBoard' && (
        <NumberField
          label="Focal distance"
          unit="ft"
          value={focal.y ?? null}
          placeholder="60 (assumed)"
          onChange={(v) => dispatch({ type: 'setFocal', focal: v === null ? { kind: 'deckBoard' } : { kind: 'deckBoard', y: v } })}
        />
      )}
      {focal.kind === 'offLane' && <OffLaneFields focal={focal} dispatch={dispatch} />}
    </fieldset>
  );
}

function OffLaneFields({ focal, dispatch }: { focal: Extract<FocalSpec, { kind: 'offLane' }>; dispatch: Dispatch<CalcAction> }) {
  const name = focal.reference?.name ?? '';
  const y = focal.reference?.y ?? null;
  const update = (n: string, v: number | null) =>
    dispatch({ type: 'setFocal', focal: n.trim() === '' && v === null ? { kind: 'offLane' } : { kind: 'offLane', reference: { name: n, y: v ?? Number.NaN } } });
  return (
    <>
      <label className="field">
        <span className="field-label">Reference object</span>
        <input type="text" value={name} placeholder="e.g. next lane's 10-pin" onChange={(e) => update(e.target.value, y)} />
      </label>
      <NumberField label="Its distance" unit="ft" value={y} placeholder="60 (assumed)" onChange={(v) => update(name, v)} />
    </>
  );
}

function PinPartSelect({ pin, part, onChange }: { pin: PinNumber; part: PinPart; onChange: (pin: PinNumber, part: PinPart) => void }) {
  return (
    <span className="pin-part">
      <select aria-label="Pin" value={pin} onChange={(e) => onChange(Number(e.target.value) as PinNumber, part)}>
        {PIN_NUMBERS.map((p) => (
          <option key={p} value={p}>
            {p}-pin
          </option>
        ))}
      </select>
      <select aria-label="Pin part" value={part} onChange={(e) => onChange(pin, e.target.value as PinPart)}>
        {PIN_PARTS.map((p) => (
          <option key={p} value={p}>
            {PIN_PART_NAMES[p]}
          </option>
        ))}
      </select>
    </span>
  );
}

export function KegelFocalPicker({ state, dispatch }: { state: CalcState; dispatch: Dispatch<CalcAction> }) {
  return (
    <fieldset className="focal-picker">
      <legend>Focal point (pin part)</legend>
      <PinPartSelect pin={state.kegelFocal.pin} part={state.kegelFocal.part} onChange={(pin, part) => dispatch({ type: 'setKegelFocal', pin, part })} />
      <p className="field-hint">
        Kegel&apos;s rough guide: righties 10-pin for short patterns, 6-pin for medium, 3-pin for long; lefties 7, 4, 2. You pick.
      </p>
    </fieldset>
  );
}

function KegelResults({ view, cfg }: { view: Extract<CalcView, { mode: 'kegel' }>; cfg: LaneConfig }) {
  const k = view.kegel;
  if (!k.ok) {
    return (
      <section className="results" aria-label="Results">
        <p className="status status-error">{k.kind === 'missing' ? k.message : "Can't apply Kegel's steps to these inputs."}</p>
        <IssueList issues={k.issues} />
      </section>
    );
  }
  const { line, exit, slide, start, laydownGap, assumedLaydown } = k.value;
  const vt = line.points.visualTarget;
  const focal = line.points.focal;
  const exitPt = line.points.exit;
  return (
    <section className="results" aria-label="Results">
      <dl className="summary">
        <div>
          <dt>Feet: slide (Kegel default)</dt>
          <dd>
            <ValueChip name="Kegel slide" display={displayBoard(slide.value, cfg)} traced={slide} size="large" />
          </dd>
        </div>
        <div>
          <dt>Feet: start</dt>
          <dd>
            <DerivedChip name="Starting position" d={start} cfg={cfg} />
          </dd>
        </div>
        <div>
          <dt>Eyes: visual target</dt>
          <dd>{vt.status === 'ok' && <BoardAt name="Visual target" x={vt.x} y={vt.y} cfg={cfg} size="large" />}</dd>
        </div>
        <div>
          <dt>Exit point (Kegel default)</dt>
          <dd>{exitPt.status === 'ok' && <BoardAt name="Exit point" x={exit} y={exitPt.y} cfg={cfg} />}</dd>
        </div>
        <div>
          <dt>Focal point</dt>
          <dd>
            {focal.status === 'ok' && (
              <>
                <BoardAt name="Focal point" x={focal.x} y={focal.y} cfg={cfg} size="large" />
                <span className="loc">{line.focal.label}</span>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Launch angle</dt>
          <dd>
            <ValueChip name="Launch angle" display={displayAngle(line.angle.degrees, cfg)} />
          </dd>
        </div>
      </dl>
      <p className="ext-note">
        App extension: Kegel&apos;s feet assume the laydown at {displayBoard(assumedLaydown.value, cfg).shown}; this line&apos;s laydown is{' '}
        <ValueChip name="Laydown gap" display={displayDelta(laydownGap.value, cfg)} traced={laydownGap} /> boards from that (line − assumed).
      </p>
      <p className="field-hint">Quiet eye: look at the focal point for about 2 s, then the visual target for about 2 s, then bowl.</p>
      <IssueList issues={k.issues} />
    </section>
  );
}
