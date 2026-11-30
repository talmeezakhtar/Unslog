import { RoundedBox, useGLTF, useTexture } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import type { RoomApp, RoomCard } from '../../lib/room-data';
import type { Theme } from '../../lib/theme';
import type { ApplicationStatus } from '../../lib/types';
import { tokenColors } from '../three/util';

/** Pieces every station shares: the room's palette, the table, the actions and the model loader. */

export const ROOM_Z = -3.4; // back wall (the window)
export const STATION_Z = -0.8;

export function usePalette(theme: Theme) {
  return useMemo(() => {
    const t = tokenColors(
      { wall: '--surface', floor: '--surface-sunken', line: '--line-strong', ink: '--ink', muted: '--ink-muted', action: '--action', attention: '--attention', paper: '--surface', good: '--good' },
      theme,
    );
    const night = theme === 'night';
    return {
      ...t,
      // The room's own materials. The page tokens are near-white in the morning, which made the walls
      // and floor blow out under real lighting; plaster and oak hold their shape in both themes.
      wall: new THREE.Color(night ? '#1b2234' : '#d9c7ae'),
      floor: new THREE.Color(night ? '#161c2a' : '#8a6a4e'),
      night,
      sky: new THREE.Color(night ? '#0b1020' : '#f4dcb8'),
      wood: new THREE.Color(night ? '#3a2a22' : '#b98a5e'),
      cork: new THREE.Color(night ? '#5a4130' : '#c99b6b'),
      // Skyline reuses the hero's: towers and windows, lit only at night.
      city: {
        tower: new THREE.Color(night ? '#141a2c' : '#c9b9a6'),
        ground: new THREE.Color(night ? '#0d1220' : '#e8d8c0'),
        card: t.ink,
        action: t.action,
        cardGlow: t.action,
        window: new THREE.Color(night ? '#ffc97a' : '#d9cbb9'),
        windowOff: new THREE.Color(night ? '#1b2236' : '#cbbca9'),
      },
    };
  }, [theme]);
}
export type Palette = ReturnType<typeof usePalette>;

export type Actions = {
  open: (jobId: string) => void;
  save: (card: RoomCard) => void;
  dismiss: (card: RoomCard) => void;
  move: (app: RoomApp, status: ApplicationStatus) => void;
};

export function Table({ c, w = 2.8, d = 1.3, h = 0.9 }: { c: Palette; w?: number; d?: number; h?: number }) {
  return (
    <>
      <RoundedBox args={[w, 0.08, d]} radius={0.03} smoothness={3} position={[0, h, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={c.wood} roughness={0.45} metalness={0.05} envMapIntensity={0.8} />
      </RoundedBox>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (w / 2 - 0.12), h / 2, sz * (d / 2 - 0.12)]} castShadow>
            <cylinderGeometry args={[0.03, 0.025, h, 16]} />
            <meshStandardMaterial color={c.line} metalness={0.8} roughness={0.3} />
          </mesh>
        )),
      )}
    </>
  );
}

/**
 * A model from /models, cloned so it can appear more than once, with shadows on. Scaled so its
 * height (or width) is the given size, centred, with its base on y = 0. The models are cleaned and
 * compressed copies of the Sketchfab downloads (raw files live in web/models-src, not deployed).
 */
export function useModel(url: string, fit: { height?: number; width?: number }) {
  const { scene } = useGLTF(url);
  return useMemo(() => {
    const root = scene.clone(true);
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    root.position.set(-centre.x, -box.min.y, -centre.z);
    const wrap = new THREE.Group();
    wrap.add(root);
    wrap.scale.setScalar(fit.height ? fit.height / size.y : fit.width! / size.x);
    return wrap;
  }, [scene, fit.height, fit.width]);
}

/** The airmail envelope artwork (the Sketchfab envelope's own print, cleaned of its stamp and text). */
export function useEnvelopeImage(): HTMLImageElement {
  const tex = useTexture('/models/envelope.webp');
  return tex.image as HTMLImageElement;
}

const fontFamily = (role: 'display' | 'body' | 'mono') => getComputedStyle(document.documentElement).getPropertyValue(`--font-${role}`) || 'sans-serif';

/** Draw on a canvas and get it back as a crisp texture. Size is in canvas pixels. */
export function canvasTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D, font: typeof fontFamily) => void) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d')!;
  draw(g, fontFamily);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Shorten text with an ellipsis until it fits. */
export function fit(g: CanvasRenderingContext2D, text: string, max: number) {
  let t = text;
  while (g.measureText(t).width > max && t.length > 4) t = t.slice(0, -2) + '…';
  return t;
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

