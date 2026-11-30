import { ContactShadows, Environment, Lightformer, MeshReflectorMaterial, PerformanceMonitor, PerspectiveCamera, useCursor, useProgress } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { RoomData } from '../../lib/room-data';
import type { Theme } from '../../lib/theme';
import { Skyline } from '../landing/Skyline';
import { Halo } from '../three/Halo';
import { labelTexture } from '../three/util';
import { InsightsMap } from './InsightsMap';
import { JobsDepartures } from './JobsDepartures';
import { OutreachLaptop } from './OutreachLaptop';
import { PipelineCrates } from './PipelineCrates';
import { SettingsConsole } from './SettingsConsole';
import { ROOM_Z, STATION_Z, usePalette, type Actions, type Palette } from './shared';
import { STATIONS } from './stations';
import { TodayMailbox } from './TodayMailbox';

/*
 * The Morning Room: one long room with a window over Dubai, and a station for every page.
 * Navigating dollies the camera to that page's station (framed right of centre, so the page's
 * panel on the left never covers it). Click a station to go there. The light follows the
 * Night/Morning theme, which itself follows the time in Dubai.
 */

function Shell({ c }: { c: Palette }) {
  return (
    <>
      {/* Sky and the city through the window */}
      <mesh position={[0, 6, -34]}>
        <planeGeometry args={[160, 60]} />
        <meshBasicMaterial color={c.sky} toneMapped={false} fog={false} />
      </mesh>
      {c.night ? <Halo position={[10, 10, -33]} size={8} color="#ffe7b8" opacity={0.35} /> : <Halo position={[-6, 9, -33]} size={26} color="#ffd59a" opacity={0.7} />}
      <group position={[0, -0.6, -16]} scale={[1.6, 1.3, 1]}>
        <Skyline colors={c.city} lit={c.night} />
      </group>
      {/* Floor, wall below and above the window, mullions, end walls */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 1.5]} receiveShadow>
        <planeGeometry args={[40, 10]} />
        <MeshReflectorMaterial
          color={c.floor}
          roughness={0.85}
          metalness={0}
          blur={[400, 120]}
          resolution={512}
          mixBlur={1}
          mixStrength={c.night ? 1.2 : 0.6}
          mirror={0}
          depthScale={0.6}
          minDepthThreshold={0.6}
          maxDepthThreshold={1.2}
        />
      </mesh>
      <mesh position={[0, 0.45, ROOM_Z]}>
        <boxGeometry args={[40, 0.9, 0.2]} />
        <meshStandardMaterial color={c.wall} roughness={0.8} />
      </mesh>
      <mesh position={[0, 5.4, ROOM_Z]}>
        <boxGeometry args={[40, 1.4, 0.2]} />
        <meshStandardMaterial color={c.wall} roughness={0.8} />
      </mesh>
      {Array.from({ length: 11 }, (_, i) => (
        <mesh key={i} position={[-17.5 + i * 3.5, 2.8, ROOM_Z]}>
          <boxGeometry args={[0.12, 4, 0.16]} />
          <meshStandardMaterial color={c.line} roughness={0.6} />
        </mesh>
      ))}
      {[-17.6, 17.6].map((x) => (
        <mesh key={x} position={[x, 3, 1]}>
          <boxGeometry args={[0.3, 6, 9]} />
          <meshStandardMaterial color={c.wall} roughness={0.8} />
        </mesh>
      ))}
    </>
  );
}

/* ---------- Stations ---------- */

function Station({ index, active, onSelect, children, c }: { index: number; active: boolean; onSelect: (i: number) => void; children: ReactNode; c: Palette }) {
  const [hover, setHover] = useState(false);
  const g = useRef<THREE.Group>(null);
  // Whether this was already the station you're at when the press began. Clicking something on it
  // (an envelope, a folder) can move you to another page before the click lands; without this the
  // station would read that click as "take me here" and send you straight back.
  const wasActive = useRef(active);
  useCursor(hover && !active);
  useLayoutEffect(() => {
    g.current?.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  });
  const label = useMemo(
    () => labelTexture([{ text: STATIONS[index]!.place, size: 26, weight: 700, color: c.night ? '#f2ede4' : '#1f2638', font: 'display' }], 300, 46),
    [index, c.night],
  );
  useFrame((_, dt) => {
    if (g.current) g.current.position.y += ((hover && !active ? 0.06 : 0) - g.current.position.y) * Math.min(1, dt * 8);
  });
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHover(true);
  };
  return (
    <group
      position={[STATIONS[index]!.x, 0, STATION_Z]}
      onPointerOver={over}
      onPointerOut={() => setHover(false)}
      onPointerDown={() => (wasActive.current = active)}
      onClick={(e) => {
        e.stopPropagation();
        if (!active && !wasActive.current) onSelect(index);
      }}
    >
      <group ref={g}>{children}</group>
      <mesh position={[0, 3.05, 0]}>
        <planeGeometry args={[1.8, 0.28]} />
        <meshBasicMaterial map={label} transparent opacity={active || hover ? 1 : 0.45} toneMapped={false} />
      </mesh>
      {active && (
        <>
          {/* A warm pendant over the station you're at: the room's one bright spot at night. */}
          <pointLight position={[0, 3.2, 0.8]} color="#ffd6a3" intensity={c.night ? 22 : 5} distance={8} decay={1.5} />
          <Halo position={[0, 1.1, -0.2]} size={4.5} color={c.action} opacity={c.night ? 0.22 : 0.12} />
        </>
      )}
    </group>
  );
}

