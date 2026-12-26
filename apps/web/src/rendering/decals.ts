import * as THREE from 'three';

/**
 * Flat radial-gradient decals: the cheap stand-in for extra lights and shadows. A dark one is a
 * contact shadow, an additive one is a pool of light or a glow. All of one sort are instanced,
 * so each sort costs one draw call however many there are.
 */

/** A 1x1 plane already lying on the ground, facing up. */
export const decalGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

/**
 * White disc fading to nothing at the rim.
 * @returns the texture, or null outside a browser
 */
function radialTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.7)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

const radial = radialTexture();

/** Contact shadow. Its color is set from the theme's shadow tint, so shadows are never black. */
export const blobMat = new THREE.MeshBasicMaterial({ map: radial, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false });

/** Additive light. Instance colors set tint and strength: black adds nothing. */
export const addMat = new THREE.MeshBasicMaterial({
  map: radial,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  toneMapped: false,
});
