/** Overhead lane drawing with drag, tap-board, pan and pinch zoom (spec §6). */
import { useEffect, useMemo, useRef, useState, type Dispatch, type PointerEvent as ReactPointerEvent } from 'react';
import { inchesToBoards, PIN_NUMBERS, toHanded, pinCenter, pinRadiusBoards, pinRowY, rowSpacingFt, type LaneConfig } from '../../geometry/index';
import type { CalcAction, CalcState, CalcView, MarkerId } from '../state/calculator';
import { IDLE, stepGesture, type GestureEvent, type GestureIntent, type GestureState } from './gesture';
import { LAYOUT } from './layout';
import { buildScene, MARKER_NAMES, type LaneMarker } from './markers';
import { useElementSize } from './useElementSize';
import { absToPx, boardPx, handedToPx, makeViewport, NO_ZOOM, panBy, pxToLane, yToPx, zoomAbout, type Viewport, type ZoomPan } from './viewport';

const DRAG_STEPS = { boardStep: LAYOUT.dragBoardStep, distanceStepFt: LAYOUT.dragDistanceStepFt, distanceMarginFt: LAYOUT.dragDistanceMarginFt };

const COLORS = {
  approach: '#3a2f22',
  lane: '#6b5537',
  boardLine: '#4a3a26',
  gutter: '#111827',
  beyond: '#1f2937',
  hatch: '#374151',
  foulLine: '#ef4444',
  marking: '#0f0f0f',
  dot: '#0f0f0f',
  pin: '#f8fafc',
  text: '#f8fafc',
  launch: '#fde047',
  lockRing: '#94a3b8',
  numberHalo: '#000',
};

interface Props {
  readonly state: CalcState;
  readonly view: CalcView;
  readonly cfg: LaneConfig;
  readonly dispatch: Dispatch<CalcAction>;
}

