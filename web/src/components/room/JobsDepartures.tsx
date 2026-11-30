import { RoundedBox, useCursor } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { RoomCard } from '../../lib/room-data';
import { labelTexture } from '../three/util';
import type { Actions, Palette } from './shared';

/*
 * Jobs: a split-flap departures board, the kind in Dubai's airport. Each row is a job in your
 * feed, newest first: when it was posted, the role, the company, the city, the fit score and a
 * status. When you arrive, every module flips through the alphabet to its letter. Click a row to
 * open the job.
 *
 * All ~600 modules are one instanced mesh. A small shader draws each one: the top flap falling
 * over the hinge, the dark gap, the next letter revealed behind it.
 */

const CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.-/&'+·";
const N = CHARS.length;
const ATLAS_COLS = 8;
const ATLAS_ROWS = Math.ceil(N / ATLAS_COLS);
const GW = 64; // atlas cell, pixels (tall, like the modules)
const GH = 104;

// Columns: [title, width in modules, align]
const COLUMNS: Array<[string, number]> = [
  ['TIME', 5],
  ['JOB', 17],
  ['COMPANY', 11],
  ['CITY', 9],
  ['FIT', 3],
  ['REMARKS', 8],
];
const WIDTH = COLUMNS.reduce((a, [, w]) => a + w, 0) + COLUMNS.length - 1; // a blank module between columns
const ROWS = 10; // header + nine jobs
const CW = 0.062; // module pitch
const CH = 0.1;
const ROW_PITCH = 0.128;
const BOARD_W = WIDTH * CW + 0.24;
const BOARD_H = ROWS * ROW_PITCH + 0.36;
const BOARD_Y = 2.0;
const FLIP = 0.07; // seconds per flip

const INK = new THREE.Color('#f3eee2');
const AMBER = new THREE.Color('#ffb547');
const ORANGE = new THREE.Color('#ff8a3d');
const GREEN = new THREE.Color('#7fe0a0');
const DIM = new THREE.Color('#8b93a8');