/** Per station: camera height, distance and the height it looks at. Table stations are seen from
 *  above so what's on them reads; the wall and the console are seen more head-on. */
const VIEWS: Array<{ y: number; z: number; look: number }> = [
  { y: 3.3, z: 4.6, look: 0.9 }, // desk, with the letter box at the back
  { y: 2.3, z: 6.0, look: 1.95 }, // departures board, seen nearly head-on
  { y: 3.0, z: 5.4, look: 0.7 }, // crates: wider than a table, so stand further back
  { y: 2.7, z: 3.9, look: 1.0 }, // laptop: close enough to read the screen
  { y: 3.5, z: 4.6, look: 0.9 }, // map table, from above so the country reads
  { y: 2.9, z: 4.5, look: 1.25 }, // console and its screen
];

/** Where the free space beside the page panel starts, in canvas pixels (0 when there's no panel). */
function usePanelEdge() {
  const edge = useRef(0);
  useEffect(() => {
    const panel = document.querySelector('.app-panel');
    const read = () => (edge.current = panel ? panel.getBoundingClientRect().right + 16 : 0);
    read();
    const ro = new ResizeObserver(read);
    if (panel) ro.observe(panel);
    window.addEventListener('resize', read);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', read);
    };
  }, []);
  return edge;
}

/** Dolly along the room to the active station, with a slight lift mid-flight and pointer parallax.
 *  The camera faces the station square-on; the picture is then shifted (a view offset, like a
 *  shift lens) so the station sits in the middle of the space beside the page panel. */
function Dolly({ station }: { station: number }) {
  const edge = usePanelEdge();
  const size = useThree((st) => st.size);
  const shift = useRef(NaN);
  const look = useMemo(() => new THREE.Vector3(STATIONS[station]!.x, VIEWS[station]!.look, STATION_Z), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ camera, pointer }, dt) => {
    const v = VIEWS[station]!;
    const tx = STATIONS[station]!.x;
    const k = Math.min(1, dt * 2.2);
    const gap = Math.abs(tx - camera.position.x);
    camera.position.x += (tx + pointer.x * 0.3 - camera.position.x) * k;
    camera.position.y += (v.y + Math.min(1.2, gap * 0.12) + pointer.y * 0.15 - camera.position.y) * k;
    camera.position.z += (v.z - camera.position.z) * k;
    look.x += (tx - look.x) * k;
    look.y += (v.look - look.y) * k;
    look.z = STATION_Z;
    camera.lookAt(look);
    const s = Math.round((Math.min(edge.current, size.width * 0.6) + size.width) / 2 - size.width / 2);
    if (s !== shift.current && camera instanceof THREE.PerspectiveCamera) {
      shift.current = s;
      camera.setViewOffset(size.width, size.height, -s, 0, size.width, size.height);
    }
  });
  return null;
}

export type { Actions as RoomActions };

export default function RoomScene({ station, theme, data, act, onSelect, className }: { station: number; theme: Theme; data: RoomData; act: Actions; onSelect: (i: number) => void; className?: string }) {
  const [quality, setQuality] = useState<'high' | 'low'>('high');
  return (
    <div className={className}>
      <Canvas
        aria-hidden="true"
        eventSource={document.getElementById('root')!}
        eventPrefix="client"
        shadows="soft"
        dpr={quality === 'high' ? [1, 1.75] : 1}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      >
        <PerformanceMonitor onDecline={() => setQuality('low')} onIncline={() => setQuality('high')} />
        <Room station={station} theme={theme} data={data} act={act} onSelect={onSelect} quality={quality} />
      </Canvas>
      <RoomLoader />
    </div>
  );
}

/** While the room's models and textures arrive: an envelope in the corner with the letter rising
 *  out of it as they load, and the real percentage. It goes once loading stops, not at "100%",
 *  which the loading manager can report early or never. */