export function LaneSvg({ state, view, cfg, dispatch }: Props) {
  const [ref, size] = useElementSize<HTMLDivElement>({ width: 360, height: 420 });
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scene = useMemo(() => buildScene(state, view, cfg), [state, view, cfg]);
  const lastRowY = pinRowY(7, cfg);
  const [zp, setZp] = useState<ZoomPan>(NO_ZOOM);
  const [gesture, setGesture] = useState<GestureState>(IDLE);
  const gestureRef = useRef<GestureState>(IDLE);
  // While a marker is dragged the fitted view is frozen, so the lane doesn't rescale under the finger.
  const liveKeep = useMemo(() => scene.markers.map((m) => m.x), [scene]);
  const frozenKeep = useRef<readonly number[] | null>(null);
  const keepInViewX = gesture.mode === 'dragMarker' && frozenKeep.current ? frozenKeep.current : liveKeep;
  const vp = useMemo(
    () => makeViewport({ widthPx: size.width, heightPx: size.height, hand: state.hand, trueScale: state.trueScale, keepInViewX }, cfg, lastRowY, zp),
    [size, state.hand, state.trueScale, keepInViewX, cfg, lastRowY, zp],
  );
  const vpRef = useRef(vp);
  vpRef.current = vp;

  const apply = (intents: readonly GestureIntent[]) => {
    const v = vpRef.current;
    for (const it of intents) {
      switch (it.type) {
        case 'select':
          dispatch({ type: 'setActive', id: it.markerId });
          break;
        case 'dragMarker': {
          const pt = pxToLane(v, it.x, it.y, cfg);
          dispatch({ type: 'dragPoint', id: it.markerId, x: pt.x, y: pt.y, cfg, steps: DRAG_STEPS });
          break;
        }
        case 'dragEnd':
          frozenKeep.current = null;
          break;
        case 'tap':
          // Taps assign whole boards (spec §6); off-lane boards are allowed (rule 4).
          dispatch({ type: 'assignBoard', board: Math.round(pxToLane(v, it.x, it.y, cfg).x), cfg });
          break;
        case 'pan':
          setZp((z) => panBy(z, it.dx, it.dy, v.widthPx, v.heightPx));
          break;
        case 'pinch':
          setZp((z) => zoomAbout(panBy(z, it.dx, it.dy, v.widthPx, v.heightPx), it.scale, it.cx, it.cy, v.widthPx, v.heightPx));
          break;
      }
    }
  };

  const feed = (e: ReactPointerEvent<SVGSVGElement>, type: GestureEvent['type']) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const p = { id: e.pointerId, x: e.clientX - rect.left, y: e.clientY - rect.top };
    const markerEl = type === 'down' && e.target instanceof Element ? e.target.closest('[data-marker]') : null;
    const markerId = (markerEl?.getAttribute('data-marker') ?? null) as MarkerId | null;
    const ev: GestureEvent = type === 'down' ? { type, p, markerId } : { type, p };
    const before = gestureRef.current;
    const r = stepGesture(before, ev, LAYOUT.tapSlopPx);
    if (type === 'down') e.currentTarget.setPointerCapture?.(e.pointerId);
    if (r.state.mode === 'dragMarker' && before.mode !== 'dragMarker') frozenKeep.current = liveKeep;
    gestureRef.current = r.state;
    if (r.state.mode !== before.mode) setGesture(r.state);
    apply(r.intents);
  };

  // Wheel zoom needs a non-passive listener so the page doesn't scroll.
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY < 0 ? LAYOUT.wheelZoomStep : 1 / LAYOUT.wheelZoomStep;
      setZp((z) => zoomAbout(z, factor, e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const active = scene.markers.find((m) => m.id === state.activePoint) ?? null;
  const zoomed = vp.zoom > 1;

  return (
    <div ref={ref} className="lane-wrap">
      <svg
        ref={svgRef}
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label={`Lane, lateral scale ×${vp.lateralFactor}, zoom ×${vp.zoom.toFixed(1)}`}
        data-testid="lane-svg"
        onPointerDown={(e) => feed(e, 'down')}
        onPointerMove={(e) => feed(e, 'move')}
        onPointerUp={(e) => feed(e, 'up')}
        onPointerCancel={(e) => feed(e, 'cancel')}
      >
        <Background vp={vp} cfg={cfg} lastRowY={lastRowY} />
        <LaunchLine vp={vp} cfg={cfg} line={scene.line} />
        {scene.markers.map((m) => (
          <Marker key={m.id} vp={vp} cfg={cfg} m={m} active={m.id === state.activePoint} showLock={!(m.id === state.activePoint && hasLockButton(state, m.id))} />
        ))}
        {active && <ActiveLock vp={vp} cfg={cfg} m={active} state={state} dispatch={dispatch} />}
        <ScaleBadge vp={vp} trueScale={state.trueScale} />
      </svg>
      {zoomed && (
        <button type="button" className="lane-reset" onClick={() => setZp(NO_ZOOM)}>
          Reset view
        </button>
      )}
    </div>
  );
}

/**
 * Lock toggle beside the active marker. Slide locks go through the laydown
 * (decision M), so the slide has none; Kegel mode has no locks.
 */
function hasLockButton(state: CalcState, id: MarkerId): id is Exclude<MarkerId, 'slide'> {
  return state.mode === 'extended' && id !== 'slide';
}

function ActiveLock({ vp, cfg, m, state, dispatch }: { vp: Viewport; cfg: LaneConfig; m: LaneMarker; state: CalcState; dispatch: Dispatch<CalcAction> }) {
  const id = m.id;
  if (!hasLockButton(state, id)) return null;
  const locked = state.points[id].locked;
  const half = LAYOUT.touchTargetPx / 2;
  const cx = handedToPx(vp, m.x, cfg);
  const cy = yToPx(vp, m.y);
  // Sit to the side with more room so the button stays on screen.
  const bx = cx + half * 2 + LAYOUT.markerRadiusPx < vp.widthPx ? cx + half + LAYOUT.markerRadiusPx : cx - half - LAYOUT.markerRadiusPx;
  const label = `${locked ? 'Unlock' : 'Lock'} ${MARKER_NAMES[id].toLowerCase()} (lane marker)`;
  const toggle = () => dispatch({ type: 'toggleLock', id, currentX: m.x });
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={locked}
      data-testid="active-lock"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      }}
      style={{ cursor: 'pointer' }}
    >
      <circle cx={bx} cy={cy} r={half} fill="transparent" />
      <circle cx={bx} cy={cy} r={13} fill="#000" opacity={0.8} stroke={COLORS.lockRing} />
      <text x={bx} y={cy + 5} fontSize={14} textAnchor="middle">
        {locked ? '🔒' : '🔓'}
      </text>
    </g>
  );
}


