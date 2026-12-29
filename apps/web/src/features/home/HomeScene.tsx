import { Canvas, useFrame, useThree } from '@react-three/fiber';
import '../../rendering/threeConsole';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject, RefObject } from 'react';
import type { ChefLook } from '@loco/shared';
import * as THREE from 'three';
import { SEAT_JACKET } from '../../rendering/jackets';
import { LiveChef } from '../../rendering/LiveChef';
import { ModelLights } from '../../rendering/models';
import { usePrefersReducedMotion } from '../../rendering/motion';
import { PostFx } from '../../rendering/postfx';
import { QUALITY, deviceQuality } from '../../rendering/quality';
import { FoodTruck } from '../../rendering/models/foodTruck';
import type { TruckDrive } from '../../rendering/models/foodTruck';
import { ARRIVAL_DELAY, ARRIVAL_SEC } from './arrival';
import { CHEF_ARRIVAL_SEC, CHEF_KITCHEN, chefPose } from './chefArrival';
import type { ChefPose } from './chefArrival';
import { EYE_Y } from './backdropGeo';
import { HomeBackdrop } from './HomeBackdrop';
import { Gliders, Helicopters, LampGlows, Motes, Motorboat } from './HomeEffects';
import { StreetLife } from './StreetLife';
import { buildGlowTexture } from '../../rendering/glow';
import { buildLogoLine, buildSparkle } from './logo3d';

/**
 * The 3D title screen: the Loco Hatch logo as bevelled letters up in the sky, the food truck
 * parked big in the foreground, and behind it the 3D sunset seafront
 * (HomeBackdrop) in layers of depth. The camera backs off by the window's height and width so the
 * same composition fits a tall phone and a wide desktop window, and drifts slowly for parallax.
 */

const FOV = 30;
/**
 * The camera sits ~20 units back, so a near plane of 0.1 wasted depth precision and made close
 * surfaces (food, truck trim) flash. These bracket the scene tightly.
 */
const NEAR = 8;
const FAR = 260;
/** Chef zoom: how fast the camera eases in and out (higher is quicker; it snaps under reduced motion). */
const ZOOM_RATE = 3.2;
/** Where the zoomed camera sits relative to the chef, in the chef's own frame (x is the way he faces). */
const ZOOM_CAM_OFFSET: [number, number, number] = [4.4, 0.9, 1.2];
/** Window aspect the close-up framing was tuned for; narrower windows back the camera off (up to the cap). */
const ZOOM_REF_ASPECT = 1.4;
const ZOOM_MAX_BACKOFF = 1.7;
/** The point the zoomed camera looks at, relative to the chef (below him, so he sits in the upper half, clear of the picker panel). */
const ZOOM_LOOK_HEIGHT = -0.2;
/** The chef's place inside the truck, behind the hatch, and how big he is, in truck units. */
const CHEF_POS: [number, number, number] = [...CHEF_KITCHEN];
const CHEF_SCALE = 0.62;
/** Radius of the invisible tap target around the chef (about 64 px on a phone, over the 44 pt minimum). */
const CHEF_HIT_RADIUS = 0.8;
/** A wider invisible box over the whole hatch opening, so a tap anywhere in the window counts (size x, y, z in truck units). */
const HATCH_HIT_SIZE: [number, number, number] = [0.5, 0.9, 1.5];
/** The truck stands still, turned so its serving hatch faces the camera (radians about y). */
const TRUCK_YAW = -1.3;
/** Resting camera drift for parallax: sideways and vertical half-range in scene units, and radians per second (off under reduced motion). */
const DRIFT_X = 0.5;
const DRIFT_Y = 0.12;
const DRIFT_RATE = 0.32;
/** No lean: the camera already looks down on the roof, and a lean sank the near wheels into the promenade. */
const TRUCK_TILT = 0;
const TRUCK_SCALE = 1.55;
/** Progress of the drive-in, shared by the stage (which moves the truck) and the chef (who walks once it stops). */
interface ArrivalState {
  /** Seconds waited since the loading screen faded, while the truck rolls in. */
  elapsed: number;
  /** The truck has stopped. */
  done: boolean;
  /** Seconds since it stopped. */
  since: number;
  /** How far off to the right the truck started, fixed when the drive begins (NaN before). */
  startX: number;
}

