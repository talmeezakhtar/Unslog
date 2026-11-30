import { PerspectiveCamera, View } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import type { RoomApp, RoomCard, RoomData } from '../../lib/room-data';
import type { Theme } from '../../lib/theme';
import type { ApplicationStatus } from '../../lib/types';
import { Skyline } from '../landing/HeroScene';
import { OUTLINE, project } from '../landing/MapScene';
import { Halo } from '../three/Halo';
import { labelTexture, random, tokenColors, tokenCss } from '../three/util';
import { STATIONS } from './stations';

/*
 * The Morning Room: one long room with a window over Dubai, and a station for every page.
 * Navigating dollies the camera to that page's station (framed right of centre, so the page's
 * panel on the left never covers it). Click a station to go there. The light follows the
 * Night/Morning theme, which itself follows the time in Dubai.
 */

const ROOM_Z = -3.4; // back wall (the window)
const STATION_Z = -0.8;

function usePalette(theme: Theme) {
  return useMemo(() => {
    const t = tokenColors(
      { wall: '--surface', floor: '--surface-sunken', line: '--line-strong', ink: '--ink', muted: '--ink-muted', action: '--action', attention: '--attention', paper: '--surface', good: '--good' },
      theme,
    );
    const night = theme === 'night';
    return {
      ...t,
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
type Palette = ReturnType<typeof usePalette>;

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
        <Skyline colors={c.city as never} />
      </group>
      {/* Floor, wall below and above the window, mullions, end walls */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 1.5]}>
        <planeGeometry args={[40, 10]} />
        <meshStandardMaterial color={c.floor} roughness={0.9} />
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

function Table({ c, w = 2.8, d = 1.3, h = 0.9 }: { c: Palette; w?: number; d?: number; h?: number }) {
  return (
    <>
      <mesh position={[0, h, 0]}>
        <boxGeometry args={[w, 0.08, d]} />
        <meshStandardMaterial color={c.wood} roughness={0.6} />
      </mesh>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (w / 2 - 0.12), h / 2, sz * (d / 2 - 0.12)]}>
            <boxGeometry args={[0.07, h, 0.07]} />
            <meshStandardMaterial color={c.line} />
          </mesh>
        )),
      )}
    </>
  );
}

type Actions = {
  open: (jobId: string) => void;
  save: (card: RoomCard) => void;
  dismiss: (card: RoomCard) => void;
  move: (app: RoomApp, status: ApplicationStatus) => void;
};

/** A real job printed as a little card: title, company and city, with its fit score. */
function useCardTexture(card: { title: string; company: string; city?: string; score?: number | null }, theme: Theme) {
  return useMemo(() => {
    const ink = tokenCss('--ink', 'morning');
    const muted = tokenCss('--ink-muted', 'morning');
    const score = card.score != null ? `  ·  fit ${card.score}` : '';
    return labelTexture(
      [
        { text: card.title, size: 24, weight: 700, color: ink, font: 'display' },
        { text: `${card.company}${card.city ? ` · ${card.city}` : ''}${score}`, size: 17, weight: 500, color: muted },
      ],
      340,
      92,
      theme === 'night' ? '#efe7da' : '#fffaf2',
    );
  }, [card.title, card.company, card.city, card.score, theme]);
}

const deskPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.96);

/** One card on the desk: click to open the job; drag it right off the desk to save it to your
 *  pipeline, left to dismiss it. Anything shorter snaps back. */
function DeskCard({ card, slot, count, c, theme, act, active }: { card: RoomCard; slot: number; count: number; c: Palette; theme: Theme; act: Actions; active: boolean }) {
  const tex = useCardTexture(card, theme);
  const ref = useRef<THREE.Group>(null);
  const drag = useRef<{ x0: number; moved: boolean } | null>(null);
  const [dx, setDx] = useState(0);
  const hit = useMemo(() => new THREE.Vector3(), []);
  // Rows, best match furthest back, like the Today list read top to bottom.
  const homeZ = -0.82 + slot * 0.42;

  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = Math.min(1, dt * 10);
    g.position.x += (dx - g.position.x) * k;
    g.position.z += (homeZ - g.position.z) * k;
    g.position.y += ((drag.current ? 0.25 : 0) - g.position.y) * k;
    g.rotation.y += (-dx * 0.2 - g.rotation.y) * k;
  });

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (!active) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    e.ray.intersectPlane(deskPlane, hit);
    drag.current = { x0: hit.x, moved: false };
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current || !e.ray.intersectPlane(deskPlane, hit)) return;
    const d = hit.x - drag.current.x0;
    if (Math.abs(d) > 0.05) drag.current.moved = true;
    setDx(d);
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    (e.target as Element).releasePointerCapture(e.pointerId);
    const moved = drag.current.moved;
    drag.current = null;
    if (!moved) return act.open(card.jobId);
    if (dx > 0.9) act.save(card);
    else if (dx < -0.9) act.dismiss(card);
    setDx(0);
  };

  return (
    <group ref={ref} position={[0, 0, homeZ]}>
      <mesh
        position={[0, 0.96 + slot * 0.004, 0]}
        rotation-x={-Math.PI / 2}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerOver={() => active && (document.body.style.cursor = 'grab')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <planeGeometry args={[1.42, 0.38]} />
        <meshStandardMaterial map={tex} roughness={0.7} emissive={dx > 0.9 ? c.good : dx < -0.9 ? c.attention : c.paper} emissiveIntensity={Math.abs(dx) > 0.9 ? 0.45 : 0} />
      </mesh>
    </group>
  );
}

