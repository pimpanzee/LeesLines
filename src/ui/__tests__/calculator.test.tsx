// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG as cfg } from '../../geometry/index';
import { App } from '../app/App';
import { Calculator } from '../screens/Calculator';

afterEach(cleanup);

const results = () => screen.getByRole('region', { name: 'Results' });
const chip = (name: string) => within(results()).getByRole('button', { name: new RegExp(`^${name}:`) });

describe('Calculator', () => {
  it('shows the T3 example from the geometry engine, rounded for display', () => {
    render(<Calculator cfg={cfg} />);
    expect(screen.getByText(/Example line \(golden test T3\)/)).toBeInTheDocument();
    expect(chip('Visual target board')).toHaveTextContent('25.0');
    expect(chip('Visual target distance')).toHaveTextContent('15.0 ft');
    expect(chip('Focal point board')).toHaveTextContent('-4.0'); // −3.80 → nearest 0.5
    expect(chip('Launch angle')).toHaveTextContent('3.2°');
    expect(within(results()).getByText('ball-side gutter')).toBeInTheDocument();
    expect(screen.getByText(/Focal point is 4\.3 boards into the ball-side gutter/)).toBeInTheDocument();
  });

  it('shows the exact value, source and inputs on tap', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    await user.click(chip('Focal point board'));
    expect(chip('Focal point board')).toHaveAttribute('aria-expanded', 'true');
    const note = within(results()).getByRole('note');
    expect(note).toHaveTextContent(/Exact: -3\.8/);
    expect(note).toHaveTextContent('Source: computed');
    expect(note).toHaveTextContent('Formula: x0 + m·y');
  });

  it('names missing feet measurements instead of guessing', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    expect(within(results()).getAllByText('missing: laydown offset')).toHaveLength(2);
    await user.type(screen.getByRole('textbox', { name: /Laydown offset/ }), '3');
    expect(chip('Slide position')).toHaveTextContent('37.5'); // 37.6 → 37.5
    expect(within(results()).getByText('missing: drift')).toBeInTheDocument();
  });

  it('asks for another locked point when only one is locked', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    await user.click(screen.getByRole('button', { name: 'Unlock visual target' }));
    expect(within(results()).getByText(/Needs one more locked point/)).toBeInTheDocument();
    expect(screen.getByTestId('lane-svg').querySelectorAll('[data-testid^="marker-"]')).toHaveLength(0);
  });

  it('reports a structured error for input that is not a number', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    const field = screen.getByRole('textbox', { name: /^Pattern length/ });
    await user.clear(field);
    await user.type(field, 'abc');
    expect(screen.getByText(/pattern length must be a finite number/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });

  it('sets the visual target distance from an arrow', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    await user.click(screen.getByRole('button', { name: '25 arrow, 14 ft' }));
    expect(chip('Visual target distance')).toHaveTextContent('14.0 ft');
    expect(screen.queryByText(/Example line/)).not.toBeInTheDocument();
  });

  it('keeps handed numbers when switching hands, and mirrors only the drawing', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    const before = screen.getByTestId('marker-exit').querySelector('circle')?.getAttribute('cx');
    await user.click(screen.getByRole('radio', { name: 'Left' }));
    expect(chip('Visual target board')).toHaveTextContent('25.0');
    const after = screen.getByTestId('marker-exit').querySelector('circle')?.getAttribute('cx');
    expect(after).not.toBe(before);
  });

  it('labels Kegel rules as Kegel defaults and the laydown gap as an app extension', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    await user.click(screen.getByRole('radio', { name: 'Kegel canonical' }));
    const field = screen.getByRole('textbox', { name: /^Pattern length/ });
    await user.clear(field);
    await user.type(field, '43');
    expect(within(results()).getByText('Feet: slide (Kegel default)')).toBeInTheDocument();
    expect(chip('Kegel slide')).toHaveTextContent('18.0');
    expect(chip('Visual target board')).toHaveTextContent('12.0'); // 11.81 → 12.0
    expect(within(results()).getByText(/App extension: Kegel's feet assume the laydown at 12\.0/)).toBeInTheDocument();
    expect(chip('Laydown gap')).toHaveTextContent('-0.3');
  });

  it('shows the lateral scale badge and switches to true scale', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    expect(screen.getByTestId('scale-badge')).toHaveTextContent(/lateral ×\d+/);
    await user.click(screen.getByRole('checkbox', { name: 'True scale' }));
    expect(screen.getByTestId('scale-badge')).toHaveTextContent('true scale');
  });

  it('marks the off-lane focal hollow and locked points with a lock', () => {
    render(<Calculator cfg={cfg} />);
    expect(screen.getByRole('img', { name: 'Focal point, off the lane' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Exit point, locked' })).toBeInTheDocument();
  });
});

describe('Number fields', () => {
  it('clearing a locked board and retyping never shows NaN', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    const f = screen.getByRole('textbox', { name: /visual target board/i });
    await user.clear(f);
    expect(f).toHaveValue('');
    await user.type(f, '20');
    expect(f).toHaveValue('20');
    expect(chip('Visual target board')).toHaveTextContent('20.0');
  });
});