/** Chef highlight: a soft warm glow behind him that pulses between these opacities (static at the first under reduced motion). */
const CHEF_GLOW_RANGE = [0.5, 0.85] as const;
const CHEF_GLOW_COLOR = '#FFE2A0';
/** Every few seconds the chef hops once (height in truck units, period and hop length in seconds). */
const HOP_HEIGHT = 0.07;
const HOP_PERIOD = 3.2;
const HOP_LENGTH = 0.5;
/**
 * The drive-in once the loading screen is gone: the truck rolls in from beyond the right edge
 * (its cab faces left) and brakes to a stop in the centre. The timing is in arrival.ts; here: how
 * far past the screen edge it starts, and the small bounce and nose-dip (radians) that make it feel heavy.
 */
const ARRIVAL_MARGIN = 3.4;
const BOUNCE_HEIGHT = 0.035;
const BOUNCE_RATE = 24;
const BRAKE_PITCH = 0.022;
/** Zoom progress below which the floating food and the hint arrow show; above it they hide. */
const HIDE_ABOVE = 0.35;
const NAVY = '#1D2B4F';
const CORAL = '#F26B3A';
const CREAM = '#F6F1E6';
const GOLD = '#F4B23E';
/** The menu glows this much more than a day level: it is the postcard, and nothing there needs to stay readable. */
const HOME_BLOOM_GAIN = 1.5;
/** The dusk look of the menu: a darker, purple-tinted frame with the sun's warm light washing over it. */
const DUSK = { darken: 0.3, vignette: 0.12, tint: '#E6CDEE', wash: 1 } as const;
/** Width of each logo line in scene units. */
const LOGO_WIDTH = 4.1;
/** Logo sparkles: x and y in logo space (0..LOGO_WIDTH, 0..2.2), size, and twinkle phase. */
const SPARKLES: readonly { x: number; y: number; r: number; phase: number }[] = [
  { x: -0.15, y: 2.3, r: 0.26, phase: 0 },
  { x: LOGO_WIDTH + 0.12, y: 1.15, r: 0.2, phase: 1.7 },
  { x: LOGO_WIDTH - 0.2, y: -0.28, r: 0.3, phase: 3.1 },
  { x: 0.5, y: -0.22, r: 0.15, phase: 4.4 },
];
/** Glow halo pulse: opacity swings between these two values. */
const GLOW_RANGE = [0.45, 0.7] as const;
/** Where the logo's two lines sit, bottom line at y = 0. */
const LOGO_LINE_Y = [1.2, 0] as const;
/** Half the logo's height: the logo group is shifted down by this so its middle is its origin. */
const LOGO_HALF_HEIGHT = 1.1;
/** Scene half-height that always fits: sets the zoom, so everything scales with window height. */
const HALF_HEIGHT = 5.4;
/** Scene half-width that must also fit (the logo and truck), which matters on very narrow windows. */
const HALF_WIDTH = 3.1;
/**
 * Where things stand, as scene coordinates. They match the poster's drawing, which is bottom-anchored
 * and 76% of the window tall: the promenade where the truck stops is about 79% down the window.
 */
const LOGO_POS: [number, number] = [0, 3.85];
/** The logo is a little smaller than its natural size so the skyline fits between it and the truck on a tall phone. */
const LOGO_SCALE = 0.84;
const TRUCK_GROUND_Y = -3.05;

