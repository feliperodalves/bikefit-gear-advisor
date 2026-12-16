import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { normalizeBike } from './normalizeBike';

describe('normalizeBike', () => {
  it('scales an off-centre group to length 1.8 resting on y = 0', () => {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.58, 0.26));
    mesh.position.set(3, -2, 1.5);
    group.add(mesh);
    group.position.set(-0.4, 0.7, 0.2);

    normalizeBike(group);
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    expect(Math.max(size.x, size.z)).toBeCloseTo(1.8, 6);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(center.x).toBeCloseTo(0, 6);
    expect(center.z).toBeCloseTo(0, 6);
  });
});
