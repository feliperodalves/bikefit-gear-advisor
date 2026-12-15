import { Bike } from 'lucide-react';
import { ZoneSchema } from '@bikefit/shared';

/** Placeholder shell; screens arrive in WO-2 to WO-4. */
export function App() {
  return (
    <main className="min-h-screen bg-slate-950 p-8 text-slate-100">
      <header className="flex items-center gap-3">
        <Bike className="h-8 w-8 text-emerald-400" />
        <h1 className="text-2xl font-semibold tracking-tight">BikeFit &amp; Gear Maintenance Advisor</h1>
      </header>
      <ul className="mt-6 flex gap-2">
        {ZoneSchema.options.map((zone) => (
          <li key={zone} className="rounded border border-slate-700 bg-slate-900 px-3 py-1 font-mono text-sm text-emerald-400">
            {zone}
          </li>
        ))}
      </ul>
    </main>
  );
}
