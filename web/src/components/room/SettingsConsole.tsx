import { RoundedBox, useCursor } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { RoomSettings } from '../../lib/room-data';
import { canvasTexture } from './shared';
import type { Palette } from './shared';

/*
 * Settings: a brushed-aluminium console where every control shows one of your real settings.
 * The knob is your minimum fit, the faders your follow-up days and daily AI budget, the selector
 * your digest channel, the lamps your job sources. Click a control and the matching field in the
 * Settings form beside it comes into view, ready to change; the console follows when you save.
 * (It doesn't edit on its own: two places writing the same settings would undo each other.)
 */

const W = 2.5; // faceplate, metres
const D = 0.95;
const TILT = -0.62;
const PX = 1024 / W; // faceplate texture pixels per metre
const LED = '#ff9a3c';

/** Scroll the Settings form to a field and focus it. */
function focusField(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  window.setTimeout(() => (el as HTMLElement).focus({ preventScroll: true }), 350);
}

// Faceplate layout, in faceplate metres from its centre: x right, y towards the back edge.
const KNOB = { x: -0.86, y: 0.02, r: 0.17 };
const FADERS = [
  { key: 'fu', label: 'FOLLOW-UP', unit: 'DAYS', x: -0.33, min: 1, max: 30 },
  { key: 'cap', label: 'AI / DAY', unit: 'JOBS', x: -0.05, min: 0, max: 200 },
];
const FADER_LEN = 0.52;
const SELECTOR = { x: 0.42, y: 0.04 };
const DIGEST = ['none', 'telegram', 'email'] as const;
const DIGEST_ANGLE = [-0.9, 0, 0.9];

const fx = (x: number) => (x + W / 2) * PX;
const fy = (y: number) => (D / 2 - y) * PX;

