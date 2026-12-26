import * as THREE from 'three';

/** Sea depth colors by distance from the coast: turquoise shallows to deep blue. */
const DEPTH: readonly [number, string][] = [
  [-20, '#14708F'],
  [-6.5, '#14708F'],
  [-4.6, '#1C8FA8'],
  [-3, '#2BB7C4'],
  [20, '#2BB7C4'],
];
const LENGTH = 90;

/**
 * The sea: one flat strip whose vertex colors grade with x.
 * @returns geometry lying in xz at y = 0
 */
export function buildSea(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const c = new THREE.Color();
  const corner = (i: number, z: number): void => {
    const [x, color] = DEPTH[i]!;
    c.set(color);
    pos.push(x, 0, z);
    col.push(c.r, c.g, c.b);
    uv.push((x + 20) / 40, z / LENGTH);
  };
  const near = LENGTH / 2;
  const far = -LENGTH / 2;
  for (let i = 0; i + 1 < DEPTH.length; i++) {
    corner(i, near);
    corner(i + 1, near);
    corner(i + 1, far);
    corner(i, near);
    corner(i + 1, far);
    corner(i, far);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
