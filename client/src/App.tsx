import { useEffect, useState } from 'react';
import { Bike } from 'lucide-react';
import type { BikeType, BikeZone } from '@bikefit/shared';
import { BikeDiagramDemo } from './pages/BikeDiagramDemo';
import { BikeShowroom } from './pages/BikeShowroom';
import { ThemeToggle } from './components/ThemeToggle';
import { BikeFormModal } from './components/BikeFormModal';
import { GarageView } from './pages/GarageView';
import { BikeStage3D } from './three/BikeStage3D';
import { MAX_BIKES, useFleet, type NewBike } from './state/fleetStore';
import { useTheme } from './state/theme';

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

const NO_ZONES: Record<BikeZone, 'healthy'> = { saddle: 'healthy', cockpit: 'healthy', drivetrain: 'healthy', wheels_brakes: 'healthy' };

export function App() {
  const hash = useHash();
  const themeState = useTheme();
  const theme = themeState[0];
  const fleet = useFleet();
  const [adding, setAdding] = useState(false);
  const [previewType, setPreviewType] = useState<BikeType>('road');
  const full = fleet.bikes.length >= MAX_BIKES;
  const bikeId = hash.startsWith('#/bike/') ? hash.slice('#/bike/'.length) : null;
  const activeBike = fleet.bikes.find((b) => b.id === (bikeId ?? fleet.activeBikeId));
  const onboarding = fleet.bikes.length === 0 && hash !== DEMO_HASH;

  const create = (bike: NewBike) => {
    fleet.addBike(bike);
    setAdding(false);
    setPreviewType('road');
  };

  return (
    <main className="min-h-screen overflow-x-hidden bg-[var(--bg-stage)] p-4 text-[var(--ink-primary)] sm:p-8">
      <header className="flex flex-wrap items-center gap-3">
        <Bike aria-hidden="true" className="h-8 w-8 shrink-0 text-[var(--accent)]" />
        <h1 className="font-[family-name:var(--font-display)] text-xl uppercase tracking-wide sm:text-2xl">BikeFit &amp; Gear Maintenance Advisor</h1>
        {!onboarding && (
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
            <a className="text-[var(--ink-secondary)] underline" href="#/">Garage</a>
            {bikeId && activeBike && (
              <>
                <span aria-hidden="true">/</span>
                <span aria-current="page" className="text-[var(--accent)]">{activeBike.name}</span>
              </>
            )}
            <a className="ml-2 underline" href={DEMO_HASH}>Bike diagram demo</a>
          </nav>
        )}
        <div className="ml-auto flex items-center gap-3">
          {!onboarding && (
            <button
              type="button"
              disabled={full}
              onClick={() => setAdding(true)}
              className="min-h-11 rounded-md border border-[var(--border-subtle)] px-3 py-2 text-sm tabular-nums disabled:opacity-40"
            >
              + Add Bicycle <span className="text-[var(--ink-muted)]">{fleet.bikes.length} / {MAX_BIKES}</span>
            </button>
          )}
          <ThemeToggle state={themeState} />
        </div>
      </header>
      <div className="mt-6">
        {hash === DEMO_HASH ? (
          <BikeDiagramDemo />
        ) : onboarding ? (
          <section aria-label="Onboarding studio" className="grid items-center gap-6 lg:grid-cols-[1fr_28rem]">
            <BikeStage3D
              mode="onboarding"
              theme={theme}
              previewBikeType={previewType}
              bikes={[]}
              selectedBikeId={null}
              onSelectBike={() => {}}
              onAddBike={() => {}}
              zoneStates={NO_ZONES}
              selectedZone={null}
              onSelectZone={() => {}}
              className="min-h-[24rem] lg:h-[70vh]"
            />
            <div data-testid="preview-bike-type" data-type={previewType} className="flex justify-center">
              <BikeFormModal variant="onboarding" bikeType={previewType} onBikeTypeChange={setPreviewType} onSubmit={create} />
            </div>
          </section>
        ) : bikeId ? (
          <BikeShowroom bikeId={bikeId} theme={theme} />
        ) : (
          <GarageView theme={theme} onAddBike={() => setAdding(true)} />
        )}
      </div>
      {adding && !onboarding && !full && (
        <BikeFormModal variant="drawer" bikeType={previewType} onBikeTypeChange={setPreviewType} onSubmit={create} onCancel={() => setAdding(false)} />
      )}
    </main>
  );
}