/** Shared handles between the truck stand and the camera rig. */
interface ChefAnchors {
  /** The chef's group (his world position is what the camera looks at). */
  chef: RefObject<THREE.Group | null>;
  /** A point in front of the chef where the zoomed camera sits. */
  cam: RefObject<THREE.Group | null>;
  /** Zoom progress 0..1, written by the rig and read by things that must hold still or hide. */
  zoom: { current: number };
  /** Things hidden while zoomed in (the logo), so they cannot get in the way of the close-up. */
  hide: RefObject<THREE.Group | null>[];
}

const tmpPos = new THREE.Vector3();
const tmpChef = new THREE.Vector3();
const tmpBase = new THREE.Vector3();
const tmpLook = new THREE.Vector3();

/**
 * The camera: backs off until the logo and truck fit the window, whatever its shape, and eases in
 * to the chef when `zoomed` (and back out when not). The tight near plane suits the wide view;
 * the close-up pulls it in so nothing near the lens is clipped.
 * @param props.zoomed - zoomed on the chef
 * @param props.anchors - the chef and camera anchors
 * @param props.reduced - snap instead of easing
 */
function CameraRig({ zoomed, anchors, reduced }: { zoomed: boolean; anchors: ChefAnchors; reduced: boolean }) {
  const { camera, size } = useThree();
  useFrame(({ clock }, delta) => {
    const aspect = size.width / size.height;
    const t = Math.tan((FOV * Math.PI) / 360);
    const dist = Math.max(HALF_WIDTH / (t * aspect), HALF_HEIGHT / t);
    const goal = zoomed ? 1 : 0;
    const z = anchors.zoom;
    z.current = reduced ? goal : THREE.MathUtils.damp(z.current, goal, ZOOM_RATE, Math.min(delta, 0.05));
    if (Math.abs(z.current - goal) < 0.002) z.current = goal;
    const e = z.current * z.current * (3 - 2 * z.current);
    // A slow sideways drift (fading out as the zoom comes in) moves near things more than far ones: parallax.
    const drift = reduced ? 0 : (1 - e) * Math.sin(clock.elapsedTime * DRIFT_RATE);
    tmpBase.set(drift * DRIFT_X, EYE_Y + drift * DRIFT_Y, dist);
    tmpLook.set(0, 0, 0);
    const chef = anchors.chef.current;
    const cam = anchors.cam.current;
    if (e > 0 && chef && cam) {
      chef.updateWorldMatrix(true, false);
      cam.updateWorldMatrix(true, false);
      chef.getWorldPosition(tmpChef);
      cam.getWorldPosition(tmpPos);
      // On a narrow (phone portrait) window the truck would fill the frame, so back off along the same line.
      const back = THREE.MathUtils.clamp(Math.sqrt(ZOOM_REF_ASPECT / aspect), 1, ZOOM_MAX_BACKOFF);
      tmpPos.sub(tmpChef).multiplyScalar(back).add(tmpChef);
      camera.position.lerpVectors(tmpBase, tmpPos, e);
      tmpChef.y += ZOOM_LOOK_HEIGHT;
      tmpLook.lerp(tmpChef, e);
    } else {
      camera.position.copy(tmpBase);
    }
    camera.lookAt(tmpLook);
    const near = THREE.MathUtils.clamp(camera.position.distanceTo(tmpLook) * 0.3, 0.2, NEAR);
    if (Math.abs(camera.near - near) > 1e-3) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    for (const h of anchors.hide) if (h.current) h.current.visible = z.current < HIDE_ABOVE;
  });
  return null;
}

/**
 * The letters. Sways a little and leans toward the pointer.
 * @param props.reduced - hold still
 */