function RoomLoader() {
  const { active, progress } = useProgress();
  const [shown, setShown] = useState(true);
  useEffect(() => {
    if (active) {
      setShown(true);
      return;
    }
    const t = window.setTimeout(() => setShown(false), 500);
    return () => window.clearTimeout(t);
  }, [active]);
  const p = Math.round(progress);
  const rise = 13 - (p / 100) * 11; // the letter's top edge: hidden in the envelope at 0, out at 100
  return (
    <div className={shown ? 'room-loader' : 'room-loader is-done'} role="status" aria-live="polite" aria-hidden={!shown}>
      <svg width="34" height="28" viewBox="0 0 34 28" aria-hidden="true">
        <rect x="7" y={rise} width="20" height="14" rx="1.5" fill="#f3eee4" />
        <path d={`M10 ${rise + 4}h14M10 ${rise + 7}h10`} stroke="#c9bfae" strokeWidth="1.4" />
        <rect x="2" y="13" width="30" height="14" rx="2.5" fill="#e8742c" />
        <path d="M2.5 14.5 17 23l14.5-8.5" fill="none" stroke="#b4531a" strokeWidth="1.6" />
      </svg>
      <span className="shimmer-text">Bringing in your post</span>
      <span className="tabular">{p}%</span>
    </div>
  );
}

/** The room's light: a soft studio environment for reflections, one key light through the window
 *  that follows you along the room (so its shadow map stays sharp), and very little fill. */
function Lighting({ c, station }: { c: Palette; station: number }) {
  const key = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, dt) => {
    const l = key.current;
    if (!l) return;
    const x = STATIONS[station]!.x;
    const k = Math.min(1, dt * 2.2);
    target.position.x += (x - target.position.x) * k;
    target.position.z = STATION_Z;
    l.position.set(target.position.x - 3, 7, ROOM_Z - 2.5);
    target.updateMatrixWorld();
  });
  return (
    <>
      <ambientLight intensity={c.night ? 0.12 : 0.18} />
      <hemisphereLight args={[c.night ? '#2a3557' : '#fff3e0', c.night ? '#0d1220' : '#d8c3a6', c.night ? 0.25 : 0.3]} />
      <primitive object={target} />
      <directionalLight
        ref={key}
        target={target}
        castShadow
        intensity={c.night ? 0.9 : 1.7}
        color={c.night ? '#9fb3ff' : '#ffe1b5'}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-camera-near={1}
        shadow-camera-far={20}
      />
      {/* Built from light panels, not an image file: a window strip, a ceiling panel and a warm bounce. */}
      <Environment resolution={256} frames={1} environmentIntensity={c.night ? 0.35 : 0.45}>
        <Lightformer form="rect" intensity={c.night ? 1.5 : 4} color={c.night ? '#8fa6ff' : '#fff1dc'} position={[0, 3, -8]} scale={[30, 4, 1]} />
        <Lightformer form="rect" intensity={c.night ? 0.8 : 2} color="#ffffff" position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[20, 6, 1]} />
        <Lightformer form="ring" intensity={c.night ? 3 : 1.5} color="#ffb877" position={[4, 2, 6]} scale={3} />
      </Environment>
    </>
  );
}

function Room({ station, theme, data, act, onSelect, quality }: { station: number; theme: Theme; data: RoomData; act: Actions; onSelect: (i: number) => void; quality: 'high' | 'low' }) {
  const c = usePalette(theme);
  const start = STATIONS[station]!.x;
  const bodies = [
    <TodayMailbox key="desk" c={c} active={station === 0} cards={data.desk} act={act} />,
    <JobsDepartures key="wall" c={c} cards={data.wall} active={station === 1} act={act} />,
    <PipelineCrates key="board" c={c} apps={data.board} act={act} active={station === 2} />,
    <OutreachLaptop key="outbox" c={c} active={station === 3} notes={data.outbox} sent={data.sent} replied={data.replied} />,
    <InsightsMap key="map" c={c} cities={data.cities} />,
    <SettingsConsole key="panel" c={c} settings={data.settings} />,
  ];
  return (
    <>
      <PerspectiveCamera makeDefault position={[start, VIEWS[station]!.y, VIEWS[station]!.z]} fov={42} />
      <fog attach="fog" args={[c.sky, 14, 40]} />
      <Lighting c={c} station={station} />
      <Dolly station={station} />
      <Shell c={c} />
      {bodies.map((body, i) => (
        <Station key={i} index={i} active={i === station} onSelect={onSelect} c={c}>
          <Suspense fallback={null}>{body}</Suspense>
        </Station>
      ))}
      {/* Soft contact shadow under whatever you're standing at. */}
      <ContactShadows position={[STATIONS[station]!.x, 0.005, STATION_Z]} scale={7} blur={2.4} far={2.5} opacity={c.night ? 0.7 : 0.45} resolution={512} />
      {quality === 'high' && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={0.6} intensity={c.night ? 2.2 : 1.6} distanceFalloff={1} halfRes />
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={c.night ? 0.9 : 0.4} />
          {/* 7 = ACES_FILMIC, the renderer's default before the composer took over; keeps the palette's saturation. */}
          <ToneMapping mode={7} />
          <Vignette offset={0.3} darkness={c.night ? 0.55 : 0.3} />
          <SMAA />
        </EffectComposer>
      )}
    </>
  );
}
