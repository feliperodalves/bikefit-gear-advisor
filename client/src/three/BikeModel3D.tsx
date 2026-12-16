import { useGLTF } from '@react-three/drei';
import { Component, Suspense, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { BikeType } from '@bikefit/shared';
import { BIKE_LENGTH, normalizeBike } from './normalizeBike';

export const MODEL_URLS: Record<BikeType, string> = {
  road: '/models/road-bike.glb',
  mtb: '/models/mountain-bike.glb',
};

export interface BikeModel3DProps {
  bikeType: BikeType;
  /** Y rotation; native GLBs run along X, so garage bays pass Math.PI / 2. */
  rotationY?: number;
}

/**
 * Both Tripo GLBs require EXT_meshopt_compression + KHR_mesh_quantization.
 * Draco is off so drei never points a decoder at the gstatic CDN.
 */
function GltfBike({ bikeType }: { bikeType: BikeType }) {
  const { scene } = useGLTF(MODEL_URLS[bikeType], false, false, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  // Clone per instance so up to 4 bays can show the same model at once.
  const model = useMemo(() => normalizeBike(scene.clone(true)), [scene]);
  return <primitive object={model} />;
}

/** Cylinder spanning two points (frame tube). */
function Tube({ from, to, radius, color }: { from: [number, number, number]; to: [number, number, number]; radius: number; color: string }) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return (
    <mesh position={mid} quaternion={quat} castShadow>
      <cylinderGeometry args={[radius, radius, a.distanceTo(b), 12]} />
      <meshStandardMaterial color={color} metalness={0.6} roughness={0.35} />
    </mesh>
  );
}

/** Stylised procedural bike, already 1.8 long along X with tyres on y = 0. */
export function ProceduralBike({ bikeType }: { bikeType: BikeType }) {
  const mtb = bikeType === 'mtb';
  const r = mtb ? 0.37 : 0.34;
  const tyre = mtb ? 0.055 : 0.028;
  const hub = BIKE_LENGTH / 2 - r - tyre;
  const frame = '#FCA311';
  const dark = '#14213D';
  const bb: [number, number, number] = [-0.05, r - 0.02, 0];
  const seat: [number, number, number] = [-0.22, r + 0.5, 0];
  const head: [number, number, number] = [hub - 0.2, r + 0.46, 0];
  return (
    <group>
      {[-hub, hub].map((x) => (
        <mesh key={x} position={[x, r + tyre, 0]} castShadow>
          <torusGeometry args={[r, tyre, 12, 48]} />
          <meshStandardMaterial color="#000000" roughness={0.8} />
        </mesh>
      ))}
      <Tube from={bb} to={seat} radius={0.02} color={frame} />
      <Tube from={bb} to={head} radius={0.025} color={frame} />
      <Tube from={seat} to={head} radius={0.02} color={frame} />
      <Tube from={bb} to={[-hub, r + tyre, 0]} radius={0.015} color={frame} />
      <Tube from={seat} to={[-hub, r + tyre, 0]} radius={0.015} color={frame} />
      <Tube from={head} to={[hub, r + tyre, 0]} radius={mtb ? 0.03 : 0.018} color={dark} />
      <Tube from={seat} to={[seat[0] - 0.03, seat[1] + 0.12, 0]} radius={0.014} color={dark} />
      <Tube from={[seat[0] - 0.15, seat[1] + 0.13, 0]} to={[seat[0] + 0.09, seat[1] + 0.13, 0]} radius={0.025} color={dark} />
      <Tube from={head} to={[head[0] + 0.02, head[1] + 0.12, 0]} radius={0.016} color={dark} />
      <Tube from={[head[0] + 0.02, head[1] + 0.12, mtb ? -0.38 : -0.2]} to={[head[0] + 0.02, head[1] + 0.12, mtb ? 0.38 : 0.2]} radius={0.014} color={dark} />
    </group>
  );
}

class ModelErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** GLB bike with a procedural stand-in while loading or if the file fails. */
export function BikeModel3D({ bikeType, rotationY = 0 }: BikeModel3DProps) {
  const fallback = <ProceduralBike bikeType={bikeType} />;
  return (
    <group rotation={[0, rotationY, 0]}>
      <ModelErrorBoundary key={bikeType} fallback={fallback}>
        <Suspense fallback={fallback}>
          <GltfBike bikeType={bikeType} />
        </Suspense>
      </ModelErrorBoundary>
    </group>
  );
}
