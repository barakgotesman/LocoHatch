import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { Group, Mesh } from 'three';
import type { ChefSkinId, HatColorId } from '@loco/shared';
import { createLife, restInput, restOut, stepLife } from './animations/life';
import { ChefRig, applyLife } from './ChefRig';
import { usePrefersReducedMotion } from './motion';
import { deviceQuality } from './quality';

/**
 * A chef that is alive outside the kitchen (lobby seats, skin carousel): it stands still, breathes,
 * blinks, glances around, does its idle acts and its skin's tricks, and wiggles when freshly picked.
 * The same life layer as in the kitchen, driven by a time-only input. Purely local and cosmetic:
 * nothing about it is sent over the network.
 * @param props.skin - skin id
 * @param props.hat - hat colour id
 * @param props.jacket - seat jacket colour
 * @param props.seed - makes this chef's timing differ from its neighbours'
 * @param props.attention - live relative yaw to watch (NaN for nothing), e.g. a swipe; optional
 * @param props.cheerOnMount - wiggle happily when it appears (a skin was just selected)
 */
export function LiveChef({ skin, hat, jacket, seed, attention, cheerOnMount = false }: { skin: ChefSkinId; hat: HatColorId; jacket: string; seed: number; attention?: MutableRefObject<number>; cheerOnMount?: boolean }) {
  const body = useRef<Group>(null);
  const handles = { head: useRef<Group>(null), eyes: useRef<Mesh>(null), app: useRef<Group>(null) };
  // Decided once, when it appears: later prop changes must not replay the wiggle.
  const cheer = useRef(cheerOnMount);
  const reduced = usePrefersReducedMotion();
  const lite = deviceQuality() === 'low';
  const state = useMemo(() => ({ life: createLife(seed), input: restInput(), out: restOut(), born: NaN }), [seed]);

  useFrame(({ clock }, delta) => {
    const now = clock.elapsedTime * 1000;
    if (Number.isNaN(state.born)) state.born = now;
    const i = state.input;
    i.now = now;
    i.dtMs = delta * 1000;
    i.skin = skin;
    i.reduced = reduced;
    i.lite = lite;
    i.attention = attention ? attention.current : NaN;
    i.cheerAt = cheer.current ? state.born : -1e9;
    stepLife(state.life, i, state.out);
    const b = body.current;
    if (b) {
      b.position.y = state.out.bodyY;
      b.rotation.set(state.out.lean, state.out.twist, state.out.roll);
      b.scale.set(state.out.scaleXZ, state.out.scaleY, state.out.scaleXZ);
    }
    applyLife(state.out, handles);
  });

  return (
    <group ref={body}>
      <ChefRig skin={skin} hat={hat} jacket={jacket} lite={lite} handles={handles} />
    </group>
  );
}
