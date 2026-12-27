import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type * as THREE from 'three';
import { CHEF_SKINS, CHEF_SKIN_IDS } from '@loco/shared';
import type { ChefColor, ChefLook, SeatLook } from '@loco/shared';
import { matteMat } from '../../rendering/materials';
import { ModelLights } from '../../rendering/models';
import { chefGeometry } from '../../rendering/models/characters';
import { LiveChef } from '../../rendering/LiveChef';
import { usePrefersReducedMotion } from '../../rendering/motion';
import { wrapAngle } from '../../rendering/animations/life';
import { SEAT_JACKET } from '../../rendering/jackets';

/**
 * The 3D side of the skin UI. Both stages are ONE small canvas each (never one per card), and
 * this whole file is lazy-loaded, so three.js stays out of the first paint of Home and Lobby.
 */

/** World distance between two neighbouring skins in the carousel. */
const SPACING = 1.7;
/** Speed of the slow side-to-side sweep of the selected chef (it never turns its back, so the face stays in view). */
const TURN_SPEED = 0.6;
/** How fast the strip catches up with the finger or the arrow, per second. */
const FOLLOW = 11;

/**
 * Turntable strip: every skin in a row, the selected one in the middle and turning slowly, its
 * neighbours smaller on either side. The row slides as the index changes or the finger drags.
 * @param props.index - selected skin index
 * @param props.look - selected skin and its hat colour
 * @param props.jacket - seat colour for the jackets
 * @param props.drag - live drag distance in cards (negative = dragging left), written by the DOM layer
 * @param props.reduced - hold still and snap instead of sliding
 */
