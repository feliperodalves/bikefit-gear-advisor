import { Html, Line } from '@react-three/drei';
import type { BikeType, HealthState } from '@bikefit/shared';
import type { Theme } from '../state/theme';
import { BikeModel3D } from './BikeModel3D';

export interface StageBike {
  id: string;
  name: string;
  bikeType: BikeType;
  /** Worst component health across the bike's equipment. */
  health: HealthState;
}

export const BAY_COUNT = 4;
export const BAY_WIDTH = 1.6;
const BAY_DEPTH = 3;

/** Design-system status tokens per theme (docs/design-system-black-and-gold.md §2). */
export const STATUS_COLORS: Record<Theme, Record<HealthState, string>> = {
  dark: { healthy: '#10B981', warning: '#FCA311', critical: '#F43F5E' },
  light: { healthy: '#059669', warning: '#D97706', critical: '#E11D48' },
};
const FLOOR = { dark: '#070A12', light: '#EAECEF' };
const LINE = { dark: '#E5E5E5', light: '#14213D' };

export const bayX = (i: number) => (i - (BAY_COUNT - 1) / 2) * BAY_WIDTH;
export const bayLabel = (i: number) => `BAY ${String(i + 1).padStart(2, '0')}`;

export interface GarageSceneProps {
  bikes: StageBike[];
  theme: Theme;
  selectedBikeId: string | null;
  onSelectBike: (id: string) => void;
  onAddBike: (bayIndex: number) => void;
}

function rect(w: number, d: number): [number, number, number][] {
  return [[-w / 2, 0, -d / 2], [w / 2, 0, -d / 2], [w / 2, 0, d / 2], [-w / 2, 0, d / 2], [-w / 2, 0, -d / 2]];
}

export function GarageScene({ bikes, theme, selectedBikeId, onSelectBike, onAddBike }: GarageSceneProps) {
  const line = LINE[theme];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[BAY_WIDTH * BAY_COUNT + 4, BAY_DEPTH + 4]} />
        <meshStandardMaterial color={FLOOR[theme]} roughness={0.95} metalness={0} />
      </mesh>
      {Array.from({ length: BAY_COUNT + 1 }, (_, i) => (
        <Line key={i} points={[[bayX(i) - BAY_WIDTH / 2, 0.002, -BAY_DEPTH / 2], [bayX(i) - BAY_WIDTH / 2, 0.002, BAY_DEPTH / 2]]} color={line} lineWidth={1.5} transparent opacity={0.35} />
      ))}
      {Array.from({ length: BAY_COUNT }, (_, i) => {
        const bike = bikes[i];
        const label = (
          <Html position={[0, 0.01, BAY_DEPTH / 2 - 0.25]} center style={{ pointerEvents: 'none' }}>
            <span className="font-[family-name:var(--font-display)] text-sm font-semibold tracking-tight text-[var(--ink-muted)] whitespace-nowrap">
              {bayLabel(i)}
            </span>
          </Html>
        );
        if (!bike) {
          return (
            <group key={i} position={[bayX(i), 0, 0]} onClick={(e) => { e.stopPropagation(); onAddBike(i); }}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
                <planeGeometry args={[BAY_WIDTH - 0.2, BAY_DEPTH - 0.2]} />
                <meshBasicMaterial transparent opacity={0} />
              </mesh>
              <Line points={rect(BAY_WIDTH - 0.3, BAY_DEPTH - 0.3)} position={[0, 0.004, 0]} color={line} lineWidth={1} dashed dashSize={0.12} gapSize={0.08} transparent opacity={0.4} />
              <mesh position={[0, 0.01, 0]}>
                <boxGeometry args={[0.4, 0.01, 0.06]} />
                <meshBasicMaterial color="#FCA311" />
              </mesh>
              <mesh position={[0, 0.01, 0]}>
                <boxGeometry args={[0.06, 0.01, 0.4]} />
                <meshBasicMaterial color="#FCA311" />
              </mesh>
              {label}
            </group>
          );
        }
        const color = STATUS_COLORS[theme][bike.health];
        const selected = bike.id === selectedBikeId;
        return (
          <group key={bike.id} position={[bayX(i), 0, 0]} onClick={(e) => { e.stopPropagation(); onSelectBike(bike.id); }}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, 0]}>
              <planeGeometry args={[BAY_WIDTH - 0.3, BAY_DEPTH - 0.3]} />
              <meshBasicMaterial color={color} transparent opacity={selected ? 0.22 : 0.1} />
            </mesh>
            <Line points={rect(BAY_WIDTH - 0.3, BAY_DEPTH - 0.3)} position={[0, 0.004, 0]} color={selected ? '#FCA311' : color} lineWidth={selected ? 2.5 : 1.5} />
            <BikeModel3D bikeType={bike.bikeType} rotationY={Math.PI / 2} />
            {selected && <spotLight position={[0, 3.5, 0.5]} angle={0.5} penumbra={0.8} intensity={30} color="#FFFFFF" />}
            {bike.health === 'critical' && (
              <group position={[0, 1.55, 0]}>
                <mesh position={[0, 0.12, 0]}>
                  <boxGeometry args={[0.07, 0.24, 0.07]} />
                  <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.5} />
                </mesh>
                <mesh position={[0, -0.07, 0]}>
                  <sphereGeometry args={[0.045, 16, 16]} />
                  <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.5} />
                </mesh>
              </group>
            )}
            {label}
          </group>
        );
      })}
    </group>
  );
}
