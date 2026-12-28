import * as THREE from 'three';
import { SEA_TILE, SUN_X } from './backdropGeo';

/** Foam drift in tiles per second at the horizon; nearer rows move faster, as they do in perspective. */
const DRIFT = 0.01;
const NEAR_DRIFT_GAIN = 3;
/** Swell: how far (in uv v) the foam lines bob up and down, and its speed in radians per second. */
const SWELL_HEIGHT = 0.012;
const SWELL_RATE = 0.9;
/** Glitter: grid cells per tile across and along the sea, brightness (above 1 so it blooms), and the sun lane's width in tiles. */
const GLINT_CELLS: readonly [number, number] = [34, 46];
const GLINT_BRIGHTNESS = 2.2;
const GLINT_LANE = 0.55;
/** Share of cells that can glint at all (lower is calmer). */
const GLINT_DENSITY = 0.16;

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D map;
  uniform float time;
  uniform float sunU;
  uniform float boost;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  void main() {
    // v = 0 is near, 1 is the horizon. Near water travels faster than far water.
    float near = 1.0 - vUv.y;
    float drift = time * ${DRIFT.toFixed(4)} * (1.0 + near * ${NEAR_DRIFT_GAIN.toFixed(1)});
    float swell = sin(vUv.x * 2.4 + time * ${SWELL_RATE.toFixed(2)}) * ${SWELL_HEIGHT.toFixed(3)} * near;
    // Two foam layers drifting opposite ways make the surface look like it is moving, not sliding.
    vec3 a = texture2D(map, vec2(vUv.x + drift, vUv.y + swell)).rgb;
    vec3 b = texture2D(map, vec2(vUv.x * 0.7 - drift * 0.6 + 0.37, vUv.y - swell * 0.8)).rgb;
    vec3 col = mix(a, max(a, b), 0.55);

    // Glitter: a grid of cells, each flashing on its own clock, strongest in the sun's lane.
    vec2 cell = vec2(vUv.x * ${GLINT_CELLS[0].toFixed(1)}, vUv.y * ${GLINT_CELLS[1].toFixed(1)});
    vec2 id = floor(cell);
    float seed = hash(id);
    vec2 local = fract(cell) - 0.5;
    float spot = smoothstep(0.34, 0.0, length(local * vec2(1.0, 2.2)));
    float twinkle = pow(max(0.0, sin(time * (1.4 + seed * 2.6) + seed * 40.0)), 6.0);
    float lane = exp(-pow((vUv.x - sunU) / (${GLINT_LANE.toFixed(2)} * (0.35 + near)), 2.0));
    float live = step(1.0 - ${GLINT_DENSITY.toFixed(2)}, seed);
    col += vec3(1.0, 0.85, 0.62) * spot * twinkle * live * (0.25 + 0.75 * lane) * boost;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * The sea surface: the painted foam texture drifting in two layers at perspective speed, a gentle
 * swell, and twinkling sun glitter that gathers under the sun. Replaces a plain scrolling texture.
 * Glitter brightness above 1 lets bloom pick it up; pass 1 for a calm, flat-looking sea.
 * @param map - the foam texture (repeating horizontally)
 * @param glint - glitter strength multiplier (0 turns it off)
 * @returns the material; update `uniforms.time` each frame and dispose it with the sea
 */
export function buildSeaMaterial(map: THREE.Texture, glint: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, time: { value: 0 }, sunU: { value: SUN_X / SEA_TILE }, boost: { value: GLINT_BRIGHTNESS * glint } },
    vertexShader: vertex,
    fragmentShader: fragment,
    toneMapped: false,
  });
}
