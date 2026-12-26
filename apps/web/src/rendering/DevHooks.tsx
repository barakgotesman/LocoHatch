import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import type { LocalHost } from '../features/play/host';

/** What E2E tests may reach for. Exists only in dev builds. */
export interface LocoDebug {
  host: LocalHost;
  /** Screen pixel of a point above tile (x, y), so tests can tap real pixels. */
  project: (x: number, y: number, height?: number) => { x: number; y: number };
  /** Draw calls and triangles of the last rendered frame, to check the phone budget (< 100 calls). */
  renderInfo?: () => { calls: number; triangles: number };
}

declare global {
  interface Window {
    __loco?: LocoDebug;
  }
}

/**
 * Dev-only: exposes the host and a tile-to-pixel projector on `window.__loco` for Playwright.
 * Renders nothing and is not mounted in production builds.
 * @param props.host - running game
 */
export function DevHooks({ host }: { host: LocalHost }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    window.__loco = {
      host,
      project: (x, y, height = 0.4) => {
        const v = new THREE.Vector3(x, height, y).project(camera);
        const rect = gl.domElement.getBoundingClientRect();
        return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
      },
      // info resets at the start of every render, so this is one full frame including shadows.
      renderInfo: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles }),
    };
    return () => {
      delete window.__loco;
    };
  }, [camera, gl, host]);
  return null;
}
