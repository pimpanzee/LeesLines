/** Spec §10: explains §3–5 in plain language and lists the active constants. */
import { describeConstants, type ConstantSource, type LaneConfig } from '../../geometry/index';

const SOURCE_TEXT: Readonly<Record<ConstantSource, string>> = {
  spec: 'spec',
  diagram: 'from your diagram',
  userSupplied: 'you supplied',
  unset: 'not set',
  derived: 'derived',
  numericSafety: 'numeric safety limit',
  appChoice: 'app choice',
};

export function HowCalculated({ cfg }: { cfg: LaneConfig }) {
  return (
    <article className="how">
      <h1>How this is calculated</h1>

      <h2>One straight line</h2>
      <p>
        Every targeting point sits on one straight line across the lane: where the ball lands (laydown), what you look at
        (visual target), where the ball should be at the end of the oil (exit point), and a reference past it (focal point).
        Two points you lock decide the line; the app works out the rest. It does not model hook: past the exit point the
        line is a reference, not the ball&apos;s path.
      </p>

      <h2>Boards and distances</h2>
      <p>
        Boards count from your ball-side gutter, so board 1 is on the right for a right-hander and on the left for a
        left-hander. Distances are in feet from the foul line. Points can fall off the lane; the app never pulls them back
        onto it, and says where they are instead, measured from the lane edge.
      </p>

      <h2>Kegel canonical mode</h2>
      <p>
        From Kegel&apos;s <em>3 Point Targeting with Quiet Eye</em>: the exit point is board (pattern length − {cfg.kegel.exitOffsetFt}) at the
        end of the pattern; the focal point is a pin part you choose; the visual target is where the line crosses your
        target distance. For straight-up play the laydown is taken at the exit board and the slide foot goes {cfg.kegel.slideInsideBoards} boards
        inside it. Everything else, including deep lines and off-lane focal points, is labeled as an app extension.
      </p>

      <h2>Feet</h2>
      <p>
        Laydown = slide − laydown offset. Start = slide − drift, where positive drift is toward the far gutter. If a
        measurement is missing the app says which one, and doesn&apos;t guess.
      </p>

      <h2>Generator</h2>
      <p>
        One line per slide position, all through the same exit point (Kegel default: pattern length −{' '}
        {cfg.kegel.exitOffsetFt}, or your own exit board). Each slide gives a laydown through your laydown offset, and the
        line through that laydown and the exit point gives the visual target, focal point and angle. Without a laydown
        offset there is no laydown, so the generator shows no numbers. Default slides:{' '}
        {cfg.generatorDefaultSlides.join(', ')}. A slide past board 39 is off the approach and always warns. &quot;Use this
        line&quot; is an app extension: it locks that row&apos;s laydown and exit point in the Calculator.
      </p>

      <h2>Compare angles</h2>
      <p>
        Holds the Calculator&apos;s exit point fixed and moves the laydown by{' '}
        {cfg.compareDeltas.map((d) => (d > 0 ? `+${d}` : `${d}`)).join(' and ')} boards. While the laydown offset stays the
        same, a slide move is the same laydown move, so this works without an offset; the slide board itself needs one.
        The feet:eyes ratio is 1 − visual target distance / exit distance: how many boards your eyes move for each board
        your feet move.
      </p>

      <h2>Rounding</h2>
      <p>
        Boards show to the nearest half board, differences to 0.1 board, angles to 0.1°, distances to 0.1 ft, and the
        feet:eyes ratio to 0.01. Tap any number to see the exact value and what it came from.
      </p>

      <h2>Active constants</h2>
      <table className="constants">
        <thead>
          <tr>
            <th scope="col">Constant</th>
            <th scope="col">Value</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          {describeConstants(cfg).map((c) => (
            <tr key={c.key} className={`src-${c.source}`}>
              <td>{c.label}</td>
              <td>{c.value}</td>
              <td>{SOURCE_TEXT[c.source]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}
