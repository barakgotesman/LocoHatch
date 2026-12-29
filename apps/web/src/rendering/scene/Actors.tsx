import { ACTIVE_THEME as THEME } from '../theme';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';
import type { LevelDef } from '@loco/shared';
import type { GameHost } from '../host';
import { useHud } from '../hudStore';
import { SEAT_JACKET } from '../jackets';
import { CUSTOMER_Z } from '../animations/AnimationLayer';
import { HeldItem, arrivalOffset, useChefMotion } from '../animations/attach';
import { STATION } from '../ids';
import { matteMat } from '../materials';
import { AfkBubble } from '../AfkBubble';
import { ChefRig } from '../ChefRig';
import { customerGeometry } from '../models/characters';
import { usePrefersReducedMotion } from '../motion';
import { deviceQuality } from '../quality';
import { READ_SCALE } from '../sizes';

/** Jacket color per chef, so each player is distinct (and not by color alone: index = spawn). */
const CHEF_COLORS = ['#E8432E', '#2BA84A', '#7B4FD6', '#F28C28'];
/** Customer coats and hair, cycled by ticket id so the queue looks varied. */
const CUSTOMER_COATS = ['#8E7DBE', '#E07A5F', '#81B29A', '#F2CC8F', '#6D9DC5'];
const CUSTOMER_HAIR = ['#3B2A20', '#C98B4E', '#1E1E24', '#8A4B2A'];

/**
 * The player's chef: movement and body motion (see animations), held item, queue dots.
 * @param props.host - running game
 * @param props.id - chef index
 */
export function Chef({ host, id }: { host: GameHost; id: number }) {
  useHud((s) => s.tick);
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const carry = useRef<THREE.Group>(null);
  const chef = host.state.chefs[id];
  const look = host.looks?.[id];
  const rig = { head: useRef<THREE.Group>(null), eyes: useRef<THREE.Mesh>(null), app: useRef<THREE.Group>(null) };
  // Big teams and weak phones share one mesh between head and appendage: fewer draw calls (see ChefRig).
  const lowEnd = deviceQuality() === 'low';
  const lite = lowEnd || host.state.chefs.length > 2;
  useChefMotion(host, id, group, body, carry, rig, look?.skin ?? 'classic', lowEnd);

  if (!chef) return null;
  return (
    <group ref={group}>
      {/* Slightly oversized so the chef reads on a phone (READ_SCALE). */}
      <group scale={READ_SCALE.chef}>
        {/* The body ignores pointers: a chef standing in front of a station must not swallow its taps. */}
        <group ref={body} raycast={() => null}>
          <ChefRig skin={look?.skin ?? 'classic'} hat={look?.hat ?? 'white'} jacket={look ? SEAT_JACKET[look.color] : CHEF_COLORS[id % CHEF_COLORS.length]!} lite={lite} handles={rig} />
        </group>
        {chef.held && (
          <group ref={carry} position={[0, 1.6, 0]} scale={READ_SCALE.held} raycast={() => null}>
            <HeldItem host={host} chefId={id} thing={chef.held} />
          </group>
        )}
      </group>
      {/* In co-op, a ring under your own chef (a shape cue, not only colour) shows which one you drive. */}
      {id === host.seat && host.state.chefs.length > 1 && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <ringGeometry args={[0.36, 0.46, 28]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
        </mesh>
      )}
      {host.afk && <AfkBubble host={host} id={id} />}
      {chef.queue.map((_, i) => (
        <mesh key={i} position={[(i - (chef.queue.length - 1) / 2) * 0.22, 2.3, 0]}>
          <sphereGeometry args={[0.09, 10, 10]} />
          <meshBasicMaterial color={THEME.trim} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Customers lined up outside the hatch, one per open ticket, so waiting has a face.
 * @param props.host - running game (for arrivals and hatch positions)
 */
export function Customers({ host }: { host: GameHost }) {
  const tickets = useHud((s) => s.tickets);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const reduced = usePrefersReducedMotion();
  useFrame(({ clock }) => {
    // Idle shifting in line; held still for players who prefer reduced motion.
    refs.current.forEach((g, i) => {
      if (!g) return;
      g.position.y = reduced ? 0 : Math.abs(Math.sin(clock.elapsedTime * 2 + i * 1.7)) * 0.04;
      const ticket = tickets[i];
      if (ticket) g.position.z = arrivalOffset(host, ticket.id, reduced);
    });
  });
  return (
    <>
      {tickets.map((t, i) => (
        <group key={t.id} position={[slotX(host.level, i), 0, CUSTOMER_Z]}>
          <group ref={(el) => (refs.current[i] = el)}>
            <mesh geometry={customerModel(t.id)} material={matteMat} castShadow raycast={() => null} />
          </group>
        </group>
      ))}
    </>
  );
}

/**
 * The model of the customer who placed a ticket.
 * @param ticketId - its order
 * @returns the shared geometry
 */
export function customerModel(ticketId: number) {
  return customerGeometry(CUSTOMER_COATS[ticketId % CUSTOMER_COATS.length]!, CUSTOMER_HAIR[ticketId % CUSTOMER_HAIR.length]!);
}

/**
 * Where a place in the queue is: one per hatch tile.
 * @param level - level layout
 * @param slot - ticket index
 * @returns x in tiles
 */
export function slotX(level: LevelDef, slot: number): number {
  const xs = level.stations.filter((s) => s.kind === STATION.hatch).map((s) => s.pos.x);
  return xs[slot % xs.length] ?? 3;
}
