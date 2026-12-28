import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/** Brightness a pixel must exceed (linear light) to glow; plain white sits just below it. */
const BLOOM_THRESHOLD = 1;
/** How far the glow spreads (0 tight, 1 wide). */
const BLOOM_RADIUS = 0.6;
/** The glow is blurred at this fraction of the frame size: soft anyway, and a quarter of the cost. */
const BLOOM_SCALE = 0.5;
/** Multisampling of the offscreen frame, so edges stay as smooth as the plain canvas. */
const MSAA_SAMPLES = 4;

/** A colour grade applied to the finished frame: the dusk look of the title screen. */
export interface Grade {
  /** Overall brightness (1 = unchanged; below 1 darkens the whole picture). */
  darken: number;
  /** How much the corners fall off beyond the darkening (0 none). */
  vignette: number;
  /** Colour the frame is multiplied by; a purple-ish tint reads as dusk. */
  tint: THREE.ColorRepresentation;
  /** Where the sun is in the world: sunlight spreads warmly from its place on screen. Optional. */
  sun?: THREE.Vector3;
  /** How strongly the sun's warmth washes over the scene. */
  wash: number;
}

const gradeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, darken: { value: 1 }, vignette: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, sun: { value: new THREE.Vector2(0.5, 0.5) }, wash: { value: 0 }, aspect: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float darken;
    uniform float vignette;
    uniform vec3 tint;
    uniform vec2 sun;
    uniform float wash;
    uniform float aspect;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 p = vUv - 0.5;
      p.x *= aspect;
      float fall = smoothstep(0.28, 1.0, length(p));
      // The frame is in linear light, where halving the value only dims the picture a little, so the
      // darkening is strong. Lights (windows, lamps, the sun glow) are brighter than white, and the
      // protect term keeps those at full strength: the scene goes dark, the lights stand out.
      float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      float protect = smoothstep(0.85, 1.7, lum);
      float shade = mix(darken - vignette * fall, 1.0, protect);
      vec3 col = c.rgb * mix(tint, vec3(1.0), protect) * shade;
      // Sunlight: a warm falloff from the sun. It multiplies the scene (so lit things look lit) and
      // adds a faint haze, strongest near the sun and fading toward the corners.
      vec2 d = vUv - sun;
      d.x *= aspect;
      float w = exp(-length(d) * 2.1) * wash;
      vec3 warm = vec3(1.0, 0.55, 0.25);
      col = col * (1.0 + warm * w * 2.4) + warm * w * 0.05;
      gl_FragColor = vec4(col, c.a);
    }
  `,
};

/**
 * Cinematic finish for the high quality tier: the scene is drawn into a half-float buffer, lamps
 * and flames (pushed above white) bloom, then the Khronos Neutral tone map brings the frame back
 * to screen range. Neutral leaves ordinary colours almost untouched, so the palette keeps its
 * look while highlights roll off softly instead of clipping flat. Display only.
 * Takes over the render loop (priority 1) while mounted and gives it back on unmount.
 * @param props.strength - bloom strength; night scenes pass more
 * @param props.toneMap - apply the tone map (default). The title screen is a painting with its
 *   colours baked in, so it passes false and only gets the glow.
 * @param props.grade - optional colour grade (dusk darkening, tint and sunlight wash)
 */
export function PostFx({ strength, toneMap = true, grade }: { strength: number; toneMap?: boolean; grade?: Grade }) {
  const { gl, scene, camera, size } = useThree();
  // The grade object is new every render; only whether there is one changes the pass chain.
  const graded = grade !== undefined;

  const { composer, gradePass } = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(size.width, size.height, { type: THREE.HalfFloatType, samples: MSAA_SAMPLES });
    const c = new EffectComposer(gl, target);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width * BLOOM_SCALE, size.height * BLOOM_SCALE), strength, BLOOM_RADIUS, BLOOM_THRESHOLD));
    // ShaderPass clones the shader's uniforms, so the frame loop must write to the pass's own copy.
    const pass = graded ? new ShaderPass(gradeShader) : null;
    if (pass) c.addPass(pass);
    c.addPass(new OutputPass());
    return { composer: c, gradePass: pass };
    // Size changes are applied by the effect below; rebuilding the chain on every resize would leak buffers.
  }, [gl, scene, camera, strength, graded]);

  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size.width, size.height]);

  // OutputPass tone-maps with whatever the renderer is set to; the canvas is created "flat" (none).
  useEffect(() => {
    gl.toneMapping = toneMap ? THREE.NeutralToneMapping : THREE.NoToneMapping;
    return () => {
      gl.toneMapping = THREE.NoToneMapping;
    };
  }, [gl, toneMap]);

  useEffect(() => () => composer.dispose(), [composer]);

  const projected = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (grade && gradePass) {
      const u = gradePass.uniforms as typeof gradeShader.uniforms;
      u.darken.value = grade.darken;
      u.vignette.value = grade.vignette;
      u.tint.value.set(grade.tint);
      u.wash.value = grade.wash;
      u.aspect.value = size.width / size.height;
      if (grade.sun) {
        // Where the sun lands on screen (0..1), so the warm wash follows the camera's drift.
        projected.copy(grade.sun).project(camera);
        u.sun.value.set(projected.x * 0.5 + 0.5, projected.y * 0.5 + 0.5);
      }
    }
    composer.render();
  }, 1);
  return null;
}
