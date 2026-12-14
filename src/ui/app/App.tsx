import { useState } from 'react';
import { DEFAULT_CONFIG } from '../../geometry/index';
import { Calculator } from '../screens/Calculator';
import { HowCalculated } from '../screens/HowCalculated';

type Tab = 'calculator' | 'how';

/** Decision X: only built screens appear in the nav. */
const TABS: readonly [Tab, string][] = [
  ['calculator', 'Calculator'],
  ['how', 'How it works'],
];

export function App() {
  const [tab, setTab] = useState<Tab>('calculator');
  const cfg = DEFAULT_CONFIG;
  return (
    <div className="app">
      <main className="screen">
        {/* Calculator stays mounted so its inputs survive a visit to the other tab. */}
        <div hidden={tab !== 'calculator'}>
          <Calculator cfg={cfg} />
        </div>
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