function Background({ vp, cfg, lastRowY }: { vp: Viewport; cfg: LaneConfig; lastRowY: number }) {
  const gutter = inchesToBoards(cfg.gutterWidthIn, cfg);
  const capping = cfg.cappingWidthIn === null ? null : inchesToBoards(cfg.cappingWidthIn, cfg);
  const top = yToPx(vp, vp.yMax);
  const bottom = yToPx(vp, vp.yMin);
  const foul = yToPx(vp, 0);
  // Absolute-x spans as screen rectangles (absToPx flips direction, so sort).
  const span = (a: number, b: number) => {
    const [x1, x2] = [absToPx(vp, a), absToPx(vp, b)].sort((p, q) => p - q) as [number, number];
    return { x: x1, width: x2 - x1 };
  };
  const laneSpan = span(cfg.ballSideEdgeX, cfg.farEdgeX);
  const gutters = [span(cfg.ballSideEdgeX - gutter, cfg.ballSideEdgeX), span(cfg.farEdgeX, cfg.farEdgeX + gutter)];
  const outside = [span(vp.xAbsMin, cfg.ballSideEdgeX - gutter), span(cfg.farEdgeX + gutter, vp.xAbsMax)];
  const showAllNumbers = boardPx(vp) >= LAYOUT.allBoardNumbersMinPx;
  // Board numbers sit midway between the foul-line dots and the first approach row.
  const rows = [...cfg.approachDots.rowsBehindFoulLineFt].sort((a, b) => a - b);
  const homeNumbersY = yToPx(vp, -((rows[0] ?? 0) + (rows[1] ?? 0)) / 2);
  // Zoomed in, keep the numbers on screen (label placement only; no coordinate is clamped).
  const numbersY = Math.min(vp.heightPx - LAYOUT.numbersInsetBottomPx, Math.max(LAYOUT.numbersInsetTopPx, homeNumbersY));
  const boards = Array.from({ length: cfg.farEdgeX - cfg.ballSideEdgeX }, (_, i) => i + 1);
  const pinR = pinRadiusBoards(cfg) * boardPx(vp);
  // Rows are only 0.866 ft apart: cap the drawn height so rows stay distinct.
  const pinRy = Math.max(1.5, Math.min(pinR * LAYOUT.pinAspect, rowSpacingFt(cfg) * vp.pxPerFt * vp.zoom * LAYOUT.pinRowShare));

  return (
    <g aria-hidden="true">
      <defs>
        <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill={COLORS.beyond} />
          <line x1="0" y1="0" x2="0" y2="8" stroke={COLORS.hatch} strokeWidth="3" />
        </pattern>
      </defs>
      {/* Beyond the gutters: hatched while the capping width is unset (decision F). */}
      {outside.map((s, i) => (
        <rect key={`o${i}`} x={s.x} y={top} width={s.width} height={bottom - top} fill={capping === null ? 'url(#hatch)' : COLORS.beyond} />
      ))}
      {gutters.map((s, i) => (
        <rect key={`g${i}`} x={s.x} y={top} width={s.width} height={foul - top} fill={COLORS.gutter} />
      ))}
      <rect x={laneSpan.x} y={foul} width={laneSpan.width} height={bottom - foul} fill={COLORS.approach} />
      <rect x={laneSpan.x} y={top} width={laneSpan.width} height={foul - top} fill={COLORS.lane} />
      {boards.slice(0, -1).map((b) => {
        const x = absToPx(vp, b + 0.5);
        return <line key={`b${b}`} x1={x} x2={x} y1={top} y2={foul} stroke={COLORS.boardLine} strokeWidth={0.5} />;
      })}
      <line x1={laneSpan.x} x2={laneSpan.x + laneSpan.width} y1={foul} y2={foul} stroke={COLORS.foulLine} strokeWidth={2} />

      {/* Approach and foul-line dots (decision U). */}
      {cfg.approachDots.rowsBehindFoulLineFt.map((row) =>
        cfg.approachDots.boards.map((b) => (
          <circle
            key={`a${row}-${b}`}
            cx={absToPx(vp, b)}
            cy={yToPx(vp, -row) + (row === 0 ? LAYOUT.largeDotRadiusPx * 2 : 0)}
            r={b === cfg.approachDots.largeBoard ? LAYOUT.largeDotRadiusPx : LAYOUT.dotRadiusPx}
            fill={COLORS.text}
          />
        )),
      )}
      {cfg.laneDots.boards.map((b) => (
        <circle key={`d${b}`} cx={absToPx(vp, b)} cy={yToPx(vp, cfg.laneDots.y)} r={LAYOUT.dotRadiusPx} fill={COLORS.dot} />
      ))}
      {/* Arrows: triangles pointing downlane, centred on their distance. */}
      {cfg.arrowBoards.map((b, i) => {
        const d = cfg.arrowDistanceFt[i] ?? 0;
        const cx = absToPx(vp, b);
        const half = Math.max(2, boardPx(vp) * 0.45);
        const tip = yToPx(vp, d + LAYOUT.arrowLengthFt / 2);
        const base = yToPx(vp, d - LAYOUT.arrowLengthFt / 2);
        return <polygon key={`ar${b}`} points={`${cx},${tip} ${cx - half},${base} ${cx + half},${base}`} fill={COLORS.marking} />;
      })}
      {cfg.rangeFinders.flatMap((r) =>
        r.boards.map((b) => {
          const w = Math.max(1.5, LAYOUT.rangeFinderWidthBoards * boardPx(vp));
          return (
            <rect key={`rf${b}-${r.fromY}`} x={absToPx(vp, b) - w / 2} y={yToPx(vp, r.toY)} width={w} height={yToPx(vp, r.fromY) - yToPx(vp, r.toY)} fill={COLORS.marking} />
          );
        }),
      )}
      {/* Pins: physical positions (absolute = a rightie's handed frame). */}
      {PIN_NUMBERS.map((p) => {
        const c = pinCenter(p, 'right', cfg);
        return <ellipse key={`p${p}`} cx={absToPx(vp, c.x)} cy={yToPx(vp, c.y)} rx={pinR} ry={pinRy} fill={COLORS.pin} stroke="#94a3b8" />;
      })}
      {/* Board numbers along the bottom (every 5th until zoomed in). */}
      {boards
        .filter((b) => showAllNumbers || b % LAYOUT.boardNumberEvery === 0)
        .map((b) => (
          <text
            key={`n${b}`}
            stroke={COLORS.numberHalo}
            strokeWidth={3}
            paintOrder="stroke"
            x={absToPx(vp, b)}
            y={numbersY}
            dominantBaseline="middle"
            fill={COLORS.text}
            fontSize={showAllNumbers ? Math.min(13, boardPx(vp) * 0.55) : 12}
            fontWeight={b % LAYOUT.boardNumberEvery === 0 ? 700 : 400}
            textAnchor="middle"
          >
            {toHanded(b, vp.hand, cfg)}
          </text>
        ))}
      <text x={absToPx(vp, cfg.farEdgeX) - 2} y={yToPx(vp, lastRowY) - 12} fill={COLORS.text} fontSize={10} textAnchor="end" opacity={0.7}>
        pins
      </text>
    </g>
  );
}