function Logo({ reduced }: { reduced: boolean }) {
  const lines = useMemo(() => [buildLogoLine('LOCO', LOGO_WIDTH), buildLogoLine('HATCH', LOGO_WIDTH)], []);
  // A cream sticker outline sits behind and around the letters: fatter, shallower, set back.
  const outlines = useMemo(() => [buildLogoLine('LOCO', LOGO_WIDTH, { grow: 0.075, depth: 0.3, back: 0.2 }), buildLogoLine('HATCH', LOGO_WIDTH, { grow: 0.075, depth: 0.3, back: 0.2 })], []);
  const sparkleGeo = useMemo(() => buildSparkle(1), []);
  const glowTex = useMemo(buildGlowTexture, []);
  const materials = useMemo(
    () => [new THREE.MeshStandardMaterial({ color: NAVY, emissive: NAVY, emissiveIntensity: 0.45, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: CORAL, emissive: CORAL, emissiveIntensity: 0.18, roughness: 0.7 })],
    [],
  );
  const outlineMat = useMemo(() => new THREE.MeshStandardMaterial({ color: CREAM, emissive: CREAM, emissiveIntensity: 0.3, roughness: 0.9 }), []);
  const sparkleMat = useMemo(() => new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false }), []);
  const glowMat = useMemo(() => new THREE.SpriteMaterial({ map: glowTex, color: '#FFD08A', transparent: true, opacity: GLOW_RANGE[0], depthWrite: false, blending: THREE.AdditiveBlending }), [glowTex]);
  const group = useRef<THREE.Group>(null);
  const sparkles = useRef<(THREE.Mesh | null)[]>([]);
  useEffect(
    () => () => {
      [...lines, ...outlines, sparkleGeo].forEach((g) => g.dispose());
      [...materials, outlineMat, sparkleMat, glowMat].forEach((m) => m.dispose());
      glowTex.dispose();
    },
    [lines, outlines, sparkleGeo, materials, outlineMat, sparkleMat, glowMat, glowTex],
  );
  useFrame(({ clock, pointer }) => {
    const g = group.current;
    if (!g || reduced) return;
    const t = clock.elapsedTime;
    g.rotation.y = Math.sin(t * 0.6) * 0.1 + pointer.x * 0.16;
    g.rotation.x = -pointer.y * 0.08;
    glowMat.opacity = GLOW_RANGE[0] + (GLOW_RANGE[1] - GLOW_RANGE[0]) * (0.5 + 0.5 * Math.sin(t * 1.1));
    SPARKLES.forEach((sp, i) => sparkles.current[i]?.scale.setScalar(sp.r * (0.7 + 0.3 * Math.sin(t * 2 + sp.phase))));
  });
  return (
    <group ref={group}>
      {/* The halo is fixed in place, so it is a flat sprite behind the letters. */}
      <sprite material={glowMat} position={[0, 0, -0.9]} scale={[7.4, 4.4, 1]} />
      <group position={[-LOGO_WIDTH / 2, -LOGO_HALF_HEIGHT, 0]}>
        {lines.map((geometry, i) => (
          <group key={i} position={[0, LOGO_LINE_Y[i]!, 0]}>
            <mesh geometry={geometry} material={materials} />
            <mesh geometry={outlines[i]} material={outlineMat} />
          </group>
        ))}
        {SPARKLES.map((sp, i) => (
          <mesh
            key={i}
            ref={(m) => {
              sparkles.current[i] = m;
            }}
            geometry={sparkleGeo}
            material={sparkleMat}
            position={[sp.x, sp.y, 0.35]}
            scale={sp.r}
          />
        ))}
      </group>
    </group>
  );
}

/**
 * The truck turning gently on the promenade, a soft shadow under it, and
 * the player's chef standing on the serving counter. The chef is the tap target for the picker.
 * @param props.reduced - hold still
 * @param props.look - the chef at the hatch
 * @param props.anchors - handles the camera rig reads (chef, camera point, zoom, hidden things)
 * @param props.onChefTap - the chef was tapped
 */
