import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { BikeType, BikeZone, HealthState } from '@bikefit/shared';
import type { Theme } from '../state/theme';
import { ZONE_ORDER } from '../components/RoadBikeDiagram';
import { BAY_COUNT, GarageScene, bayLabel, type StageBike } from './GarageScene';
import { ShowroomScene, ZonePin } from './ShowroomScene';

export type StageMode = 'onboarding' | 'garage' | 'showroom';

export interface BikeStage3DProps {
  mode: StageMode;
  theme: Theme;
  bikes: StageBike[];
  selectedBikeId: string | null;
  onSelectBike: (id: string) => void;
  onAddBike: (bayIndex: number) => void;
  /** Bike type shown on the onboarding pedestal. */
  previewBikeType?: BikeType;
  zoneStates: Record<BikeZone, HealthState>;
  selectedZone: BikeZone | null;
  onSelectZone: (zone: BikeZone) => void;
  className?: string;
}

export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') ?? canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

const CAMERA: Record<StageMode, { position: THREE.Vector3; target: THREE.Vector3 }> = {
  // ~35° elevated overview of the 4 bays.
  garage: { position: new THREE.Vector3(0, 4.2, 6.2), target: new THREE.Vector3(0, 0.3, 0) },
  showroom: { position: new THREE.Vector3(0.8, 1.3, 3.4), target: new THREE.Vector3(0, 0.6, 0) },
  onboarding: { position: new THREE.Vector3(0.8, 1.3, 3.4), target: new THREE.Vector3(0, 0.6, 0) },
};

/** Flies the camera to the mode's preset, then hands over to OrbitControls. */
function CameraRig({ mode, reducedMotion }: { mode: StageMode; reducedMotion: boolean }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; enabled: boolean; update: () => void } | null;
  const flying = useRef(true);
  const lookAt = useRef(CAMERA[mode].target.clone());
  useEffect(() => {
    flying.current = true;
  }, [mode]);
  useFrame((_, delta) => {
    if (!flying.current) return;
    const goal = CAMERA[mode];
    const t = reducedMotion ? 1 : 1 - Math.exp(-delta * 3);
    camera.position.lerp(goal.position, t);
    lookAt.current.lerp(goal.target, t);
    if (controls) {
      controls.enabled = false;
      controls.target.copy(lookAt.current);
      controls.update();
    } else {
      camera.lookAt(lookAt.current);
    }
    if (camera.position.distanceTo(goal.position) < 0.01) {
      flying.current = false;
      if (controls) controls.enabled = true;
    }
  });
  return null;
}

function StageFallback({ mode, bikes, selectedBikeId, onSelectBike, onAddBike, zoneStates, selectedZone, onSelectZone, className }: BikeStage3DProps) {
  const btn = 'min-h-11 min-w-11 rounded-md border px-3 py-2 text-left';
  return (
    <div data-testid="bike-stage-fallback" className={className}>
      {mode === 'garage' && (
        <ul aria-label="Garage bays" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: BAY_COUNT }, (_, i) => {
            const bike = bikes[i];
            return (
              <li key={i}>
                {bike ? (
                  <button
                    type="button"
                    data-bay={i + 1}
                    data-state={bike.health}
                    aria-pressed={bike.id === selectedBikeId}
                    aria-label={`${bayLabel(i)}: ${bike.name}, ${bike.health}`}
                    onClick={() => onSelectBike(bike.id)}
                    className={`${btn} w-full ${bike.id === selectedBikeId ? 'border-[var(--border-active)]' : 'border-[var(--border-subtle)]'}`}
                  >
                    <span className="block font-[family-name:var(--font-display)] text-sm text-[var(--ink-muted)]">{bayLabel(i)}</span>
                    <span className="block text-[var(--ink-primary)]">{bike.name}</span>
                  </button>
                ) : (
                  <button type="button" data-bay={i + 1} aria-label={`Add bicycle to ${bayLabel(i)}`} onClick={() => onAddBike(i)} className={`${btn} w-full border-dashed border-[var(--border-subtle)]`}>
                    <span className="block font-[family-name:var(--font-display)] text-sm text-[var(--ink-muted)]">{bayLabel(i)}</span>
                    <span aria-hidden="true" className="text-[var(--accent)]">+</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mode === 'showroom' && (
        <div role="group" aria-label="Bike zones" className="flex gap-3">
          {ZONE_ORDER.map((zone) => (
            <ZonePin key={zone} zone={zone} state={zoneStates[zone]} selected={selectedZone === zone} onSelect={onSelectZone} />
          ))}
        </div>
      )}
    </div>
  );
}

/** The app's single persistent WebGL canvas; scenes swap inside it per mode. */
export function BikeStage3D(props: BikeStage3DProps) {
  const [webgl] = useState(isWebGLAvailable);
  const reducedMotion = usePrefersReducedMotion();
  if (!webgl) return <StageFallback {...props} />;

  const { mode, theme, bikes, selectedBikeId, previewBikeType = 'road', className } = props;
  const active = bikes.find((b) => b.id === selectedBikeId);
  return (
    <div className={className} data-testid="bike-stage-3d">
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 40, position: CAMERA[mode].position.toArray() }}>
        <color attach="background" args={[theme === 'dark' ? '#05070C' : '#F4F5F7']} />
        <ambientLight intensity={theme === 'dark' ? 0.25 : 0.6} />
        <directionalLight position={[3, 6, 4]} intensity={1.2} castShadow />
        {/* Procedural studio env: no remote .hdr, works offline. */}
        <Environment resolution={256}>
          <Lightformer form="rect" intensity={2} color="#FFFFFF" position={[0, 5, -2]} scale={[10, 1, 1]} />
          <Lightformer form="rect" intensity={1.2} color="#FFF4E0" position={[-5, 2, 1]} rotation-y={Math.PI / 2} scale={[8, 0.6, 1]} />
          <Lightformer form="rect" intensity={0.8} color="#FCA311" position={[5, 1.5, 1]} rotation-y={-Math.PI / 2} scale={[8, 0.4, 1]} />
        </Environment>
        <CameraRig mode={mode} reducedMotion={reducedMotion} />
        {mode === 'garage' && (
          <GarageScene bikes={bikes} theme={theme} selectedBikeId={selectedBikeId} onSelectBike={props.onSelectBike} onAddBike={props.onAddBike} />
        )}
        {mode === 'onboarding' && <ShowroomScene bikeType={previewBikeType} theme={theme} reducedMotion={reducedMotion} />}
        {mode === 'showroom' && active && (
          <ShowroomScene
            bikeType={active.bikeType}
            theme={theme}
            reducedMotion={reducedMotion}
            status={active.health}
            zoneStates={props.zoneStates}
            selectedZone={props.selectedZone}
            onSelectZone={props.onSelectZone}
          />
        )}
      </Canvas>
    </div>
  );
}