describe('Lane gestures', () => {
  const center = (id: string) => {
    const dot = screen.getByTestId(`marker-${id}`).querySelectorAll('circle')[0] as SVGCircleElement;
    return { el: dot, x: Number(dot.getAttribute('cx')), y: Number(dot.getAttribute('cy')) };
  };
  const pointer = (el: Element, type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) =>
    fireEvent[type](el, { pointerId: 1, clientX: x, clientY: y, bubbles: true });

  it('dragging the exit point moves its board and keeps it locked', () => {
    render(<Calculator cfg={cfg} />);
    const exitBoard = screen.getByRole('textbox', { name: /exit point board/i });
    expect(exitBoard).toHaveValue('9');
    const { el, x, y } = center('exit');
    pointer(el, 'pointerDown', x, y);
    pointer(el, 'pointerMove', x - 40, y);
    pointer(el, 'pointerUp', x - 40, y);
    expect(exitBoard).not.toHaveValue('9');
    expect(Number((exitBoard as HTMLInputElement).value)).toBeGreaterThan(9); // board 1 is on the right
    expect(screen.getByRole('img', { name: /Exit point, locked, selected/ })).toBeInTheDocument();
  });

  it('tapping a marker selects it and its lock button locks it where it is', async () => {
    const user = userEvent.setup();
    render(<Calculator cfg={cfg} />);
    const { el, x, y } = center('laydown');
    pointer(el, 'pointerDown', x, y);
    pointer(el, 'pointerUp', x, y);
    expect(screen.getByRole('img', { name: 'Laydown, selected' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lock laydown (lane marker)' }));
    expect(screen.getByRole('img', { name: 'Laydown, locked, selected' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unlock laydown (lane marker)' })).toBeInTheDocument();
  });

  it('tapping the lane gives that board to the active point', () => {
    render(<Calculator cfg={cfg} />);
    const svg = screen.getByTestId('lane-svg');
    const vt = center('visualTarget');
    // Tap 30 px right of the visual target: a lower board for a right-hander.
    pointer(svg, 'pointerDown', vt.x + 30, vt.y + 60);
    pointer(svg, 'pointerUp', vt.x + 30, vt.y + 60);
    const v = Number((screen.getByRole('textbox', { name: /visual target board/i }) as HTMLInputElement).value);
    expect(Number.isInteger(v)).toBe(true);
    expect(v).toBeLessThan(25);
  });
});

describe('App', () => {
  it('opens on the calculator and keeps its inputs across tabs', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.type(screen.getByRole('textbox', { name: /Laydown offset/ }), '3');
    await user.click(screen.getByRole('button', { name: 'How it works' }));
    expect(screen.getByRole('heading', { name: 'How this is calculated' })).toBeInTheDocument();
    expect(screen.getAllByText('not set').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('row', { name: /Arrow distances/ })).toHaveTextContent('from your diagram');
    await user.click(screen.getByRole('button', { name: 'Calculator' }));
    expect(screen.getByRole('textbox', { name: /Laydown offset/ })).toHaveValue('3');
  });
});