function TruckStand({ reduced, look, anchors, drive, arrival, onChefTap }: { reduced: boolean; look: ChefLook; anchors: ChefAnchors; drive: TruckDrive; arrival: MutableRefObject<ArrivalState>; onChefTap: () => void }) {
  const hint = useRef<THREE.Group>(null);
  const hop = useRef<THREE.Group>(null);
  // His own body turns (facing forward at the wheel, then the hatch); the group above it moves him.
  const turn = useRef<THREE.Group>(null);
  // Once he is in the kitchen: React state, because it remounts him (his cheer plays on mount) and shows his glow and arrow.
  const [inKitchen, setInKitchen] = useState(reduced);
  const settled = useRef(reduced);
  const pose = useRef<ChefPose>({ x: 0, y: 0, z: 0, yaw: 0, roll: 0 });
  const glowTex = useMemo(buildGlowTexture, []);
  const glowMat = useMemo(() => new THREE.SpriteMaterial({ map: glowTex, color: CHEF_GLOW_COLOR, transparent: true, opacity: CHEF_GLOW_RANGE[0], depthWrite: false, blending: THREE.AdditiveBlending }), [glowTex]);
  // A small gold arrow bobbing over the chef says "tap me" without any text.
  const hintGeo = useMemo(() => new THREE.ConeGeometry(0.14, 0.28, 4), []);
  const hintMat = useMemo(() => new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false }), []);
  useEffect(
    () => () => {
      hintGeo.dispose();
      hintMat.dispose();
      glowMat.dispose();
      glowTex.dispose();
    },
    [hintGeo, hintMat, glowMat, glowTex],
  );
  useFrame(({ clock }) => {
    // The chef's route: driving, getting out of the seat, walking through the cab into the kitchen.
    const chef = anchors.chef.current;
    if (chef && turn.current) {
      const a = arrival.current;
      const p = chefPose(reduced ? 99 : a.done ? a.since : -1, clock.elapsedTime, pose.current);
      chef.position.set(p.x, p.y, p.z);
      turn.current.rotation.set(0, p.yaw, p.roll);
      if (!settled.current && (reduced || (a.done && a.since >= CHEF_ARRIVAL_SEC))) {
        settled.current = true;
        setInKitchen(true);
      }
    }
    const shown = anchors.zoom.current < HIDE_ABOVE && settled.current;
    if (hint.current) hint.current.visible = shown;
    if (reduced) return;
    const t = clock.elapsedTime;
    if (hint.current) hint.current.position.y = Math.sin(t * 3) * 0.05;
    glowMat.opacity = CHEF_GLOW_RANGE[0] + (CHEF_GLOW_RANGE[1] - CHEF_GLOW_RANGE[0]) * (0.5 + 0.5 * Math.sin(t * 2.4));
    // A small hop at the start of every period draws the eye; the truck itself never moves.
    const phase = t % HOP_PERIOD;
    if (hop.current) hop.current.position.y = settled.current && phase < HOP_LENGTH ? Math.sin((phase / HOP_LENGTH) * Math.PI) * HOP_HEIGHT : 0;
  });
  return (
    <group>
      {/* Soft shadow on the promenade. */}
      <mesh position={[0, 0.04, -0.1]} rotation={[-Math.PI / 2, 0, 0]} scale={[1.9, 1.15, 1]}>
        <circleGeometry args={[1, 32]} />
        <meshBasicMaterial color={NAVY} transparent opacity={0.2} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} />
      </mesh>
      <group rotation={[0, TRUCK_YAW, 0]}>
        <FoodTruck reduced={reduced} drive={drive}>
        {/* The chef at the +x serving hatch; a new look remounts him, which plays his happy wiggle. */}
        <group ref={anchors.chef} position={reduced ? CHEF_POS : [-0.3, 0.38, 0.95]}>
          {/* Soft warm glow around him (read as "this one is lit"), then the chef himself. */}
          {inKitchen && <sprite material={glowMat} position={[0.25, 0.5, 0]} scale={[1.9, 1.9, 1]} />}
          <group ref={hop}>
            <group ref={turn} scale={CHEF_SCALE}>
              <LiveChef key={`${look.skin}-${look.hat}-${inKitchen ? 'k' : 's'}`} skin={look.skin} hat={look.hat} jacket={SEAT_JACKET.red} seed={3} cheerOnMount={inKitchen} />
            </group>
          </group>
          <mesh
            position={[0.85, 0.6, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onChefTap();
            }}
            onPointerOver={() => (document.body.style.cursor = 'pointer')}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <boxGeometry args={HATCH_HIT_SIZE} />
            <meshBasicMaterial colorWrite={false} depthWrite={false} />
          </mesh>
          <mesh
            position={[0.3, 0.45, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onChefTap();
            }}
            onPointerOver={() => (document.body.style.cursor = 'pointer')}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <sphereGeometry args={[CHEF_HIT_RADIUS, 8, 6]} />
            <meshBasicMaterial colorWrite={false} depthWrite={false} />
          </mesh>
          <group ref={hint}>
            <mesh position={[0, 1.75, 0]} rotation={[Math.PI, 0, 0]} geometry={hintGeo} material={hintMat} />
          </group>
          <group ref={anchors.cam} position={ZOOM_CAM_OFFSET} />
        </group>
        </FoodTruck>
      </group>
    </group>
  );
}