/** Today: your real shortlist fanned out on the desk under a warm lamp. */
function Desk({ c, active, theme, cards, act }: { c: Palette; active: boolean; theme: Theme; cards: RoomCard[]; act: Actions }) {
  const empty = useMemo(
    () => labelTexture([{ text: 'Desk clear. New matches land here each morning.', size: 20, weight: 600, color: c.night ? '#f2ede4' : '#1f2638' }], 460, 40),
    [c.night],
  );
  const shown = cards.slice(0, 5);
  return (
    <>
      <Table c={c} w={3} d={2.3} />
      {shown.map((card, i) => (
        <DeskCard key={card.matchId} card={card} slot={i} count={shown.length} c={c} theme={theme} act={act} active={active} />
      ))}
      {shown.length === 0 && (
        <mesh position={[0, 0.97, 0.1]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[2.3, 0.2]} />
          <meshBasicMaterial map={empty} transparent toneMapped={false} />
        </mesh>
      )}
      {active && shown.length > 0 && <DeskHint c={c} />}
      {/* Lamp */}
      <group position={[1.25, 0.94, -0.85]}>
        <mesh position={[0, 0.4, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.8]} />
          <meshStandardMaterial color={c.line} />
        </mesh>
        <mesh position={[-0.12, 0.8, 0]} rotation-z={0.5}>
          <coneGeometry args={[0.18, 0.24, 24, 1, true]} />
          <meshStandardMaterial color={c.action} side={THREE.DoubleSide} />
        </mesh>
        <pointLight position={[-0.2, 0.65, 0.1]} color="#ffb877" intensity={c.night ? 4 : 1.2} distance={3.5} />
        {c.night && <Halo position={[-0.2, 0.62, 0.1]} size={1.1} color="#ffb877" opacity={0.6} />}
      </group>
    </>
  );
}

function DeskHint({ c }: { c: Palette }) {
  const tex = useMemo(
    () => labelTexture([{ text: '← drag to dismiss · save →', size: 18, weight: 600, color: c.night ? '#c9c2b6' : '#5a6075', font: 'mono' }], 300, 34),
    [c.night],
  );
  return (
    <mesh position={[0, 0.965, 1.05]} rotation-x={-Math.PI / 2}>
      <planeGeometry args={[1.5, 0.17]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} />
    </mesh>
  );
}

function Pin({ card, i, c, theme, act, tilt }: { card: RoomCard; i: number; c: Palette; theme: Theme; act: Actions; tilt: number }) {
  const tex = useCardTexture(card, theme);
  const [hover, setHover] = useState(false);
  return (
    <group position={[-1.02 + (i % 3) * 1.02, 2.65 - Math.floor(i / 3) * 0.68, 0.05 + (hover ? 0.06 : 0)]} rotation-z={hover ? 0 : tilt}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          act.open(card.jobId);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = '';
        }}
        scale={hover ? 1.08 : 1}
      >
        <planeGeometry args={[0.92, 0.27]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.12, 0.02]}>
        <sphereGeometry args={[0.03, 12, 12]} />
        <meshStandardMaterial color={(card.score ?? 0) >= 80 ? c.action : c.attention} />
      </mesh>
    </group>
  );
}

