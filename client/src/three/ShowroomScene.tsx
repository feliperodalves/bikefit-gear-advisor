import { Html, OrbitControls } from '@react-three/drei';
import type { BikeType, BikeZone, HealthState } from '@bikefit/shared';
import type { Theme } from '../state/theme';
import { ZONE_NAMES, ZONE_ORDER } from '../components/RoadBikeDiagram';
import { BikeModel3D } from './BikeModel3D';
import { STATUS_COLORS } from './GarageScene';

const PLINTH_RADIUS = 1.3;
const PLINTH_HEIGHT = 0.06;

/** Pin anchors on a normalised broadside bike (X = length, tyres at y = 0). */
const PIN_POSITIONS: Record<BikeType, Record<BikeZone, [number, number, number]>> = {
  road: { saddle: [-0.3, 1.05, 0], cockpit: [0.5, 1.0, 0], drivetrain: [-0.05, 0.35, 0.12], wheels_brakes: [0.65, 0.45, 0.08] },
  mtb: { saddle: [-0.3, 1.1, 0], cockpit: [0.45, 1.1, 0], drivetrain: [-0.05, 0.4, 0.14], wheels_brakes: [0.65, 0.5, 0.1] },
};

export interface ZonePinProps {
  zone: BikeZone;
  state: HealthState;
  selected: boolean;
  onSelect: (zone: BikeZone) => void;
}

/** 44×44 px `+` hotspot; shared by the 3D pins and the DOM fallback. */
export function ZonePin({ zone, state, selected, onSelect }: ZonePinProps) {
  return (
    <button
      type="button"
      data-zone={zone}
      data-state={state}
      aria-pressed={selected}
      aria-label={`${ZONE_NAMES[zone]}: ${state}`}
      onClick={() => onSelect(zone)}
      className={`relative flex h-11 w-11 items-center justify-center rounded-full border-2 bg-[var(--bg-surface)] text-xl font-semibold text-[var(--ink-primary)] backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
        selected ? 'border-[var(--accent)]' : 'border-[var(--border-subtle)]'
      }`}
    >
      <span aria-hidden="true">+</span>
      <span aria-hidden="true" className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full" style={{ background: `var(--status-${state})` }} />
    </button>
  );
}

export interface ShowroomSceneProps {
  bikeType: BikeType;
  theme: Theme;
  reducedMotion: boolean;
  /** Omit to show the turntable without pins (onboarding preview). */
  zoneStates?: Record<BikeZone, HealthState>;
  selectedZone?: BikeZone | null;
  onSelectZone?: (zone: BikeZone) => void;
  /** Ring tint; defaults to Signal Gold. */
  status?: HealthState;
}

export function ShowroomScene({ bikeType, theme, reducedMotion, zoneStates, selectedZone = null, onSelectZone, status }: ShowroomSceneProps) {
  const ring = status && status !== 'healthy' ? STATUS_COLORS[theme][status] : '#FCA311';
  return (
    <group>
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.6}
        minDistance={2.2}
        maxDistance={6}
        minPolarAngle={0.25}
        maxPolarAngle={Math.PI / 2 - 0.08}
        target={[0, 0.6, 0]}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
        <circleGeometry args={[8, 64]} />
        <meshStandardMaterial color={theme === 'dark' ? '#05070C' : '#F4F5F7'} roughness={1} />
      </mesh>
      <mesh position={[0, PLINTH_HEIGHT / 2, 0]} receiveShadow>
        <cylinderGeometry args={[PLINTH_RADIUS, PLINTH_RADIUS + 0.04, PLINTH_HEIGHT, 96]} />
        <meshStandardMaterial color={theme === 'dark' ? '#14213D' : '#FFFFFF'} metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, PLINTH_HEIGHT, 0]}>
        <torusGeometry args={[PLINTH_RADIUS, 0.012, 8, 128]} />
        <meshStandardMaterial color={ring} emissive={ring} emissiveIntensity={2} />
      </mesh>
      <group position={[0, PLINTH_HEIGHT, 0]}>
        <BikeModel3D bikeType={bikeType} />
        {zoneStates && onSelectZone &&
          ZONE_ORDER.map((zone) => (
            <Html key={zone} position={PIN_POSITIONS[bikeType][zone]} center zIndexRange={[20, 0]}>
              <ZonePin zone={zone} state={zoneStates[zone]} selected={selectedZone === zone} onSelect={onSelectZone} />
            </Html>
          ))}
      </group>
    </group>
  );
}
