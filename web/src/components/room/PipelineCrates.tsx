import { RoundedBox } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { RoomApp } from '../../lib/room-data';
import type { ApplicationStatus } from '../../lib/types';
import { Halo } from '../three/Halo';
import { canvasTexture, fit, useModel, type Actions, type Palette } from './shared';
import { STATIONS } from './stations';

/*
 * Pipeline: four crates on a bench, one per stage, each holding your applications as upright file
 * folders. Pick a folder up and the crate under it lights; let go and it drops in with a little
 * bounce. Folders due a follow-up are blue and glow. A full crate says how many more it holds.
 */

const LANES: Array<{ label: string; status: ApplicationStatus; holds: ApplicationStatus[] }> = [
  { label: 'Saved', status: 'saved', holds: ['saved'] },
  { label: 'Applied', status: 'applied', holds: ['applied', 'follow_up_due'] },
  { label: 'Interview', status: 'interview', holds: ['interview'] },
  { label: 'Offer', status: 'offer', holds: ['offer'] },
];
const PER_CRATE = 4;
const CRATE_H = 0.42;
const BENCH_H = 0.35;
const RIM = BENCH_H + CRATE_H;
const laneX = (i: number) => -1.38 + i * 0.92;
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(RIM + 0.35));

function Crate({ c, lane, count, hot }: { c: Palette; lane: number; count: number; hot: boolean }) {
  // The crate model's long side runs front to back; turn it so it runs along the bench.
  const crate = useModel('/models/crate.glb', { height: CRATE_H });
  const plate = useMemo(() => {
    const extra = Math.max(0, count - PER_CRATE);
    return canvasTexture(400, 110, (g, font) => {
      g.fillStyle = '#2a2016';
      g.font = `700 44px ${font('mono')}`;
      g.textBaseline = 'middle';
      g.fillText(`${LANES[lane]!.label.toUpperCase()} · ${count}`, 24, extra ? 38 : 55);
      if (extra) {
        g.font = `600 30px ${font('mono')}`;
        g.fillText(`+${extra} more inside`, 24, 84);
      }
    });
  }, [lane, count]);
  return (
    <group position={[laneX(lane), BENCH_H, 0]}>
      <group rotation-y={Math.PI / 2}>
        <primitive object={crate} />
      </group>
      {/* Brass name plate on the front. */}
      <group position={[0, 0.29, 0.285]}>
        <RoundedBox args={[0.5, 0.14, 0.012]} radius={0.005} smoothness={2} castShadow>
          <meshStandardMaterial color="#c79a4a" metalness={0.9} roughness={0.32} envMapIntensity={2.2} emissive="#3a2a10" emissiveIntensity={0.6} />
        </RoundedBox>
        <mesh position={[0, 0, 0.0075]}>
          <planeGeometry args={[0.46, 0.126]} />
          <meshBasicMaterial map={plate} transparent toneMapped={false} />
        </mesh>
      </group>
      {/* Lights up while a folder is held over it. */}
      <mesh position={[0, CRATE_H + 0.01, 0]} rotation-x={-Math.PI / 2} visible={hot}>
        <planeGeometry args={[0.84, 0.52]} />
        <meshBasicMaterial color={c.action} transparent opacity={0.35} toneMapped={false} depthWrite={false} />
      </mesh>
      {hot && <Halo position={[0, CRATE_H + 0.15, 0]} size={1.6} color={c.action} opacity={0.35} />}
    </group>
  );
}

