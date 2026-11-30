import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/** Seeded random, so every visitor sees the same arrangement. */
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (t: number) => t * t * (3 - 2 * t);

const probe = () => {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d canvas unavailable');
  return ctx;
};
let ctx: CanvasRenderingContext2D | null = null;

/**
 * Reads design tokens as three.js colours for a given theme. The tokens are oklch, which
 * three.js can't parse, so the browser paints one pixel of each and we read it back.
 * `theme` lets a scene pin night or morning regardless of the page theme.
 */
export function tokenColors<K extends string>(names: Record<K, string>, theme?: 'night' | 'morning'): Record<K, THREE.Color> {
  const host = document.createElement('div');
  if (theme) host.dataset.theme = theme;
  host.style.display = 'none';
  document.body.appendChild(host);
  const style = getComputedStyle(host);
  ctx ??= probe();
  const out = {} as Record<K, THREE.Color>;
  for (const key of Object.keys(names) as K[]) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = style.getPropertyValue(names[key]).trim() || '#888';
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    out[key] = new THREE.Color(r! / 255, g! / 255, b! / 255).convertSRGBToLinear();
  }
  host.remove();
  return out;
}

/** A crisp text label as a texture (no 3D font library needed): lines drawn with the site's own fonts. */
export function labelTexture(
  lines: Array<{ text: string; size: number; weight?: number; color: string; font?: 'display' | 'body' | 'mono' }>,
  width: number,
  height: number,
  background?: string,
): THREE.CanvasTexture {
  const scale = 2;
  const c = document.createElement('canvas');
  c.width = width * scale;
  c.height = height * scale;
  const g = c.getContext('2d')!;
  g.scale(scale, scale);
  if (background) {
    g.fillStyle = background;
    g.fillRect(0, 0, width, height);
  }
  const root = getComputedStyle(document.documentElement);
  const family = { display: root.getPropertyValue('--font-display'), body: root.getPropertyValue('--font-body'), mono: root.getPropertyValue('--font-mono') };
  let y = 0;
  const pad = Math.round(height * 0.14);
  y = pad;
  for (const l of lines) {
    g.font = `${l.weight ?? 600} ${l.size}px ${family[l.font ?? 'body'] || 'sans-serif'}`;
    g.fillStyle = l.color;
    g.textBaseline = 'top';
    let text = l.text;
    while (g.measureText(text).width > width - pad * 2 && text.length > 4) text = text.slice(0, -2) + '…';
    g.fillText(text, pad, y);
    y += l.size * 1.35;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** CSS colour string of a token (for drawing labels), optionally from a pinned theme. */
export function tokenCss(name: string, theme?: 'night' | 'morning'): string {
  const host = document.createElement('div');
  if (theme) host.dataset.theme = theme;
  host.style.display = 'none';
  document.body.appendChild(host);
  const v = getComputedStyle(host).getPropertyValue(name).trim();
  host.remove();
  return v;
}

/** How much further back a camera should sit to keep a landscape-framed scene in a narrow view. */
export function useNarrowFactor(designAspect = 1.5): number {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  return Math.max(1, designAspect / aspect);
}

let glow: THREE.CanvasTexture | null = null;
/** A soft round glow (white centre fading to nothing), shared by every halo. Tint it with the material colour. */
export function glowTexture(): THREE.CanvasTexture {
  if (glow) return glow;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glow = new THREE.CanvasTexture(c);
  return glow;
}