function atlas() {
  const c = document.createElement('canvas');
  c.width = ATLAS_COLS * GW;
  c.height = ATLAS_ROWS * GH;
  const g = c.getContext('2d')!;
  const mono = getComputedStyle(document.documentElement).getPropertyValue('--font-mono') || 'monospace';
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 78px ${mono}`;
  [...CHARS].forEach((ch, i) => {
    const x = (i % ATLAS_COLS) * GW + GW / 2;
    const y = Math.floor(i / ATLAS_COLS) * GH + GH / 2 + 4;
    g.fillText(ch, x, y, GW - 6);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  return tex;
}

const vertex = /* glsl */ `
  attribute float aCur;
  attribute float aNext;
  attribute float aFlip;
  attribute vec3 aColor;
  varying vec2 vUv;
  varying float vCur;
  varying float vNext;
  varying float vFlip;
  varying vec3 vColor;
  void main() {
    vUv = uv; vCur = aCur; vNext = aNext; vFlip = aFlip; vColor = aColor;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uFace;
  uniform float uGlow;
  varying vec2 vUv;
  varying float vCur;
  varying float vNext;
  varying float vFlip;
  varying vec3 vColor;
  const float COLS = ${ATLAS_COLS}.0;
  const float ROWS = ${ATLAS_ROWS}.0;
  const float PI = 3.14159265;

  float glyph(float idx, vec2 uv) {
    float col = mod(idx, COLS);
    float row = floor(idx / COLS);
    vec2 t = vec2((col + uv.x) / COLS, 1.0 - (row + 1.0 - uv.y) / ROWS);
    return texture2D(uAtlas, t).a;
  }

  void main() {
    vec2 uv = vUv;
    float f = vFlip;
    float g = vCur;
    vec2 guv = uv;
    float shade = 1.0;
    if (f > 0.0 && f < 0.5) {
      // The top flap falls towards the hinge; the next letter shows behind it.
      float h = 0.5 * cos(PI * f);
      if (uv.y >= 0.5) {
        if (uv.y < 0.5 + h) { guv.y = 0.5 + (uv.y - 0.5) / max(h, 0.001) * 0.5; shade = 0.55 + 0.45 * cos(PI * f); }
        else { g = vNext; }
      }
    } else if (f >= 0.5) {
      // The flap's back, carrying the next letter's lower half, settles over the old one.
      float h = -0.5 * cos(PI * f);
      if (uv.y < 0.5) {
        if (uv.y > 0.5 - h) { g = vNext; guv.y = 0.5 - (0.5 - uv.y) / max(h, 0.001) * 0.5; shade = 0.55 + 0.45 * h * 2.0; }
      } else { g = vNext; }
    }
    float a = glyph(g, guv);
    vec3 face = uFace * (0.8 + 0.3 * uv.y) * shade;
    vec3 col = mix(face, vColor * uGlow, a);
    // Hinge gap and the module's own edges.
    col *= 1.0 - 0.75 * (1.0 - smoothstep(0.0, 0.018, abs(uv.y - 0.5)));
    float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    col *= mix(0.35, 1.0, smoothstep(0.0, 0.07, edge));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const clean = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^ A-Z0-9:.\-/&'+]/g, ' ');

function fitText(s: string, w: number, right = false) {
  const t = clean(s).slice(0, w);
  return right ? t.padStart(w) : t.padEnd(w);
}

/** "08:13" if it arrived today (Dubai time), else the weekday, else the date. */
function when(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  const tz = 'Asia/Dubai';
  const day = (x: Date) => x.toLocaleDateString('en-GB', { timeZone: tz });
  const now = new Date();
  if (day(d) === day(now)) return d.toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false });
  if (now.getTime() - d.getTime() < 6 * 86400000) return d.toLocaleDateString('en-GB', { timeZone: tz, weekday: 'short' });
  return d.toLocaleDateString('en-GB', { timeZone: tz, day: '2-digit', month: 'short' }).replace(' ', '');
}

function remark(score: number | null): [string, THREE.Color] {
  if (score == null) return ['CHECK IN', DIM];
  if (score >= 80) return ['BOARDING', ORANGE];
  if (score >= 65) return ['ON TIME', GREEN];
  return ['STANDBY', DIM];
}

/** The board's text, module by module: [character index, colour]. */
function layout(cards: RoomCard[]): Array<{ ch: number; color: THREE.Color }> {
  const out: Array<{ ch: number; color: THREE.Color }> = [];
  const push = (text: string, color: THREE.Color) => {
    for (const ch of text) out.push({ ch: Math.max(0, CHARS.indexOf(ch)), color });
  };
  const row = (cells: Array<[string, THREE.Color]>) => cells.forEach(([t, c], i) => push(i < cells.length - 1 ? t + ' ' : t, c));
  row(COLUMNS.map(([t, w], i) => [fitText(t, w, i === 4), AMBER]));
  for (let r = 0; r < ROWS - 1; r++) {
    const card = cards[r];
    if (!card) {
      push(' '.repeat(WIDTH), INK);
      continue;
    }
    const [rem, remColor] = remark(card.score);
    row([
      [fitText(when(card.seenAt), 5), INK],
      [fitText(card.title, 17), INK],
      [fitText(card.company, 11), INK],
      [fitText(card.city, 9), INK],
      [fitText(card.score == null ? '' : String(card.score), 3, true), card.score != null && card.score >= 80 ? ORANGE : INK],
      [fitText(rem, 8), remColor],
    ]);
  }
  return out;
}

function Modules({ cards, active, c }: { cards: RoomCard[]; active: boolean; c: Palette }) {
  const count = WIDTH * ROWS;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const tex = useMemo(atlas, []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: { uAtlas: { value: tex }, uFace: { value: new THREE.Color('#1b1e26') }, uGlow: { value: 1 } },
      }),
    [tex],
  );
  useEffect(() => {
    material.uniforms.uGlow!.value = c.night ? 1.35 : 1.05;
  }, [material, c.night]);

  const attrs = useMemo(
    () => ({
      cur: new THREE.InstancedBufferAttribute(new Float32Array(count), 1),
      next: new THREE.InstancedBufferAttribute(new Float32Array(count), 1),
      flip: new THREE.InstancedBufferAttribute(new Float32Array(count), 1),
      color: new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3),
    }),
    [count],
  );
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aCur', attrs.cur);
    g.setAttribute('aNext', attrs.next);
    g.setAttribute('aFlip', attrs.flip);
    g.setAttribute('aColor', attrs.color);
    return g;
  }, [attrs]);

  // Lay the modules out once.
  useEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const col = i % WIDTH;
      const row = Math.floor(i / WIDTH);
      o.position.set(-((WIDTH - 1) * CW) / 2 + col * CW, ((ROWS - 1) * ROW_PITCH) / 2 - row * ROW_PITCH - (row === 0 ? 0 : 0.025), 0);
      o.scale.set(CW * 0.9, CH, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [count]);

  // Per-module state: where it is, where it's going, how far through a flip, and when it may start.
  const state = useMemo(() => ({ cur: new Int16Array(count), target: new Int16Array(count), flip: new Float32Array(count), wait: new Float32Array(count) }), [count]);
  const target = useMemo(() => layout(cards), [cards]);

  useEffect(() => {
    target.forEach((t, i) => {
      state.target[i] = t.ch;
      attrs.color.setXYZ(i, t.color.r, t.color.g, t.color.b);
    });
    attrs.color.needsUpdate = true;
    if (!active) {
      // Off-station: just show the letters.
      state.cur.set(state.target);
      state.flip.fill(0);
      for (let i = 0; i < count; i++) attrs.cur.setX(i, state.cur[i]!);
      attrs.cur.needsUpdate = true;
    }
  }, [target, state, attrs, count, active]);

  // Arriving at the board: wind every module back a few letters and let them flip forward,
  // a sweep from left to right like a real board refreshing.
  const was = useRef(false);
  useEffect(() => {
    if (active && !was.current) {
      for (let i = 0; i < count; i++) {
        const back = state.target[i] === 0 ? 0 : 3 + ((i * 7) % 9);
        state.cur[i] = (state.target[i]! - back + N) % N;
        state.flip[i] = 0;
        state.wait[i] = 0.25 + (i % WIDTH) * 0.012 + Math.floor(i / WIDTH) * 0.05;
        attrs.cur.setX(i, state.cur[i]!);
      }
      attrs.cur.needsUpdate = true;
    }
    was.current = active;
  }, [active, count, state, attrs]);

  useFrame((_, dt) => {
    let moved = false;
    for (let i = 0; i < count; i++) {
      if (state.cur[i] === state.target[i] && state.flip[i] === 0) continue;
      if (state.wait[i]! > 0) {
        state.wait[i]! -= dt;
        continue;
      }
      const next = (state.cur[i]! + 1) % N;
      state.flip[i]! += dt / FLIP;
      if (state.flip[i]! >= 1) {
        state.cur[i] = next;
        state.flip[i] = 0;
      }
      attrs.cur.setX(i, state.cur[i]!);
      attrs.next.setX(i, (state.cur[i]! + 1) % N);
      attrs.flip.setX(i, state.cur[i] === state.target[i] ? 0 : state.flip[i]!);
      moved = true;
    }
    if (moved) {
      attrs.cur.needsUpdate = true;
      attrs.next.needsUpdate = true;
      attrs.flip.needsUpdate = true;
    }
  });

  return <instancedMesh ref={mesh} args={[geometry, material, count]} position={[0, -0.09, 0.07]} frustumCulled={false} />;
}

