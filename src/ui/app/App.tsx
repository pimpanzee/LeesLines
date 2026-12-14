import { useReducer, useState } from 'react';
import { DEFAULT_CONFIG } from '../../geometry/index';
import { CalculatorScreen } from '../screens/Calculator';
import { Compare } from '../screens/Compare';
import { Generator } from '../screens/Generator';
import { HowCalculated } from '../screens/HowCalculated';
import { calcReducer, INITIAL_STATE } from '../state/calculator';
import { genReducer, initialGenState } from '../state/generator';

type Tab = 'calculator' | 'generator' | 'compare' | 'how';

/** Decision AD: four tabs. */
const TABS: readonly [Tab, string][] = [
  ['calculator', 'Calculator'],
  ['generator', 'Generator'],
  ['compare', 'Compare'],
  ['how', 'How it works'],
];

export function App() {
  const cfg = DEFAULT_CONFIG;
  const [tab, setTab] = useState<Tab>('calculator');
  // Session state shared by every screen (decision AC).
  const [calc, calcDispatch] = useReducer(calcReducer, INITIAL_STATE);
  const [gen, genDispatch] = useReducer(genReducer, cfg, initialGenState);
  return (
    <div className="app">
      <main className="screen">
        {/* The calculator stays mounted so the lane keeps its zoom across tabs. */}
        <div hidden={tab !== 'calculator'}>
          <CalculatorScreen cfg={cfg} state={calc} dispatch={calcDispatch} />
        </div>
        {tab === 'generator' && (
          <Generator cfg={cfg} calc={calc} calcDispatch={calcDispatch} gen={gen} genDispatch={genDispatch} onUseLine={() => setTab('calculator')} />
        )}
        {tab === 'compare' && <Compare cfg={cfg} calc={calc} />}
        {tab === 'how' && <HowCalculated cfg={cfg} />}
      </main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