function Folder({
  app,
  lane,
  slot,
  c,
  act,
  active,
  station,
  onHover,
}: {
  app: RoomApp;
  lane: number;
  slot: number;
  c: Palette;
  act: Actions;
  active: boolean;
  station: THREE.Vector3;
  onHover: (lane: number | null) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  const [held, setHeld] = useState(false);
  const target = useMemo(() => new THREE.Vector3(), []);
  const velocity = useMemo(() => new THREE.Vector3(), []);
  const pull = useMemo(() => new THREE.Vector3(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const due = app.status === 'follow_up_due';
  // Saved, dismissed or moved items leave the scene while the pointer is still on them.
  useEffect(() => () => void (document.body.style.cursor = ''), []);
  const label = useMemo(
    () =>
      canvasTexture(560, 120, (g, font) => {
        g.fillStyle = due ? '#cfdcf5' : '#e7cf9f';
        g.fillRect(0, 0, 560, 120);
        g.fillStyle = '#1f2638';
        g.font = `700 40px ${font('display')}`;
        g.fillText(fit(g, app.title, 520), 20, 52);
        g.fillStyle = '#4a5068';
        g.font = `500 28px ${font('body')}`;
        g.fillText(fit(g, due ? `${app.company} · follow up` : app.company, 520), 20, 98);
      }),
    [app.title, app.company, due],
  );
  // Back folders stand a little taller so every label shows above the one in front.
  const home = useMemo(() => new THREE.Vector3(laneX(lane), BENCH_H + 0.28 + (PER_CRATE - 1 - slot) * 0.04, -0.17 + slot * 0.11), [lane, slot]);

  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (!held) target.copy(home);
    // A spring with a little overshoot, so a dropped folder lands with some weight.
    const step = Math.min(dt, 1 / 30);
    velocity.addScaledVector(pull.subVectors(target, g.position), 140 * step);
    velocity.multiplyScalar(Math.exp(-11 * step));
    g.position.addScaledVector(velocity, step);
    g.rotation.x += ((held ? 0 : -0.14) - g.rotation.x) * Math.min(1, dt * 10);
  });

  const nearest = (x: number) => {
    let to = 0;
    LANES.forEach((_, i) => Math.abs(x - laneX(i)) < Math.abs(x - laneX(to)) && (to = i));
    return to;
  };

  return (
    <group
      ref={ref}
      position={home}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        if (!active) return;
        e.stopPropagation();
        (e.target as Element).setPointerCapture(e.pointerId);
        setHeld(true);
        document.body.style.cursor = 'grabbing';
      }}
      onPointerMove={(e) => {
        if (!held || !e.ray.intersectPlane(dragPlane, hit)) return;
        target.set(THREE.MathUtils.clamp(hit.x - station.x, -1.9, 1.9), RIM + 0.35, THREE.MathUtils.clamp(hit.z - station.z, -0.35, 0.5));
        onHover(nearest(target.x));
      }}
      onPointerUp={(e) => {
        if (!held) return;
        (e.target as Element).releasePointerCapture(e.pointerId);
        setHeld(false);
        onHover(null);
        document.body.style.cursor = '';
        const to = nearest(target.x);
        if (!LANES[to]!.holds.includes(app.status)) act.move(app, LANES[to]!.status);
      }}
      onClick={(e) => e.stopPropagation()}
      onPointerOver={(e) => {
        e.stopPropagation();
        if (active) document.body.style.cursor = 'grab';
      }}
      onPointerOut={() => !held && (document.body.style.cursor = '')}
    >
      {/* Folder body and its tab. */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.7, 0.48, 0.012]} />
        <meshStandardMaterial
          color={due ? '#8fb0ea' : '#d9b77a'}
          roughness={0.8}
          emissive={due ? c.attention : '#000000'}
          emissiveIntensity={due ? 0.9 : 0}
        />
      </mesh>
      <mesh position={[-0.19, 0.26, 0]} castShadow>
        <boxGeometry args={[0.22, 0.045, 0.012]} />
        <meshStandardMaterial color={due ? '#8fb0ea' : '#d9b77a'} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.15, 0.0065]}>
        <planeGeometry args={[0.66, 0.141]} />
        <meshStandardMaterial map={label} roughness={0.8} />
      </mesh>
    </group>
  );
}

export function PipelineCrates({ c, apps, act, active }: { c: Palette; apps: RoomApp[]; act: Actions; active: boolean }) {
  const station = useMemo(() => new THREE.Vector3(STATIONS[2]!.x, 0, -0.8), []);
  const [hotLane, setHotLane] = useState<number | null>(null);
  return (
    <>
      {/* A low oak bench under the crates. */}
      <RoundedBox args={[3.9, BENCH_H, 0.8]} radius={0.03} smoothness={3} position={[0, BENCH_H / 2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={c.wood} roughness={0.5} />
      </RoundedBox>
      {LANES.map((l, i) => {
        const inLane = apps.filter((a) => l.holds.includes(a.status));
        return (
          <group key={l.label}>
            <Crate c={c} lane={i} count={inLane.length} hot={hotLane === i} />
            {inLane.slice(0, PER_CRATE).map((app, k) => (
              <Folder key={app.jobId} app={app} lane={i} slot={k} c={c} act={act} active={active} station={station} onHover={setHotLane} />
            ))}
          </group>
        );
      })}
    </>
  );
}
