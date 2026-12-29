import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GameHost } from '../features/play/host';

/** Texture size in pixels; small, it is one bubble. */
const TEX = 128;
/** Height above the chef's feet, over the hat and the queue dots. */
const BUBBLE_Y = 3.0;
const BUBBLE_SIZE = 1.1;

let shared: THREE.CanvasTexture | null = null;

/**
 * One speech bubble with "Zzz", drawn once and shared by every chef. The letters and the bubble
 * outline carry the meaning, so it does not rely on colour.
 * @returns the shared texture
 */
function bubbleTexture(): THREE.CanvasTexture {
  if (shared) return shared;
  const c = document.createElement('canvas');
  c.width = TEX;
  c.height = TEX;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#1b2a41';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(64, 56, 54, 40, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Tail pointing down at the chef's head.
    g.beginPath();
    g.moveTo(52, 92);
    g.lineTo(60, 122);
    g.lineTo(78, 92);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#1b2a41';
    g.font = 'bold 52px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Zzz', 64, 58);
  }
  shared = new THREE.CanvasTexture(c);
  shared.colorSpace = THREE.SRGBColorSpace;
  return shared;
}

/**
 * The "away" bubble over a chef whose player has a lesson open mid-match. Presentation only: it
 * reads the host's AFK set each frame (no React re-render) and is one sprite, drawn only while
 * shown. Mounted for co-op hosts only.
 * @param props.host - running game
 * @param props.id - chef index
 */
export function AfkBubble({ host, id }: { host: GameHost; id: number }) {
  const sprite = useRef<THREE.Sprite>(null);
  useEffect(() => {
    if (sprite.current) sprite.current.visible = false;
  }, []);
  useFrame(({ clock }) => {
    const s = sprite.current;
    if (!s) return;
    const on = host.afk?.has(id) === true;
    s.visible = on;
    // A slow bob so it reads as sleeping; the sprite itself is the same size for reduced-motion users.
    if (on) s.position.y = BUBBLE_Y + Math.sin(clock.elapsedTime * 2) * 0.05;
  });
  return (
    <sprite ref={sprite} position={[0, BUBBLE_Y, 0]} scale={[BUBBLE_SIZE, BUBBLE_SIZE, 1]} raycast={() => null}>
      <spriteMaterial map={bubbleTexture()} transparent depthWrite={false} />
    </sprite>
  );
}