function LaunchLine({ vp, cfg, line }: { vp: Viewport; cfg: LaneConfig; line: ReturnType<typeof buildScene>['line'] }) {
  if (!line) return null;
  const p = (pt: { x: number; y: number }) => ({ x: handedToPx(vp, pt.x, cfg), y: yToPx(vp, pt.y) });
  const a = p(line.laydown);
  const f = p(line.focal);
  if (!line.exit) return <line x1={a.x} y1={a.y} x2={f.x} y2={f.y} stroke={COLORS.launch} strokeWidth={2} />;
  const e = p(line.exit);
  return (
    <g data-testid="launch-line">
      <line x1={a.x} y1={a.y} x2={e.x} y2={e.y} stroke={COLORS.launch} strokeWidth={2} />
      {/* Past the exit point the line is a reference, not the ball's path (no hook model). */}
      <line x1={e.x} y1={e.y} x2={f.x} y2={f.y} stroke={COLORS.launch} strokeWidth={1.5} strokeDasharray="5 4" />
    </g>
  );
}

function Marker({ vp, cfg, m, active, showLock }: { vp: Viewport; cfg: LaneConfig; m: LaneMarker; active: boolean; showLock: boolean }) {
  const cx = handedToPx(vp, m.x, cfg);
  const cy = yToPx(vp, m.y);
  const r = LAYOUT.markerRadiusPx;
  return (
    <g
      role="img"
      aria-label={`${MARKER_NAMES[m.id]}${m.locked ? ', locked' : ''}${m.solid ? '' : ', off the lane'}${active ? ', selected' : ''}`}
      data-testid={`marker-${m.id}`}
      data-marker={m.id}
      style={{ cursor: 'grab' }}
    >
      {/* Invisible 44 px hit target (spec §6). */}
      <circle cx={cx} cy={cy} r={LAYOUT.touchTargetPx / 2} fill="transparent" />
      {active && <circle cx={cx} cy={cy} r={r + 4} fill="none" stroke={COLORS.text} strokeWidth={2} />}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={m.solid ? m.color : 'none'}
        stroke={m.color}
        strokeWidth={m.solid ? 1.5 : 2.5}
        strokeDasharray={m.solid ? undefined : '3 2'}
      />
      {m.locked && showLock && (
        <text x={cx + r + 1} y={cy - r + 2} fontSize={11} fill={COLORS.text}>
          🔒
        </text>
      )}
    </g>
  );
}

/** Bottom-left, over the approach-side gutter area, where no marker is ever drawn. */
function ScaleBadge({ vp, trueScale }: { vp: Viewport; trueScale: boolean }) {
  const label = trueScale ? 'true scale' : `lateral ×${vp.lateralFactor}`;
  const y = vp.heightPx - 26;
  return (
    <g data-testid="scale-badge">
      <rect x={6} y={y} width={label.length * 7 + 12} height={20} rx={4} fill="#000" opacity={0.75} />
      <text x={12} y={y + 14} fontSize={12} fill={COLORS.text} fontWeight={700}>
        {label}
      </text>
    </g>
  );
}
