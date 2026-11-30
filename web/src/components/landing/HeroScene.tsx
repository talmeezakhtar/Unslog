import { PerspectiveCamera, View } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { Halo } from '../three/Halo';
import { random, tokenColors } from '../three/util';

/*
 * The hero: Dubai at 03:00. A low-poly skyline with lit windows, and tonight's job postings
 * drifting down out of the dark into a glowing inbox. Postings lean toward the cursor; click
 * one and it stops so you can read it (the page shows the card, see Landing.tsx).
 */

const POSTINGS = 34;
const BUILDINGS = 46;

type Building = { x: number; z: number; w: number; d: number; h: number };

function useSkyline() {
  return useMemo(() => {
    const rnd = random(21);
    const list: Building[] = [];
    for (let i = 0; i < BUILDINGS; i++) {
      const x = -13 + (i / BUILDINGS) * 26 + (rnd() - 0.5) * 0.6;
      const near = Math.abs(x) < 6;
      list.push({ x, z: -4 - rnd() * 4, w: 0.5 + rnd() * 0.8, d: 0.5 + rnd() * 0.8, h: (near ? 1.4 : 0.8) + rnd() * (near ? 3.2 : 2) });
    }
    // One supertall, tapered in three steps: Dubai's skyline has one obvious peak.
    list.push({ x: -2.6, z: -5, w: 0.7, d: 0.7, h: 5.2 }, { x: -2.6, z: -5, w: 0.45, d: 0.45, h: 6.8 }, { x: -2.6, z: -5, w: 0.2, d: 0.2, h: 8.4 });
    return list;
  }, []);
}

export function Skyline({ colors }: { colors: ReturnType<typeof useColors> }) {
  const buildings = useSkyline();
  const towers = useRef<THREE.InstancedMesh>(null);
  const windows = useRef<THREE.InstancedMesh>(null);

  const windowSpots = useMemo(() => {
    const rnd = random(5);
    const spots: Array<{ x: number; y: number; z: number; phase: number; lit: boolean }> = [];
    for (const b of buildings) {
      const cols = Math.max(1, Math.floor(b.w / 0.22));
      const rows = Math.floor(b.h / 0.3);
      for (let r = 1; r < rows; r++)
        for (let c = 0; c < cols; c++)
          if (rnd() < 0.42) spots.push({ x: b.x - b.w / 2 + 0.14 + c * 0.22, y: r * 0.3, z: b.z + b.d / 2 + 0.005, phase: rnd() * 40, lit: rnd() < 0.8 });
    }
    return spots;
  }, [buildings]);

  const ready = useRef(false);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useFrame(({ clock }) => {
    if (!towers.current || !windows.current) return;
    if (!ready.current) {
      buildings.forEach((b, i) => {
        m.makeScale(b.w, b.h, b.d).setPosition(b.x, b.h / 2, b.z);
        towers.current!.setMatrixAt(i, m);
      });
      towers.current.instanceMatrix.needsUpdate = true;
      windowSpots.forEach((w, i) => {
        m.makeScale(0.1, 0.13, 1).setPosition(w.x, w.y, w.z);
        windows.current!.setMatrixAt(i, m);
      });
      windows.current.instanceMatrix.needsUpdate = true;
      ready.current = true;
    }
    // A few windows switch on and off slowly, like a city that isn't quite asleep.
    const t = clock.elapsedTime;
    windowSpots.forEach((w, i) => {
      const on = w.lit !== Math.sin(t * 0.15 + w.phase) > 0.97;
      color.copy(on ? colors.window : colors.windowOff);
      windows.current!.setColorAt(i, color);
    });
    if (windows.current.instanceColor) windows.current.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={towers} args={[undefined, undefined, buildings.length]}>
        <boxGeometry />
        <meshStandardMaterial color={colors.tower} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={windows} args={[undefined, undefined, windowSpots.length]}>
        <planeGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  );
}

function Postings({ colors, onPick }: { colors: ReturnType<typeof useColors>; onPick: (index: number, x: number, y: number) => void }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const state = useMemo(() => {
    const rnd = random(13);
    return Array.from({ length: POSTINGS }, () => ({
      t: rnd(), // 0 = top of the sky, 1 = in the inbox
      speed: 0.035 + rnd() * 0.03,
      x: (rnd() - 0.5) * 10,
      z: -1 + rnd() * 3,
      spin: (rnd() - 0.5) * 2,
      pos: new THREE.Vector3(),
      held: 0,
    }));
  }, []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const s = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const pointer = useMemo(() => new THREE.Vector3(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), -1), []);

  useFrame(({ raycaster, pointer: p, camera }, dt) => {
    if (!mesh.current) return;
    raycaster.setFromCamera(p, camera);
    const hasPointer = raycaster.ray.intersectPlane(plane, pointer) !== null;
    state.forEach((c, i) => {
      if (c.held > 0) c.held -= dt;
      else c.t += c.speed * Math.min(dt, 0.05);
      if (c.t > 1) {
        c.t = 0;
        c.x = (Math.random() - 0.5) * 10;
      }
      // Fall from the sky in a lazy S, then funnel into the inbox at the bottom centre.
      const fall = c.t;
      const funnel = Math.max(0, (fall - 0.55) / 0.45);
      const x = c.x * (1 - funnel * funnel) + Math.sin(fall * 6 + i) * 0.4 * (1 - funnel);
      const y = 8.5 - fall * 8.2;
      c.pos.set(x, y, c.z * (1 - funnel) + 1.8 * funnel);
      if (hasPointer && c.held <= 0) {
        const dx = pointer.x - c.pos.x;
        const dy = pointer.y - c.pos.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 6) {
          const pull = (1 - d2 / 6) * 0.6;
          c.pos.x += dx * pull;
          c.pos.y += dy * pull;
        }
      }
      e.set(0.3 + Math.sin(fall * 5 + i) * 0.4, c.spin * fall * 3, Math.sin(fall * 4 + i) * 0.5 * (1 - funnel));
      q.setFromEuler(e);
      s.setScalar(c.held > 0 ? 1.6 : 1 - funnel * 0.5);
      m.compose(c.pos, q, s);
      mesh.current!.setMatrixAt(i, m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  const pick = (ev: ThreeEvent<MouseEvent>) => {
    ev.stopPropagation();
    if (ev.instanceId === undefined) return;
    state[ev.instanceId]!.held = 3.5;
    onPick(ev.instanceId, ev.nativeEvent.clientX, ev.nativeEvent.clientY);
  };

  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, POSTINGS]}
      onClick={pick}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <boxGeometry args={[0.62, 0.4, 0.02]} />
      <meshStandardMaterial color={colors.card} emissive={colors.cardGlow} emissiveIntensity={0.35} roughness={0.4} />
    </instancedMesh>
  );
}

function Inbox({ colors }: { colors: ReturnType<typeof useColors> }) {
  const glow = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (glow.current) (glow.current.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(clock.elapsedTime * 1.6) * 0.12;
  });
  return (
    <group position={[0, 0.25, 1.8]}>
      <mesh>
        <boxGeometry args={[2.2, 0.16, 1.2]} />
        <meshStandardMaterial color={colors.tower} roughness={0.5} />
      </mesh>
      <mesh ref={glow} position={[0, 0.09, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[1.9, 0.95]} />
        <meshBasicMaterial color={colors.action} transparent toneMapped={false} />
      </mesh>
      <pointLight color={colors.action} intensity={6} distance={6} position={[0, 0.8, 0.2]} />
      <Halo position={[0, 0.3, 0.1]} size={4.2} color={colors.action} opacity={0.55} />
    </group>
  );
}

export function Stars() {
  const geo = useMemo(() => {
    const rnd = random(3);
    const pts = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) pts.set([(rnd() - 0.5) * 40, 2 + rnd() * 14, -12 - rnd() * 6], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    return g;
  }, []);
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.05} color="#ffffff" transparent opacity={0.7} sizeAttenuation />
    </points>
  );
}

