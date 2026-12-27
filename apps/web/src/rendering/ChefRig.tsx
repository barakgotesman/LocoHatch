import { useMemo } from 'react';
import type { RefObject } from 'react';
import type { Group, Mesh } from 'three';
import type { ChefSkinId, HatColorId } from '@loco/shared';
import type { LifeOut } from './animations/life';
import { matteMat } from './materials';
import { APP_PIVOT, NECK_Y, chefRig } from './models/skins';
import { EYE_Y } from './models/chefParts';

/** What the animation code moves: the head group (which carries the eyes and appendage). */
export interface RigHandles {
  head: RefObject<Group | null>;
  eyes: RefObject<Mesh | null>;
  app: RefObject<Group | null>;
}

/**
 * The parts of one chef, to be placed inside the group that poses the body: the body mesh, and a
 * head group pivoting at the neck holding the head mesh, the eyes (their own mesh, so they can
 * look and blink) and, unless the device is low-end, an appendage that swings on its own. That is
 * three or four meshes per chef. Only body and head cast shadows (each shadow doubles a mesh's draw calls).
 * @param props.skin - skin id
 * @param props.hat - hat colour id
 * @param props.jacket - seat jacket colour
 * @param props.lite - low-end device: fold the appendage into the head
 * @param props.handles - refs the animation code writes to
 */
export function ChefRig({ skin, hat, jacket, lite, handles }: { skin: ChefSkinId; hat: HatColorId; jacket: string; lite: boolean; handles: RigHandles }) {
  const parts = useMemo(() => chefRig(skin, hat, jacket, lite), [skin, hat, jacket, lite]);
  const pivot = APP_PIVOT[skin] ?? APP_PIVOT.classic;
  return (
    <>
      <mesh geometry={parts.body} material={matteMat} castShadow raycast={() => null} />
      <group ref={handles.head} position={[0, NECK_Y, 0]}>
        <mesh geometry={parts.head} material={matteMat} castShadow raycast={() => null} />
        <mesh ref={handles.eyes} geometry={parts.eyes} material={matteMat} position={[0, EYE_Y - NECK_Y, 0]} raycast={() => null} />
        {parts.app && (
          <group ref={handles.app} position={[pivot[0], pivot[1] - NECK_Y, pivot[2]]}>
            <mesh geometry={parts.app} material={matteMat} raycast={() => null} />
          </group>
        )}
      </group>
    </>
  );
}

/**
 * Write a life frame onto the head group, eyes and appendage.
 * @param out - what `stepLife` computed
 * @param h - the rig's parts
 */
export function applyLife(out: LifeOut, h: RigHandles): void {
  const head = h.head.current;
  if (head) head.rotation.set(out.headPitch, out.headYaw, out.headRoll);
  const eyes = h.eyes.current;
  if (eyes) {
    eyes.position.set(out.eyeX, EYE_Y - NECK_Y + out.eyeY, 0);
    // Scaling about the eye line makes a blink close the lids in place.
    eyes.scale.set(out.eyeSize, out.eyeSize * out.eyeOpen, 1);
  }
  const app = h.app.current;
  if (app) app.rotation.set(out.appX, 0, out.appZ);
}