/** Everything printed on the faceplate: brushed metal, engraved labels, ticks and fader slots. */
function useFaceplate(s: RoomSettings | null) {
  return useMemo(
    () =>
      canvasTexture(1024, Math.round(D * PX), (g, font) => {
        const h = Math.round(D * PX);
        // Brushed aluminium: fine horizontal streaks.
        g.fillStyle = '#b9bdc4';
        g.fillRect(0, 0, 1024, h);
        for (let i = 0; i < 2600; i++) {
          const y = (i * 37.3) % h;
          const x = (i * 211.7) % 1024;
          g.fillStyle = i % 3 ? 'rgba(255,255,255,0.10)' : 'rgba(60,64,72,0.10)';
          g.fillRect(x, y, 80 + (i % 7) * 30, 1);
        }
        const ink = '#24272e';
        g.fillStyle = ink;
        g.strokeStyle = ink;
        g.textAlign = 'center';
        // Knob scale: 0 to 100 around 270 degrees.
        const kx = fx(KNOB.x);
        const ky = fy(KNOB.y);
        for (let v = 0; v <= 100; v += 5) {
          const a = (-135 + (v / 100) * 270) * (Math.PI / 180) - Math.PI / 2;
          const r0 = KNOB.r * PX * 1.12;
          const r1 = r0 + (v % 25 === 0 ? 14 : 7);
          g.lineWidth = v % 25 === 0 ? 3 : 1.5;
          g.beginPath();
          g.moveTo(kx + Math.cos(a) * r0, ky + Math.sin(a) * r0);
          g.lineTo(kx + Math.cos(a) * r1, ky + Math.sin(a) * r1);
          g.stroke();
          if (v % 25 === 0) {
            g.font = `600 13px ${font('mono')}`;
            g.fillText(String(v), kx + Math.cos(a) * (r1 + 13), ky + Math.sin(a) * (r1 + 13) + 4);
          }
        }
        g.font = `700 17px ${font('mono')}`;
        g.fillText('MINIMUM FIT', kx, ky + KNOB.r * PX * 1.12 + 40);
        // Fader slots and scales.
        for (const f of FADERS) {
          const x = fx(f.x);
          const top = fy(FADER_LEN / 2);
          const bottom = fy(-FADER_LEN / 2);
          g.fillStyle = '#16181d';
          g.beginPath();
          g.roundRect(x - 5, top, 10, bottom - top, 5);
          g.fill();
          g.fillStyle = ink;
          for (let t = 0; t <= 10; t++) {
            const y = top + ((bottom - top) * t) / 10;
            g.fillRect(x + 14, y - 0.75, t % 5 === 0 ? 14 : 8, 1.5);
          }
          g.font = `700 15px ${font('mono')}`;
          g.fillText(f.label, x, bottom + 26);
          g.font = `600 12px ${font('mono')}`;
          g.fillText(String(f.max), x + 40, top + 4);
          g.fillText(String(f.min), x + 40, bottom + 4);
        }
        // Digest selector positions.
        const sx = fx(SELECTOR.x);
        const sy = fy(SELECTOR.y);
        g.font = `700 14px ${font('mono')}`;
        ['OFF', 'TELEGRAM', 'EMAIL'].forEach((label, i) => {
          const a = DIGEST_ANGLE[i]! - Math.PI / 2;
          g.fillText(label, sx + Math.cos(a) * 92, sy + Math.sin(a) * 92 + 5);
        });
        g.font = `700 17px ${font('mono')}`;
        g.fillText('DIGEST', sx, sy + 98);
        // Source lamp labels.
        const lamps = lampList(s);
        g.font = `700 12px ${font('mono')}`;
        lamps.forEach((l, i) => {
          const { x, y } = lampAt(i);
          g.fillText(l.name.toUpperCase().slice(0, 12), fx(x), fy(y) + 30);
        });
        g.font = `700 17px ${font('mono')}`;
        g.fillText('SOURCES', fx(0.86), fy(0.36));
        // Engraved profile strip along the front edge.
        g.textAlign = 'left';
        g.font = `600 15px ${font('mono')}`;
        const visa = s ? { visit: 'VISIT VISA', resident: 'RESIDENT', needs_sponsorship: 'NEEDS SPONSOR' }[s.visa] : 'NOT SET';
        const cities = s?.cities.length ? s.cities.join(', ').toUpperCase() : 'ANY CITY';
        g.fillText(`VISA  ${visa}   ·   CITIES  ${cities}`.slice(0, 90), 26, h - 20);
        // Screws in the corners.
        for (const [x, y] of [[16, 16], [1008, 16], [16, h - 16], [1008, h - 16]] as const) {
          g.fillStyle = '#8c9099';
          g.beginPath();
          g.arc(x, y, 6, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#4a4e56';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(x - 4, y);
          g.lineTo(x + 4, y);
          g.stroke();
        }
      }),
    [s],
  );
}

type Lamp = { name: string; state: 'on' | 'fault' | 'off' };
function lampList(s: RoomSettings | null): Lamp[] {
  if (!s) return [];
  const list: Lamp[] = [{ name: 'Gmail', state: s.gmail ? 'on' : 'off' }];
  for (const src of s.sources.slice(0, 5)) list.push({ name: src.name, state: !src.enabled ? 'off' : src.ok ? 'on' : 'fault' });
  return list;
}
const lampAt = (i: number) => ({ x: 0.72 + (i % 3) * 0.16, y: 0.2 - Math.floor(i / 3) * 0.2 });

/** A control that lights up under the pointer and opens its Settings field when clicked. */
function Control({ field, children, position }: { field: string; children: (hover: boolean) => ReactNode; position: [number, number, number] }) {
  const [hover, setHover] = useState(false);
  useCursor(hover);
  const press = useRef(false);
  return (
    <group
      position={position}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
      onPointerDown={(e) => {
        e.stopPropagation();
        press.current = true;
      }}
      onPointerUp={() => {
        if (press.current) focusField(field);
        press.current = false;
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {children(hover)}
    </group>
  );
}

/** A small amber LED readout, with the unlit "88" segments faintly behind, like the real thing. */
function useReadout(text: string, width = 3) {
  return useMemo(
    () =>
      canvasTexture(width * 44 + 24, 76, (g, font) => {
        g.fillStyle = '#120c08';
        g.fillRect(0, 0, width * 44 + 24, 76);
        g.font = `700 58px ${font('mono')}`;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillStyle = 'rgba(255,154,60,0.10)';
        g.fillText('8'.repeat(width), width * 44 + 12, 40);
        g.fillStyle = LED;
        g.fillText(text.slice(-width), width * 44 + 12, 40);
      }),
    [text, width],
  );
}

function Readout({ text, width = 3, position, size = 0.055 }: { text: string; width?: number; position: [number, number, number]; size?: number }) {
  const tex = useReadout(text, width);
  const w = ((width * 44 + 24) / 76) * size;
  return (
    <mesh position={position}>
      <planeGeometry args={[w, size]} />
      <meshBasicMaterial map={tex} toneMapped={false} color={[1.4, 1.4, 1.4]} />
    </mesh>
  );
}

function Knob({ value }: { value: number | null }) {
  const ref = useRef<THREE.Group>(null);
  const target = value == null ? -135 : -135 + (Math.min(100, Math.max(0, value)) / 100) * 270;
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const want = (-target * Math.PI) / 180;
    g.rotation.y += (want - g.rotation.y) * Math.min(1, dt * 5);
  });
  return (
    <Control field="minscore" position={[KNOB.x, 0, -KNOB.y]}>
      {(hover) => (
        <>
          <group ref={ref} rotation-y={Math.PI * 0.75}>
            {/* Knurled skirt, cap and a white pointer line. */}
            <mesh position={[0, 0.03, 0]} castShadow>
              <cylinderGeometry args={[KNOB.r, KNOB.r * 1.04, 0.06, 48]} />
              <meshStandardMaterial color="#1c1e23" metalness={0.5} roughness={0.35} />
            </mesh>
            {Array.from({ length: 36 }, (_, i) => (
              <mesh key={i} position={[Math.cos((i / 36) * Math.PI * 2) * KNOB.r * 1.01, 0.03, Math.sin((i / 36) * Math.PI * 2) * KNOB.r * 1.01]} rotation-y={-(i / 36) * Math.PI * 2}>
                <boxGeometry args={[0.006, 0.05, 0.012]} />
                <meshStandardMaterial color="#2a2d33" metalness={0.5} roughness={0.4} />
              </mesh>
            ))}
            <mesh position={[0, 0.075, 0]} castShadow>
              <cylinderGeometry args={[KNOB.r * 0.78, KNOB.r * 0.86, 0.035, 48]} />
              <meshStandardMaterial color="#c9ccd2" metalness={0.95} roughness={0.22} emissive={hover ? '#ff8a3d' : '#000000'} emissiveIntensity={hover ? 0.25 : 0} />
            </mesh>
            <mesh position={[0, 0.094, -KNOB.r * 0.5]}>
              <boxGeometry args={[0.012, 0.004, KNOB.r * 0.6]} />
              <meshBasicMaterial color="#ffffff" toneMapped={false} />
            </mesh>
          </group>
          <Readout text={value == null ? '--' : String(value)} position={[0, 0.003, -KNOB.r - 0.12]} />
        </>
      )}
    </Control>
  );
}

function Fader({ f, value }: { f: (typeof FADERS)[number]; value: number | null }) {
  const ref = useRef<THREE.Group>(null);
  const t = value == null ? 0 : (Math.min(f.max, Math.max(f.min, value)) - f.min) / (f.max - f.min);
  useFrame((_, dt) => {
    const m = ref.current;
    if (m) m.position.z += (FADER_LEN / 2 - t * FADER_LEN - m.position.z) * Math.min(1, dt * 6);
  });
  return (
    <Control field={f.key} position={[f.x, 0, 0]}>
      {(hover) => (
        <>
          <group ref={ref} position={[0, 0.03, FADER_LEN / 2]}>
            <RoundedBox args={[0.11, 0.05, 0.06]} radius={0.01} smoothness={2} castShadow>
              <meshStandardMaterial color={hover ? '#ff8a3d' : '#2a2d33'} metalness={0.3} roughness={0.4} />
            </RoundedBox>
            <mesh position={[0, 0.026, 0]}>
              <boxGeometry args={[0.1, 0.002, 0.006]} />
              <meshBasicMaterial color="#ffffff" toneMapped={false} />
            </mesh>
          </group>
          <Readout text={value == null ? '--' : String(value)} position={[0, 0.003, -FADER_LEN / 2 - 0.07]} />
        </>
      )}
    </Control>
  );
}

function Selector({ value }: { value: RoomSettings['digest'] | null }) {
  const i = value ? DIGEST.indexOf(value) : 0;
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = ref.current;
    if (g) g.rotation.y += (-DIGEST_ANGLE[i]! - g.rotation.y) * Math.min(1, dt * 5);
  });
  return (
    <Control field="channel" position={[SELECTOR.x, 0, -SELECTOR.y]}>
      {(hover) => (
        <group ref={ref}>
          <mesh position={[0, 0.02, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.08, 0.04, 32]} />
            <meshStandardMaterial color="#1c1e23" metalness={0.4} roughness={0.4} />
          </mesh>
          {/* Chicken-head pointer. */}
          <mesh position={[0, 0.05, -0.04]} castShadow>
            <boxGeometry args={[0.035, 0.04, 0.16]} />
            <meshStandardMaterial color={hover ? '#ff8a3d' : '#2a2d33'} metalness={0.3} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0.071, -0.09]}>
            <boxGeometry args={[0.008, 0.002, 0.05]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        </group>
      )}
    </Control>
  );
}