/** Jobs: the newest jobs in your feed, pinned to a cork wall. Click one to open it. */
function Wall({ c, theme, cards, act }: { c: Palette; theme: Theme; cards: RoomCard[]; act: Actions }) {
  const tilts = useMemo(() => {
    const rnd = random(4);
    return Array.from({ length: 9 }, () => (rnd() - 0.5) * 0.12);
  }, []);
  return (
    <group position={[0, 0, -0.6]}>
      <mesh position={[0, 1.95, 0]}>
        <boxGeometry args={[3.2, 2.2, 0.08]} />
        <meshStandardMaterial color={c.cork} roughness={1} />
      </mesh>
      {cards.slice(0, 9).map((card, i) => (
        <Pin key={card.matchId} card={card} i={i} c={c} theme={theme} act={act} tilt={tilts[i]!} />
      ))}
      {[-1.4, 1.4].map((x) => (
        <mesh key={x} position={[x, 0.42, 0]}>
          <boxGeometry args={[0.07, 0.84, 0.07]} />
          <meshStandardMaterial color={c.line} />
        </mesh>
      ))}
    </group>
  );
}

const LANES: Array<{ label: string; status: ApplicationStatus; holds: ApplicationStatus[] }> = [
  { label: 'Saved', status: 'saved', holds: ['saved'] },
  { label: 'Applied', status: 'applied', holds: ['applied', 'follow_up_due'] },
  { label: 'Interview', status: 'interview', holds: ['interview'] },
  { label: 'Offer', status: 'offer', holds: ['offer'] },
];
const LANE_W = 0.78;
const laneX = (i: number) => -1.17 + i * LANE_W;
const boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.95);

/** One application on the board: drag it to another lane to change its stage. */
function BoardCard({ app, lane, slot, c, act, active, station }: { app: RoomApp; lane: number; slot: number; c: Palette; act: Actions; active: boolean; station: THREE.Vector3 }) {
  const ref = useRef<THREE.Group>(null);
  const [drag, setDrag] = useState(false);
  const target = useMemo(() => new THREE.Vector3(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const tex = useMemo(
    () => labelTexture([{ text: app.title, size: 22, weight: 700, color: '#1f2638', font: 'display' }, { text: app.company, size: 16, weight: 500, color: '#5a6075' }], 300, 80, app.status === 'follow_up_due' ? '#dfe8ff' : '#fffaf2'),
    [app.title, app.company, app.status],
  );
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (!drag) target.set(laneX(lane), 0.99, -0.42 + slot * 0.3);
    g.position.lerp(target, Math.min(1, dt * 12));
  });
  return (
    <group
      ref={ref}
      position={[laneX(lane), 0.99, -0.42 + slot * 0.3]}
      onPointerDown={(e) => {
        if (!active) return;
        e.stopPropagation();
        (e.target as Element).setPointerCapture(e.pointerId);
        setDrag(true);
      }}
      onPointerMove={(e) => {
        if (!drag || !e.ray.intersectPlane(boardPlane, hit)) return;
        target.set(hit.x - station.x, 1.15, hit.z - station.z);
      }}
      onPointerUp={(e) => {
        if (!drag) return;
        (e.target as Element).releasePointerCapture(e.pointerId);
        setDrag(false);
        let to = 0;
        LANES.forEach((_, i) => Math.abs(target.x - laneX(i)) < Math.abs(target.x - laneX(to)) && (to = i));
        if (!LANES[to]!.holds.includes(app.status)) act.move(app, LANES[to]!.status);
      }}
      onPointerOver={() => active && (document.body.style.cursor = 'grab')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <mesh>
        <boxGeometry args={[0.66, 0.03, 0.26]} />
        <meshStandardMaterial color={app.status === 'follow_up_due' ? c.attention : c.paper} emissive={app.status === 'follow_up_due' ? c.attention : c.paper} emissiveIntensity={app.status === 'follow_up_due' ? 0.5 : 0.03} />
      </mesh>
      <mesh position={[0, 0.017, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.64, 0.24]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Pipeline: your real applications in four lanes; ones due a follow-up glow blue. */
function Board({ c, apps, act, active, theme }: { c: Palette; apps: RoomApp[]; act: Actions; active: boolean; theme: Theme }) {
  const station = useMemo(() => new THREE.Vector3(STATIONS[2]!.x, 0, STATION_Z), []);
  const labels = useMemo(
    () => LANES.map((l) => labelTexture([{ text: `${l.label.toUpperCase()} · ${apps.filter((a) => l.holds.includes(a.status)).length}`, size: 22, weight: 700, color: theme === 'night' ? '#c9c2b6' : '#5a6075', font: 'mono' }], 260, 36)),
    [apps, theme],
  );
  return (
    <>
      <Table c={c} w={3.3} d={1.6} />
      {LANES.map((l, i) => {
        const inLane = apps.filter((a) => l.holds.includes(a.status));
        return (
          <group key={l.label}>
            <mesh position={[laneX(i), 0.955, 0]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.72, 1.4]} />
              <meshStandardMaterial color={i === 3 ? c.action : c.floor} transparent opacity={i === 3 ? 0.35 : 1} />
            </mesh>
            <mesh position={[laneX(i), 0.96, -0.66]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.7, 0.1]} />
              <meshBasicMaterial map={labels[i]} transparent toneMapped={false} />
            </mesh>
            {inLane.slice(0, 4).map((app, k) => (
              <BoardCard key={app.jobId} app={app} lane={i} slot={k} c={c} act={act} active={active} station={station} />
            ))}
          </group>
        );
      })}
    </>
  );
}

/** Outreach: one envelope per message you've sent; replies are orange. */
function Outbox({ c, sent, replied }: { c: Palette; sent: number; replied: number }) {
  const n = Math.min(sent, 10);
  return (
    <>
      <Table c={c} w={2.4} d={1.2} />
      <mesh position={[0, 1.02, 0]}>
        <boxGeometry args={[1.3, 0.12, 0.85]} />
        <meshStandardMaterial color={c.line} roughness={0.5} />
      </mesh>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} position={[(i % 2) * 0.05 - 0.02, 1.1 + i * 0.022, (i % 3) * 0.03]} rotation-y={(i - n / 2) * 0.04}>
          <boxGeometry args={[1.05, 0.018, 0.65]} />
          <meshStandardMaterial color={i < replied ? c.action : c.paper} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[0.9, 1.75, 0.2]} rotation={[0.3, -0.6, 0.2]}>
        <coneGeometry args={[0.12, 0.4, 3]} />
        <meshStandardMaterial color={c.paper} flatShading />
      </mesh>
    </>
  );
}

