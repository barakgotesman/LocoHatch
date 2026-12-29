import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import type { SeatLook } from '@loco/shared';
import { ModelLights } from '../../rendering/models';
import { LiveChef } from '../../rendering/LiveChef';
import { SEAT_JACKET } from '../../rendering/jackets';

/**
 * The 3D side of the skin UI: the lobby's seat lineup, ONE small canvas (never one per chef). This
 * whole file is lazy-loaded, so three.js stays out of the first paint of Home and Lobby.
 */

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