function Lamps({ s }: { s: RoomSettings | null }) {
  const lamps = lampList(s);
  return (
    <>
      {lamps.map((l, i) => {
        const { x, y } = lampAt(i);
        const colour = l.state === 'on' ? new THREE.Color('#5cff8a').multiplyScalar(2.4) : l.state === 'fault' ? new THREE.Color('#ffb02e').multiplyScalar(2.4) : new THREE.Color('#2a1d1d');
        return (
          <group key={i} position={[x, 0, -y]}>
            <mesh position={[0, 0.006, 0]}>
              <cylinderGeometry args={[0.032, 0.032, 0.012, 24]} />
              <meshStandardMaterial color="#8c9099" metalness={0.9} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.018, 0]}>
              <sphereGeometry args={[0.022, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshBasicMaterial color={colour} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/** The screen on the back panel: when the next run is, and the time in Dubai now. */
function Screen({ c }: { c: Palette }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);
  const time = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit', hour12: false });
  const tex = useMemo(
    () =>
      canvasTexture(900, 300, (g, font) => {
        g.fillStyle = '#07090d';
        g.fillRect(0, 0, 900, 300);
        g.textBaseline = 'middle';
        g.font = `700 28px ${font('mono')}`;
        g.fillStyle = '#8b93a8';
        g.fillText('DUBAI NOW', 50, 70);
        g.fillText('NEXT RUN, ABOUT', 500, 70); // the daily workflow is scheduled for 04:13 UTC
        g.font = `700 120px ${font('mono')}`;
        g.fillStyle = 'rgba(255,154,60,0.10)';
        g.fillText('88:88', 40, 180);
        g.fillText('88:88', 490, 180);
        g.fillStyle = LED;
        g.fillText(time, 40, 180);
        g.fillText('08:13', 490, 180);
        g.font = `600 22px ${font('mono')}`;
        g.fillStyle = '#8b93a8';
        g.fillText('CLICK A CONTROL TO CHANGE IT IN THE FORM', 50, 265);
      }),
    [time],
  );
  return (
    <group position={[0, 1.72, -0.5]} rotation-x={-0.08}>
      <RoundedBox args={[1.7, 0.66, 0.08]} radius={0.025} smoothness={3} castShadow>
        <meshStandardMaterial color="#1a1c21" metalness={0.6} roughness={0.35} />
      </RoundedBox>
      <mesh position={[0, 0, 0.041]}>
        <planeGeometry args={[1.58, 0.527]} />
        <meshBasicMaterial map={tex} toneMapped={false} color={c.night ? [1.25, 1.25, 1.25] : [1, 1, 1]} />
      </mesh>
      {/* Stem down to the console. */}
      <mesh position={[0, -0.42, -0.02]}>
        <boxGeometry args={[0.08, 0.3, 0.05]} />
        <meshStandardMaterial color="#1a1c21" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

export function SettingsConsole({ c, settings }: { c: Palette; settings: RoomSettings | null }) {
  const face = useFaceplate(settings);
  const values = { fu: settings?.followUpDays ?? null, cap: settings?.aiPerDay ?? null };
  return (
    <>
      {/* Cabinet. */}
      <RoundedBox args={[W + 0.12, 0.95, 0.9]} radius={0.04} smoothness={3} position={[0, 0.475, -0.05]} castShadow receiveShadow>
        <meshStandardMaterial color="#2b2f36" metalness={0.55} roughness={0.42} />
      </RoundedBox>
      {/* Kick plate in shadow. */}
      <mesh position={[0, 0.05, 0.41]}>
        <boxGeometry args={[W, 0.1, 0.02]} />
        <meshStandardMaterial color="#111317" roughness={0.8} />
      </mesh>
      {/* The sloped faceplate and everything mounted on it. */}
      <group position={[0, 1.16, 0.0]} rotation-x={-TILT}>
        <RoundedBox args={[W + 0.1, 0.05, D + 0.08]} radius={0.02} smoothness={3} castShadow receiveShadow>
          <meshStandardMaterial color="#3a3e46" metalness={0.6} roughness={0.4} />
        </RoundedBox>
        <mesh position={[0, 0.026, 0]} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[W, D]} />
          <meshStandardMaterial map={face} metalness={0.75} roughness={0.38} envMapIntensity={1.3} />
        </mesh>
        <group position={[0, 0.026, 0]}>
          <Knob value={settings?.minScore ?? null} />
          {FADERS.map((f) => (
            <Fader key={f.key} f={f} value={values[f.key as 'fu' | 'cap']} />
          ))}
          <Selector value={settings?.digest ?? null} />
          <Lamps s={settings} />
        </group>
      </group>
      <Screen c={c} />
    </>
  );
}
