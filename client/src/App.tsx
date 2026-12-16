import { useEffect, useState } from 'react';
import { Bike } from 'lucide-react';
import type { BikeZone } from '@bikefit/shared';
import { BikeDiagramDemo } from './pages/BikeDiagramDemo';
import { FitTriage } from './pages/FitTriage';
import { GearTracker } from './pages/GearTracker';
import { ThemeToggle } from './components/ThemeToggle';

export const DEMO_HASH = '#/demo/bike-diagram';

/** Minimal hash routing (no router dependency) until real screens land. */
function useHash() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return hash;
}

const TABS = [
  { id: 'fit-triage', label: 'Fit Triage' },
  { id: 'gear', label: 'Gear' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/** Tabs share one diagram selection so sibling views (WO-4) stay in sync. */
function TabShell() {
  const [tab, setTab] = useState<TabId>('fit-triage');
  const [selectedZone, setSelectedZone] = useState<BikeZone | null>(null);
  return (
    <>
      <div role="tablist" className="mb-4 flex gap-2 border-b border-slate-800">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-sm font-medium ${tab === t.id ? 'border-b-2 border-emerald-400 text-emerald-400' : 'text-slate-400'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'fit-triage' && <FitTriage selectedZone={selectedZone} onSelectZone={setSelectedZone} />}
        {tab === 'gear' && <GearTracker selectedZone={selectedZone} onSelectZone={setSelectedZone} />}
      </div>
    </>
  );
}

export function App() {
  const hash = useHash();
  return (
    <main className="min-h-screen overflow-x-hidden bg-slate-950 p-4 text-slate-100 sm:p-8">
      <header className="flex items-center gap-3">
        <Bike aria-hidden="true" className="h-8 w-8 shrink-0 text-emerald-400" />
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">BikeFit &amp; Gear Maintenance Advisor</h1>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>
      <nav className="mt-4 flex gap-4 text-sm">
        <a className="text-sky-400 underline" href="#/">Home</a>
        <a className="text-sky-400 underline" href={DEMO_HASH}>Bike diagram demo</a>
      </nav>
      <div className="mt-6">
        {hash === DEMO_HASH ? <BikeDiagramDemo /> : <TabShell />}
      </div>
    </main>
  );
}
