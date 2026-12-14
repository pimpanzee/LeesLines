/** Overhead lane drawing (spec §6). Static in Phase 2a. */
import { useMemo } from 'react';
import { inchesToBoards, PIN_NUMBERS, toHanded, pinCenter, pinRadiusBoards, pinRowY, rowSpacingFt, type LaneConfig } from '../../geometry/index';
import type { CalcState, CalcView } from '../state/calculator';
import { LAYOUT } from './layout';
import { buildScene, MARKER_NAMES, type LaneMarker } from './markers';
import { useElementSize } from './useElementSize';
import { absToPx, handedToPx, makeViewport, yToPx, type Viewport } from './viewport';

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
};

interface Props {
  readonly state: CalcState;
  readonly view: CalcView;
  readonly cfg: LaneConfig;
}

export function LaneSvg({ state, view, cfg }: Props) {
  const [ref, size] = useElementSize<HTMLDivElement>({ width: 360, height: 420 });
  const scene = useMemo(() => buildScene(state, view, cfg), [state, view, cfg]);
  const lastRowY = pinRowY(7, cfg);
  const vp = useMemo(
    () =>
      makeViewport(
        { widthPx: size.width, heightPx: size.height, hand: state.hand, trueScale: state.trueScale, keepInViewX: scene.markers.map((m) => m.x) },
        cfg,
        lastRowY,
      ),
    [size, state.hand, state.trueScale, scene, cfg, lastRowY],
  );

  return (
    <div ref={ref} className="lane-wrap">
      <svg
        width={size.width}
        height={size.height}
        viewBox={`0 0 ${size.width} ${size.height}`}
        role="img"
        aria-label={`Lane, lateral scale ×${vp.lateralFactor}`}
        data-testid="lane-svg"
      >
        <Background vp={vp} cfg={cfg} lastRowY={lastRowY} />
        <LaunchLine vp={vp} cfg={cfg} line={scene.line} />
        {scene.markers.map((m) => (
          <Marker key={m.id} vp={vp} cfg={cfg} m={m} />
        ))}
        <ScaleBadge vp={vp} trueScale={state.trueScale} />
      </svg>
    </div>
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
  const showAllNumbers = vp.pxPerBoard >= LAYOUT.allBoardNumbersMinPx;
  // Board numbers sit midway between the foul-line dots and the first approach row.
  const rows = [...cfg.approachDots.rowsBehindFoulLineFt].sort((a, b) => a - b);
  const numbersY = yToPx(vp, -((rows[0] ?? 0) + (rows[1] ?? 0)) / 2);
  const boards = Array.from({ length: cfg.farEdgeX - cfg.ballSideEdgeX }, (_, i) => i + 1);
  const pinR = pinRadiusBoards(cfg) * vp.pxPerBoard;
  // Rows are only 0.866 ft apart: cap the drawn height so rows stay distinct.
  const pinRy = Math.max(1.5, Math.min(pinR * LAYOUT.pinAspect, rowSpacingFt(cfg) * vp.pxPerFt * LAYOUT.pinRowShare));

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
        const half = Math.max(2, vp.pxPerBoard * 0.45);
        const tip = yToPx(vp, d + LAYOUT.arrowLengthFt / 2);
        const base = yToPx(vp, d - LAYOUT.arrowLengthFt / 2);
        return <polygon key={`ar${b}`} points={`${cx},${tip} ${cx - half},${base} ${cx + half},${base}`} fill={COLORS.marking} />;
      })}
      {cfg.rangeFinders.flatMap((r) =>
        r.boards.map((b) => {
          const w = Math.max(1.5, LAYOUT.rangeFinderWidthBoards * vp.pxPerBoard);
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
            x={absToPx(vp, b)}
            y={numbersY}
            dominantBaseline="middle"
            fill={COLORS.text}
            fontSize={showAllNumbers ? Math.min(13, vp.pxPerBoard * 0.8) : 12}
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

function Marker({ vp, cfg, m }: { vp: Viewport; cfg: LaneConfig; m: LaneMarker }) {
  const cx = handedToPx(vp, m.x, cfg);
  const cy = yToPx(vp, m.y);
  const r = LAYOUT.markerRadiusPx;
  return (
    <g role="img" aria-label={`${MARKER_NAMES[m.id]}${m.locked ? ', locked' : ''}${m.solid ? '' : ', off the lane'}`} data-testid={`marker-${m.id}`}>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={m.solid ? m.color : 'none'}
        stroke={m.color}
        strokeWidth={m.solid ? 1.5 : 2.5}
        strokeDasharray={m.solid ? undefined : '3 2'}
      />
      {m.locked && (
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
