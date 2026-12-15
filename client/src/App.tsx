import { useEffect, useState } from 'react';
import { Bike } from 'lucide-react';
import { ZoneSchema } from '@bikefit/shared';
import { BikeDiagramDemo } from './pages/BikeDiagramDemo';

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

export function App() {
  const hash = useHash();
  return (
    <main className="min-h-screen overflow-x-hidden bg-slate-950 p-4 text-slate-100 sm:p-8">
      <header className="flex items-center gap-3">
        <Bike aria-hidden="true" className="h-8 w-8 shrink-0 text-emerald-400" />
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">BikeFit &amp; Gear Maintenance Advisor</h1>
      </header>
      <nav className="mt-4 flex gap-4 text-sm">
        <a className="text-sky-400 underline" href="#/">Home</a>
        <a className="text-sky-400 underline" href={DEMO_HASH}>Bike diagram demo</a>
      </nav>
      <div className="mt-6">
        {hash === DEMO_HASH ? (
          <BikeDiagramDemo />
        ) : (
          <ul className="flex flex-wrap gap-2">
            {ZoneSchema.options.map((zone) => (
              <li key={zone} className="rounded border border-slate-700 bg-slate-900 px-3 py-1 font-mono text-sm text-emerald-400">
                {zone}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