function Strip({ index, look, jacket, drag, reduced }: { index: number; look: ChefLook; jacket: string; drag: MutableRefObject<number>; reduced: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const meshes = useRef<(THREE.Object3D | null)[]>([]);
  /** Where the selected chef should look: along the swipe, or nowhere in particular. */
  const attention = useRef(NaN);
  const shadow = useRef<THREE.Mesh>(null);
  const pos = useRef(index);
  const n = CHEF_SKIN_IDS.length;

  /** Place every chef for the current slide position (in card units). */
  const layout = (at: number, time: number): void => {
    meshes.current.forEach((m, i) => {
      if (!m) return;
      // Shortest wrapped distance, so the strip loops without a long slide back.
      let d = i - at;
      d -= Math.round(d / n) * n;
      const near = Math.min(1, Math.abs(d));
      m.visible = Math.abs(d) < 1.6;
      m.position.set(d * SPACING, 0, -near * 0.6);
      m.scale.setScalar(1 - near * 0.38);
      m.rotation.y = i === index ? (reduced ? 0.35 : 0.25 + Math.sin(time * TURN_SPEED) * 1.0) : 0.35;
      if (i === index) {
        // Eyes follow the finger: toward the side the strip is moving, unless the chef faces away.
        const dir = drag.current !== 0 ? Math.sign(drag.current) : Math.abs(index - at) > 0.05 ? Math.sign(index - at) : 0;
        const rel = wrapAngle(dir * (Math.PI / 2) - m.rotation.y);
        attention.current = dir !== 0 && Math.abs(rel) < 1.4 ? rel : NaN;
      }
    });
    if (shadow.current) shadow.current.scale.setScalar(1 - Math.min(1, Math.abs(index - at)) * 0.3);
  };

  useFrame(({ clock }, delta) => {
    const target = index - drag.current;
    // Wrapped difference again: going from the last skin to the first slides one step, not eight.
    let diff = target - pos.current;
    diff -= Math.round(diff / n) * n;
    pos.current = reduced ? target : pos.current + diff * Math.min(1, delta * FOLLOW);
    layout(pos.current, clock.elapsedTime);
  });

  // Reduced motion draws on demand only: redraw when the selection changes.
  useEffect(() => {
    if (reduced) {
      pos.current = index;
      layout(index, 0);
      invalidate();
    }
  }, [reduced, index, look.hat, jacket, invalidate]);

  return (
    <group position={[0, -0.75, 0]}>
      {CHEF_SKIN_IDS.map((id, i) =>
        i === index ? (
          // The selected chef is alive: eyes, blinking, idle acts, and a wiggle when picked.
          <group
            key={`${id}-live`}
            ref={(m) => {
              meshes.current[i] = m;
            }}
          >
            <LiveChef skin={id} hat={look.hat} jacket={jacket} seed={i + 1} attention={attention} cheerOnMount />
          </group>
        ) : (
          <mesh
            key={id}
            ref={(m) => {
              meshes.current[i] = m;
            }}
            geometry={chefGeometry(jacket, id, CHEF_SKINS[id].defaultHat)}
            material={matteMat}
          />
        ),
      )}
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[0.55, 24]} />
        <meshBasicMaterial color="#111A33" transparent opacity={0.18} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * The carousel preview canvas.
 * @param props.index - selected skin index
 * @param props.look - selected skin and hat
 * @param props.seat - seat colour for the jacket
 * @param props.drag - live drag ref, see Strip
 */
export function SkinPreview({ index, look, seat, drag }: { index: number; look: ChefLook; seat: ChefColor; drag: MutableRefObject<number> }) {
  const reduced = usePrefersReducedMotion();
  return (
    <Canvas
      flat
      dpr={[1, 2]}
      frameloop={reduced ? 'demand' : 'always'}
      gl={{ alpha: true, antialias: true }}
      camera={{ fov: 28, position: [0, 0.75, 5.3], near: 0.1, far: 30 }}
      style={{ touchAction: 'pan-y' }}
      onCreated={({ camera }) => camera.lookAt(0, 0, 0)}
    >
      <ModelLights />
      <Strip index={index} look={look} jacket={SEAT_JACKET[seat]} drag={drag} reduced={reduced} />
    </Canvas>
  );
}

/** Gap between the lobby's seat windows in px (Tailwind gap-2); the lineup aligns to it. */
const SEAT_GAP = 8;
/** Pixels per world unit: a 1.5-unit chef is about 84 px tall. */
const SEAT_SCALE = 54;
/** Pixels between the canvas bottom and the chef's feet. */
const SEAT_FEET = 16;

/**
 * Chefs standing in a row of equal columns (the lobby's four seat windows, or one per player on the
 * results screen), drawn by a single orthographic canvas laid over the columns (pixel units, so each chef lines up with its column).
 * @param props.looks - the look of each of the four seats, or null for an empty seat
 */
function Lineup({ looks }: { looks: (SeatLook | null)[] }) {
  const { size } = useThree();
  // Any number of chefs: the lobby draws 4 columns, the results screen draws one per player.
  const cw = (size.width - SEAT_GAP * (looks.length - 1)) / looks.length;
  // Chefs that were there from the start just stand; one who changes skin afterwards wiggles.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <>
      <ModelLights />
      {looks.map((l, i) =>
        l ? (
          <group key={`${i}-${l.skin}-${l.hat}-${l.color}`} position={[i * (cw + SEAT_GAP) + cw / 2 - size.width / 2, -size.height / 2 + SEAT_FEET, 0]} rotation={[0, 0.3, 0]} scale={SEAT_SCALE}>
            <LiveChef skin={l.skin} hat={l.hat} jacket={SEAT_JACKET[l.color]} seed={i * 17 + 3} cheerOnMount={armed} />
          </group>
        ) : null,
      )}
    </>
  );
}

/**
 * Canvas for the lobby seat row. The chefs breathe, blink and glance around, so it draws every
 * frame (it is four small meshes).
 * @param props.looks - the look of each of the four seats, or null for an empty seat
 */
export function SeatLineup({ looks }: { looks: (SeatLook | null)[] }) {
  return (
    <Canvas flat dpr={[1, 2]} orthographic gl={{ alpha: true, antialias: true }} camera={{ position: [0, 0, 300], zoom: 1, near: 1, far: 600 }}>
      <Lineup looks={looks} />
    </Canvas>
  );
}