/**
 * The whole scene, transparent so the showroom backdrop shows through when the backdrop fades.
 * @param props.onReady - called once the first frame can be drawn
 * @param props.go - the loading screen is gone: start the truck's drive-in
 * @param props.onArrived - the truck has stopped in the centre (called once)
 * @param props.look - the player's chef
 * @param props.zoomed - the camera is in on the chef (the picker is open)
 * @param props.onChefTap - the chef was tapped
 */
function Stage({ onReady, go, onArrived, look, zoomed, onChefTap }: { onReady: () => void; go: boolean; onArrived: () => void; look: ChefLook; zoomed: boolean; onChefTap: () => void }) {
  const reduced = usePrefersReducedMotion();
  const quality = QUALITY[deviceQuality()];
  // The sun's world position, filled in by the backdrop; the dusk grade spreads its light from there.
  const sun = useMemo(() => new THREE.Vector3(), []);
  useEffect(onReady, [onReady]);
  const anchors: ChefAnchors = {
    chef: useRef<THREE.Group>(null),
    cam: useRef<THREE.Group>(null),
    zoom: useRef(0),
    hide: [],
  };
  const logo = useRef<THREE.Group>(null);
  anchors.hide.push(logo);

  // The drive-in. `mover` carries the whole truck sideways; `driving` lights the headlight pool and the exhaust.
  const mover = useRef<THREE.Group>(null);
  const driving = useRef<TruckDrive>({ current: false, roll: 0 });
  const arrival = useRef<ArrivalState>({ elapsed: 0, done: false, since: 0, startX: Number.NaN });
  useFrame(({ camera, size }, delta) => {
    const g = mover.current;
    if (!g) return;
    const a = arrival.current;
    // The visible half-width at the truck's depth, so the truck starts just beyond the edge on any window shape.
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (size.width / size.height) * camera.position.z;
    if (reduced) {
      g.position.set(0, 0, 0);
      g.rotation.z = 0;
      driving.current.current = false;
      if (go && !a.done) {
        a.done = true;
        onArrived();
      }
      return;
    }
    // A long frame (the scene compiling) must not skip the animation, so one step is capped.
    if (go && !a.done) a.elapsed += Math.min(delta, 0.05);
    // Seconds since the truck stopped, for the chef's walk to the kitchen.
    if (a.done) a.since += Math.min(delta, 0.05);
    const t = THREE.MathUtils.clamp((a.elapsed - ARRIVAL_DELAY) / ARRIVAL_SEC, 0, 1);
    // Ease-out cubic: fast at first, braking into the stop; `speed` is its slope scaled to 0..1.
    const e = 1 - (1 - t) ** 3;
    const speed = (1 - t) ** 2;
    // The start distance is fixed once the drive begins. It must not follow the camera: the camera moves
    // when the chef picker opens, and the wheels (which turn by distance rolled) would start spinning.
    const startX = go && !Number.isNaN(a.startX) ? a.startX : half + ARRIVAL_MARGIN;
    if (go && Number.isNaN(a.startX)) a.startX = startX;
    g.position.x = startX * (1 - e);
    g.position.y = t > 0 && t < 1 ? Math.sin(a.elapsed * BOUNCE_RATE) * BOUNCE_HEIGHT * speed : 0;
    // The nose dips as it brakes (positive z-rotation lowers the left, front, end) and settles back.
    g.rotation.z = BRAKE_PITCH * Math.sin(Math.PI * t) * t;
    driving.current.current = go && t > 0 && t < 0.9;
    // The wheels turn by the distance covered, in truck units, so they slow as it brakes.
    driving.current.roll = (startX * e) / TRUCK_SCALE;
    if (go && t >= 1 && !a.done) {
      a.done = true;
      onArrived();
    }
  });
  // A tap on the chef only counts once he is in the kitchen.
  const tapChef = (): void => {
    if (arrival.current.done && arrival.current.since >= CHEF_ARRIVAL_SEC) onChefTap();
  };

  return (
    <>
      <ModelLights />
      {/* The logo faces the camera, and the sun is high: add a soft light from the front. */}
      <directionalLight position={[1.5, 2, 9]} intensity={1} color="#FFF1DC" />
      {/* Weak phones keep the plain painting; the rest get bloom, god rays and drifting motes. */}
      {quality.bloom > 0 && <PostFx strength={quality.bloom * HOME_BLOOM_GAIN} toneMap={false} grade={{ ...DUSK, sun }} />}
      <HomeBackdrop reduced={reduced} glow={quality.lampBoost} sunOut={sun} />
      {quality.bloom > 0 && <LampGlows />}
      {!reduced && <Helicopters count={quality.ambient} boost={quality.lampBoost} />}
      {!reduced && <Gliders count={quality.ambient} />}
      {!reduced && <Motorboat />}
      {!reduced && <StreetLife count={quality.ambient} />}
      {quality.bloom > 0 && <Motes count={quality.ambient} boost={quality.lampBoost} reduced={reduced} />}
      <CameraRig zoomed={zoomed} anchors={anchors} reduced={reduced} />
      <group ref={logo} position={[LOGO_POS[0], LOGO_POS[1], 0]} scale={LOGO_SCALE}>
        <Logo reduced={reduced} />
      </group>
      {/* Parked far off to the side until the first frame places it, so it never flashes in the middle. */}
      <group ref={mover} position={[100, 0, 0]}>
        {/* Tilted a little toward the camera so the truck's roof shows. */}
        <group position={[0, TRUCK_GROUND_Y, 0]} rotation={[TRUCK_TILT, 0, 0]} scale={TRUCK_SCALE}>
          <TruckStand reduced={reduced} look={look} anchors={anchors} drive={driving.current} arrival={arrival} onChefTap={tapChef} />
        </group>
      </group>
    </>
  );
}

/**
 * Title-screen canvas. Lazy-loaded by the home screen, so three.js stays out of the first paint.
 * @param props.onReady - called when the scene has started drawing
 * @param props.go - the loading screen is gone: the truck drives in
 * @param props.onArrived - the truck has stopped in the centre
 * @param props.look - the player's chef, shown at the truck's hatch
 * @param props.zoomed - zoom the camera in on the chef (the picker is open)
 * @param props.onChefTap - the chef was tapped
 */
export default function HomeScene({ onReady, go, onArrived, look, zoomed, onChefTap }: { onReady: () => void; go: boolean; onArrived: () => void; look: ChefLook; zoomed: boolean; onChefTap: () => void }) {
  return (
    <Canvas flat dpr={[1, 1.5]} camera={{ fov: FOV, near: NEAR, far: FAR }} gl={{ alpha: true, antialias: true }} className="!absolute inset-0" aria-hidden>
      <Stage onReady={onReady} go={go} onArrived={onArrived} look={look} zoomed={zoomed} onChefTap={onChefTap} />
    </Canvas>
  );
}