export function useColors() {
  return useMemo(
    () => ({
      ...tokenColors({ tower: '--surface', ground: '--surface-sunken', card: '--ink', action: '--action', cardGlow: '--action' }, 'night'),
      window: new THREE.Color('#ffc97a'),
      windowOff: new THREE.Color('#1b2236'),
    }),
    [],
  );
}

/** On wide screens the scene sits right of centre so the headline on the left stays clear. */
function Shift({ children }: { children: ReactNode }) {
  const width = useThree((s) => s.size.width);
  return <group position-x={width > 900 ? 3.4 : 0}>{children}</group>;
}

function Rig() {
  useFrame(({ camera, pointer }) => {
    camera.position.x += (pointer.x * 0.6 - camera.position.x) * 0.04;
    camera.position.y += (2.2 + pointer.y * 0.3 - camera.position.y) * 0.04;
    camera.lookAt(0, 2.4, 0);
  });
  return null;
}

export default function HeroScene({ className, onPick }: { className?: string; onPick: (index: number, x: number, y: number) => void }) {
  const colors = useColors();
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[0, 2.2, 10]} fov={45} />
      <fog attach="fog" args={[colors.ground, 9, 22]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={[-4, 6, 4]} intensity={0.6} color="#9fb3ff" />
      <Rig />
      <Stars />
      <mesh position={[9.5, 8.4, -16]}>
        <sphereGeometry args={[0.9, 32, 32]} />
        <meshBasicMaterial color="#fff4dc" toneMapped={false} fog={false} />
      </mesh>
      <Halo position={[9.5, 8.4, -16.2]} size={7} color="#ffe7b8" opacity={0.35} />
      <mesh rotation-x={-Math.PI / 2} position-y={0}>
        <planeGeometry args={[60, 30]} />
        <meshStandardMaterial color={colors.ground} roughness={1} />
      </mesh>
      <Shift>
        <Skyline colors={colors} />
        {/* Warm haze where the city lights meet the sky. */}
        <Halo position={[0, 1.2, -7]} size={22} color={colors.action} opacity={0.22} />
        <Halo position={[-2.6, 8.6, -4.9]} size={0.9} color="#ff5a4a" opacity={0.9} />
        <Postings colors={colors} onPick={onPick} />
        <Inbox colors={colors} />
      </Shift>
    </View>
  );
}
