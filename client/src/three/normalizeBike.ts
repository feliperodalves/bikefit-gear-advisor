import * as THREE from 'three';

/** Target bike length (max of X/Z extent) in world units. */
export const BIKE_LENGTH = 1.8;

/**
 * Scales `object` uniformly so its longest horizontal extent equals `length`,
 * centres it on X/Z and lifts it so the tyres rest on y = 0. Mutates and returns it.
 */
export function normalizeBike<T extends THREE.Object3D>(object: T, length = BIKE_LENGTH): T {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  object.scale.multiplyScalar(length / Math.max(size.x, size.z));
  object.updateMatrixWorld(true);
  box.setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.position.y -= box.min.y;
  object.updateMatrixWorld(true);
  return object;
}
