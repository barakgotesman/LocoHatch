import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import type { LevelDef, LevelEnvDef } from '@loco/shared';
import { lampMat, matteMat } from '../materials';
import { decoRandom } from '../models/build';
import { usePrefersReducedMotion } from '../motion';
import type { Theme } from '../theme';
import { Ambient } from './ambient';
import { envLayout } from './layout';
import { buildScenery } from './scenery';
import { Weather } from './weather';

/** Peak of a lightning flash as extra ambient light (the hemisphere light is about 0.95). */
const FLASH_PEAK = 0.5;
/** A flash lasts this long and rises and falls smoothly, so it never strobes. */
const FLASH_SEC = 1.3;
/** Gap between flashes, in seconds: at least the minimum, plus up to the spread. */
const FLASH_GAP_MIN = 16;
const FLASH_GAP_SPREAD = 14;

/**
 * Seed for a level's decoration, so every visit and every phone sees the same street.
 * @param id - level id
 * @returns a small integer
 */
function seedOf(id: string): number {
  let h = 17;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h + 1;
}

/**
 * Rare, gentle sky flashes for stormy levels: an ambient light that swells and fades over about
 * a second. At most one per 16 to 30 seconds, and none at all under reduced motion.
 * @param props.seed - decoration seed (flash times are a seeded sequence, not the game RNG)
 */
function Lightning({ seed }: { seed: number }) {
  const reduced = usePrefersReducedMotion();
  const light = useRef<THREE.AmbientLight>(null);
  const next = useRef(0);
  const rnd = useMemo(() => decoRandom(seed + 55), [seed]);
  useFrame(({ clock }) => {
    const l = light.current;
    if (!l) return;
    const t = clock.elapsedTime;
    if (reduced) {
      l.intensity = 0;
      return;
    }
    if (next.current === 0) next.current = t + FLASH_GAP_MIN * 0.6 + rnd() * FLASH_GAP_SPREAD;
    const u = (t - next.current) / FLASH_SEC;
    if (u >= 1) {
      next.current = t + FLASH_GAP_MIN + rnd() * FLASH_GAP_SPREAD;
      l.intensity = 0;
    } else {
      l.intensity = u > 0 ? FLASH_PEAK * Math.sin(Math.PI * u) ** 2 : 0;
    }
  });
  return <ambientLight ref={light} intensity={0} color="#DDE6FF" />;
}

/**
 * Everything around the truck that makes a level its own place: the street scenery, weather,
 * ambient people and traffic, and storm flashes. Purely decorative and driven only by level
 * data; it holds no game rule and nothing in it can be tapped.
 * @param props.level - level whose truck is dressed
 * @param props.env - that level's environment data
 * @param props.theme - the level's theme (ground colours)
 */
export function LevelEnvironment({ level, env, theme }: { level: LevelDef; env: LevelEnvDef; theme: Theme }) {
  const seed = seedOf(env.id);
  const lay = useMemo(() => envLayout(level), [level]);
  const scenery = useMemo(() => buildScenery(env.scenery, level, theme, seed), [env.scenery, level, theme, seed]);
  useEffect(
    () => () => {
      scenery.matte.dispose();
      scenery.lamp.dispose();
    },
    [scenery],
  );
  return (
    <group raycast={() => null}>
      <mesh geometry={scenery.matte} material={matteMat} castShadow receiveShadow raycast={() => null} />
      <mesh geometry={scenery.lamp} material={lampMat} raycast={() => null} />
      <Ambient env={env} lay={lay} rows={level.rows} seed={seed} />
      <Weather kind={env.weather} count={env.weatherCount} lay={lay} seed={seed} />
      {env.lightning && <Lightning seed={seed} />}
    </group>
  );
}
