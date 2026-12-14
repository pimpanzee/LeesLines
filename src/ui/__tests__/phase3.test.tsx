// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../app/App';

afterEach(cleanup);

const tab = (name: string) => screen.getByRole('button', { name });
const setField = async (user: ReturnType<typeof userEvent.setup>, name: RegExp, value: string) => {
  const f = screen.getByRole('textbox', { name });
  await user.clear(f);
  if (value) await user.type(f, value);
};

describe('Generator tab', () => {
  it('shows the named gap without a laydown offset (T10), then one row per slide', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(tab('Generator'));
    const out = () => screen.getByRole('region', { name: 'Alignments' });
    expect(within(out()).getByText(/missing: laydown offset/)).toBeInTheDocument();
    expect(within(out()).queryAllByRole('listitem')).toHaveLength(0);

    await setField(user, /^Laydown offset/, '6');
    const rows = within(out()).getAllByRole('listitem', { name: /^Slide / });
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Slide 25.0', 'Slide 30.0', 'Slide 35.0', 'Slide 40.0']);
    // Slide 40 always warns (decision S); off-lane focal points carry their location label.
    expect(within(rows[3]!).getByText(/slide position is off the approach/)).toBeInTheDocument();
    expect(within(rows[0]!).queryByText(/off the approach/)).toBeNull();
    expect(within(rows[3]!).getAllByText('ball-side gutter').length).toBeGreaterThan(0);
    // Every value expands to its inputs.
    await user.click(within(rows[1]!).getByRole('button', { name: /^Laydown: 24\.0/ }));
    expect(within(rows[1]!).getByRole('note')).toHaveTextContent('slide position − laydown offset');
  });

  it('"Use this line" loads the row into the calculator', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(tab('Generator'));
    await setField(user, /^Laydown offset/, '6');
    const row = screen.getByRole('listitem', { name: 'Slide 30.0' });
    await user.click(within(row).getByRole('button', { name: /Use this line/ }));
    expect(tab('Calculator')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('textbox', { name: /laydown point board/i })).toHaveValue('24');
    expect(screen.getByRole('textbox', { name: /exit point board/i })).toHaveValue('9');
    expect(screen.getByRole('button', { name: 'Lock visual target' })).toBeInTheDocument();
  });

  it('shares inputs with the calculator (decision AC)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(tab('Generator'));
    await setField(user, /^Laydown offset/, '3');
    await user.click(tab('Calculator'));
    expect(screen.getByRole('textbox', { name: /^Laydown offset/ })).toHaveValue('3');
  });
});

describe('Compare tab', () => {
  it('shows T8 on the T2 line: VT 23.0, +3.1, ratio 0.63, and the slide gap', async () => {
    const user = userEvent.setup();
    render(<App />);
    await setField(user, /visual target board/i, '20'); // T3 → T2
    await user.click(tab('Compare'));
    expect(screen.getByRole('button', { name: /^Feet to eyes ratio: 0\.63\./ })).toBeInTheDocument();
    const plus = screen.getByRole('listitem', { name: 'Feet +5.0 boards (inside)' });
    expect(within(plus).getByRole('button', { name: /^Visual target board: 23\.0\./ })).toBeInTheDocument();
    expect(within(plus).getByRole('button', { name: /^Visual target move: \+3\.1\./ })).toBeInTheDocument();
    expect(within(plus).getByRole('button', { name: /^Focal point board: -2\.5\./ })).toBeInTheDocument();
    expect(within(plus).getByText('missing: laydown offset')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Feet to eyes ratio/ }));
    expect(screen.getByRole('note')).toHaveTextContent(/Exact: 0\.625/);
  });

  it('asks for a calculator line when there is none', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Unlock exit point' }));
    await user.click(tab('Compare'));
    expect(within(screen.getByRole('region', { name: 'Comparison' })).getByText(/Needs one more locked point.*Set up a line on the Calculator first\./)).toBeInTheDocument();
  });
});