const CITY_AT: Record<string, [number, number]> = {
  Dubai: [55.27, 25.2],
  'Abu Dhabi': [54.37, 24.45],
  Sharjah: [55.42, 25.33],
  Ajman: [55.5, 25.4],
  'Al Ain': [55.76, 24.21],
  'Ras Al Khaimah': [55.95, 25.79],
  Fujairah: [56.33, 25.12],
  'Umm Al Quwain': [55.55, 25.56],
};

/** Insights: a small UAE on a round table, a column per city sized by the jobs in your feed. */
function MapTable({ c, cities }: { c: Palette; cities: RoomData['cities'] }) {
  const geo = useMemo(() => {
    const shape = new THREE.Shape(OUTLINE.map(([lon, lat]) => {
      const [x, z] = project(lon, lat);
      return new THREE.Vector2(x, -z);
    }));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.scale(0.3, 0.3, 0.3);
    return g;
  }, []);
  const placed = cities.filter((x) => CITY_AT[x.city]);
  const max = Math.max(1, ...placed.map((x) => x.jobs));
  return (
    <>
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[1.05, 1.05, 0.08, 48]} />
        <meshStandardMaterial color={c.wood} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.08, 0.12, 0.9, 16]} />
        <meshStandardMaterial color={c.line} />
      </mesh>
      <group position={[-0.1, 0.95, 0]}>
        <mesh geometry={geo}>
          <meshStandardMaterial color={c.paper} roughness={0.9} />
        </mesh>
        {placed.map(({ city, jobs }, i) => {
          const [lon, lat] = CITY_AT[city]!;
          const [x, z] = project(lon, lat);
          const h = 0.08 + (jobs / max) * 0.7;
          return (
            <mesh key={city} position={[x * 0.3, 0.04 + h / 2, z * 0.3]}>
              <cylinderGeometry args={[0.04, 0.04, h, 16]} />
              <meshStandardMaterial color={i === 0 ? c.action : c.muted} emissive={i === 0 ? c.action : c.muted} emissiveIntensity={i === 0 ? 0.4 : 0} />
            </mesh>
          );
        })}
      </group>
    </>
  );
}