/** A clickable strip over each job row; it brightens under the pointer. */
function RowHit({ row, card, act, active }: { row: number; card: RoomCard; act: Actions; active: boolean }) {
  const [hover, setHover] = useState(false);
  useCursor(hover && active);
  const press = useRef<{ x: number; y: number } | null>(null);
  const y = ((ROWS - 1) * ROW_PITCH) / 2 - row * ROW_PITCH - 0.025 - 0.09;
  return (
    <mesh
      position={[0, y, 0.075]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
      // Opens on release, like the envelopes on the desk: a press and release on the same row
      // without dragging. The click itself is kept here so the station doesn't act on it too.
      onPointerDown={(e) => {
        if (active) press.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const p = press.current;
        press.current = null;
        if (active && p && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) act.open(card.jobId);
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <planeGeometry args={[WIDTH * CW + 0.04, ROW_PITCH * 0.95]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={hover && active ? 0.07 : 0} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export function JobsDepartures({ c, cards, active, act }: { c: Palette; cards: RoomCard[]; active: boolean; act: Actions }) {
  const title = useMemo(
    () =>
      labelTexture(
        [
          { text: 'DEPARTURES', size: 30, weight: 800, color: '#ffb547', font: 'display' },
        ],
        360,
        44,
      ),
    [],
  );
  const sub = useMemo(() => labelTexture([{ text: 'NEW JOBS · NEWEST FIRST · CLICK A ROW TO OPEN', size: 15, weight: 600, color: '#8b93a8', font: 'mono' }], 520, 28), []);
  const shown = cards.slice(0, ROWS - 1);
  return (
    <group position={[0, BOARD_Y, -0.5]}>
      {/* Housing: a dark steel case with a lip around the modules. */}
      <RoundedBox args={[BOARD_W, BOARD_H, 0.12]} radius={0.03} smoothness={3} castShadow receiveShadow>
        <meshStandardMaterial color="#14161b" metalness={0.6} roughness={0.38} envMapIntensity={1.2} />
      </RoundedBox>
      <mesh position={[0, -0.1, 0.061]}>
        <planeGeometry args={[BOARD_W - 0.12, BOARD_H - 0.24]} />
        <meshStandardMaterial color="#0a0b0f" roughness={0.9} />
      </mesh>
      <mesh position={[-BOARD_W / 2 + 1.0, BOARD_H / 2 - 0.12, 0.062]}>
        <planeGeometry args={[1.8, 0.22]} />
        <meshBasicMaterial map={title} transparent toneMapped={false} />
      </mesh>
      <mesh position={[BOARD_W / 2 - 1.12, BOARD_H / 2 - 0.13, 0.062]}>
        <planeGeometry args={[2.1, 0.113]} />
        <meshBasicMaterial map={sub} transparent toneMapped={false} />
      </mesh>
      <Modules cards={shown} active={active} c={c} />
      {shown.map((card, r) => (
        <RowHit key={card.matchId} row={r + 1} card={card} act={act} active={active} />
      ))}
      {/* Two slim stands down to the floor. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (BOARD_W / 2 - 0.35), -(BOARD_Y - BOARD_H / 2) / 2 - BOARD_H / 2, -0.02]} castShadow>
          <cylinderGeometry args={[0.035, 0.045, BOARD_Y - BOARD_H / 2, 16]} />
          <meshStandardMaterial color={c.line} metalness={0.85} roughness={0.3} />
        </mesh>
      ))}
      {/* The board lights the floor in front of it a little. */}
      <pointLight position={[0, 0, 0.9]} color="#ffd9a8" intensity={c.night ? 1.2 : 0.3} distance={3} />
    </group>
  );
}