/** Settings: a console of dials and switches. */
function ControlPanel({ c }: { c: Palette }) {
  const dials = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    dials.current?.children.forEach((d, i) => (d.rotation.y = Math.sin(clock.elapsedTime * 0.4 + i) * 0.6));
  });
  return (
    <>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[2.4, 1.1, 0.9]} />
        <meshStandardMaterial color={c.line} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.18, 0.08]} rotation-x={-0.5}>
        <boxGeometry args={[2.3, 0.05, 0.9]} />
        <meshStandardMaterial color={c.wall} roughness={0.4} />
      </mesh>
      <group ref={dials} position={[0, 1.27, 0.12]} rotation-x={-0.5}>
        {[-0.7, -0.2, 0.3].map((x) => (
          <mesh key={x} position={[x, 0, 0]}>
            <cylinderGeometry args={[0.16, 0.18, 0.08, 32]} />
            <meshStandardMaterial color={c.action} roughness={0.3} />
          </mesh>
        ))}
      </group>
      {[0.75, 0.95].map((x, i) => (
        <mesh key={x} position={[x, 1.26, 0.1 + i * 0.05]} rotation-x={-0.5}>
          <boxGeometry args={[0.08, 0.06, 0.2]} />
          <meshStandardMaterial color={i === 0 ? c.good : c.attention} emissive={i === 0 ? c.good : c.attention} emissiveIntensity={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 1.75, -0.38]}>
        <boxGeometry args={[1.6, 0.8, 0.06]} />
        <meshStandardMaterial color={c.night ? '#10182a' : '#2a3148'} emissive={c.attention} emissiveIntensity={0.25} />
      </mesh>
    </>
  );
}

function Station({ index, active, onSelect, children, c }: { index: number; active: boolean; onSelect: (i: number) => void; children: ReactNode; c: Palette }) {
  const [hover, setHover] = useState(false);
  const g = useRef<THREE.Group>(null);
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
    if (!active) document.body.style.cursor = 'pointer';
  };
  return (
    <group
      position={[STATIONS[index]!.x, 0, STATION_Z]}
      onPointerOver={over}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = '';
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!active) onSelect(index);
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
  { y: 3.7, z: 4.2, look: 0.7 }, // desk
  { y: 2.3, z: 5.0, look: 1.8 }, // wall
  { y: 3.3, z: 3.7, look: 0.6 }, // board
  { y: 3.3, z: 4.4, look: 0.9 }, // outbox
  { y: 3.9, z: 5.2, look: 0.9 }, // map table
  { y: 3.4, z: 5.4, look: 1.1 }, // control panel
];

/** Dolly along the room to the active station, with a slight lift mid-flight and pointer parallax. */
function Dolly({ station }: { station: number }) {
  const look = useMemo(() => new THREE.Vector3(STATIONS[station]!.x - 2.1, VIEWS[station]!.look, -1), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame(({ camera, pointer }, dt) => {
    const v = VIEWS[station]!;
    const tx = STATIONS[station]!.x - 2.1;
    const k = Math.min(1, dt * 2.2);
    const gap = Math.abs(tx - camera.position.x);
    camera.position.x += (tx + pointer.x * 0.3 - camera.position.x) * k;
    camera.position.y += (v.y + Math.min(1.2, gap * 0.12) + pointer.y * 0.15 - camera.position.y) * k;
    camera.position.z += (v.z - camera.position.z) * k;
    look.x += (tx - look.x) * k;
    look.y += (v.look - look.y) * k;
    look.z = STATION_Z;
    camera.lookAt(look);
  });
  return null;
}

export type { Actions as RoomActions };

export default function RoomScene({ station, theme, data, act, onSelect, className }: { station: number; theme: Theme; data: RoomData; act: Actions; onSelect: (i: number) => void; className?: string }) {
  const c = usePalette(theme);
  const start = STATIONS[station]!.x - 2.1;
  const bodies = [
    <Desk key="desk" c={c} active={station === 0} theme={theme} cards={data.desk} act={act} />,
    <Wall key="wall" c={c} theme={theme} cards={data.wall} act={act} />,
    <Board key="board" c={c} apps={data.board} act={act} active={station === 2} theme={theme} />,
    <Outbox key="outbox" c={c} sent={data.sent} replied={data.replied} />,
    <MapTable key="map" c={c} cities={data.cities} />,
    <ControlPanel key="panel" c={c} />,
  ];
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[start, VIEWS[station]!.y, VIEWS[station]!.z]} fov={42} />
      <fog attach="fog" args={[c.sky, 14, 40]} />
      <ambientLight intensity={c.night ? 0.95 : 1.4} />
      <directionalLight position={[-6, 9, -12]} intensity={c.night ? 0.25 : 1.6} color={c.night ? '#9fb3ff' : '#ffe1b5'} />
      <hemisphereLight args={[c.night ? '#2a3557' : '#fff3e0', c.night ? '#0d1220' : '#d8c3a6', c.night ? 0.4 : 0.8]} />
      <Dolly station={station} />
      <Shell c={c} />
      {bodies.map((body, i) => (
        <Station key={i} index={i} active={i === station} onSelect={onSelect} c={c}>
          {body}
        </Station>
      ))}
    </View>
  );
}
