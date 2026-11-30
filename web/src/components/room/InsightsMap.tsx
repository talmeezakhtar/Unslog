import { useCursor } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { RoomData } from '../../lib/room-data';
import { OUTLINE, project } from '../landing/MapScene';
import { canvasTexture } from './shared';
import type { Palette } from './shared';

/*
 * Insights: a round walnut table with a dark glass top, and the UAE laid on it in sand-coloured
 * relief, the Hajar mountains raised along the east. Each city in your feed stands as a beam of
 * light, its height the number of jobs there. Hover a beam to read it.
 */

const TABLE_H = 0.9;
const TOP_R = 1.4;
const SCALE = 0.27;
const LAND_H = 0.05;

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

// The Hajar range, north to south, as [lon, lat, height].
const RIDGE: Array<[number, number, number]> = [
  [56.08, 25.85, 0.16], [56.12, 25.6, 0.2], [56.1, 25.38, 0.22], [56.15, 25.2, 0.18], [56.05, 25.0, 0.17],
  [55.98, 24.82, 0.13], [55.92, 24.6, 0.12], [55.85, 24.42, 0.1], [56.22, 25.42, 0.12], [56.25, 24.98, 0.1],
];

/** Map coordinates on the table, centred on the country. */
function useProjection() {
  return useMemo(() => {
    const pts = OUTLINE.map(([lon, lat]) => project(lon, lat));
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    return (lon: number, lat: number): [number, number] => {
      const [x, z] = project(lon, lat);
      return [(x - cx) * SCALE, (z - cz) * SCALE];
    };
  }, []);
}

function Land({ c }: { c: Palette }) {
  const at = useProjection();
  const geo = useMemo(() => {
    const shape = new THREE.Shape(OUTLINE.map(([lon, lat]) => {
      const [x, z] = at(lon, lat);
      return new THREE.Vector2(x, -z);
    }));
    const g = new THREE.ExtrudeGeometry(shape, { depth: LAND_H, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3 });
    g.rotateX(-Math.PI / 2);
    return g;
  }, [at]);
  // Dunes: a faint ripple printed on the sand.
  const sand = useMemo(
    () =>
      canvasTexture(512, 512, (g) => {
        g.fillStyle = '#c9a777';
        g.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 900; i++) {
          const x = (i * 97) % 512;
          const y = (i * 61) % 512;
          g.fillStyle = i % 2 ? 'rgba(255,240,210,0.08)' : 'rgba(120,80,40,0.08)';
          g.beginPath();
          g.ellipse(x, y, 18, 4, 0.5, 0, Math.PI * 2);
          g.fill();
        }
      }),
    [],
  );
  useMemo(() => {
    sand.wrapS = sand.wrapT = THREE.RepeatWrapping;
    sand.repeat.set(3, 3);
  }, [sand]);
  return (
    <group>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshStandardMaterial map={sand} color={c.night ? '#b59466' : '#e2c493'} roughness={0.92} />
      </mesh>
      {RIDGE.map(([lon, lat, h], i) => {
        const [x, z] = at(lon, lat);
        return (
          <mesh key={i} position={[x, LAND_H + 0.01, z]} rotation-y={i * 0.7} scale={[1, h / 0.2, 1.4]} castShadow receiveShadow>
            <coneGeometry args={[0.075, 0.2, 7, 1]} />
            <meshStandardMaterial color={c.night ? '#7a5d3c' : '#a87f52'} roughness={0.95} flatShading />
          </mesh>
        );
      })}
    </group>
  );
}

function Beam({ city, jobs, max, rank, c }: { city: string; jobs: number; max: number; rank: number; c: Palette }) {
  const at = useProjection();
  const [lon, lat] = CITY_AT[city]!;
  const [x, z] = at(lon, lat);
  const h = 0.08 + (jobs / max) * 0.75;
  const [hover, setHover] = useState(false);
  useCursor(hover);
  const beam = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const m = beam.current?.material as THREE.MeshBasicMaterial | undefined;
    if (m) m.opacity = 0.55 + Math.sin(clock.elapsedTime * 1.6 + rank) * 0.08 + (hover ? 0.25 : 0);
  });
  const label = useMemo(
    () =>
      canvasTexture(360, 96, (g, font) => {
        g.fillStyle = 'rgba(13,18,32,0.82)';
        g.beginPath();
        g.roundRect(0, 0, 360, 96, 20);
        g.fill();
        g.fillStyle = '#f3eee2';
        g.font = `700 40px ${font('display')}`;
        g.fillText(city, 22, 50);
        g.fillStyle = '#ffb547';
        g.font = `700 28px ${font('mono')}`;
        g.fillText(`${jobs} ${jobs === 1 ? 'JOB' : 'JOBS'}`, 22, 84);
      }),
    [city, jobs],
  );
  const lead = rank === 0;
  const colour = lead ? new THREE.Color(c.action).multiplyScalar(2.2) : new THREE.Color('#9fc3ff').multiplyScalar(1.6);
  return (
    <group position={[x, LAND_H, z]}>
      {/* Base ring where the beam meets the land. */}
      <mesh position={[0, 0.004, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.045, 0.075, 32]} />
        <meshBasicMaterial color={colour} toneMapped={false} />
      </mesh>
      <mesh
        ref={beam}
        position={[0, h / 2, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
        }}
        onPointerOut={() => setHover(false)}
      >
        <cylinderGeometry args={[0.032, 0.042, h, 24, 1, true]} />
        <meshBasicMaterial color={colour} transparent opacity={0.6} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, h, 0]}>
        <sphereGeometry args={[0.04, 16, 16]} />
        <meshBasicMaterial color={colour} toneMapped={false} />
      </mesh>
      {/* Readout: always for the busiest city, on hover for the rest. */}
      <sprite position={[0, h + 0.16, 0]} scale={[0.42, 0.112, 1]} visible={hover || lead}>
        <spriteMaterial map={label} transparent depthTest={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

function Grid() {
  const tex = useMemo(
    () =>
      canvasTexture(1024, 1024, (g) => {
        g.clearRect(0, 0, 1024, 1024);
        g.strokeStyle = 'rgba(140,180,255,0.18)';
        g.lineWidth = 1.5;
        for (let i = 0; i <= 1024; i += 64) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i, 1024);
          g.moveTo(0, i);
          g.lineTo(1024, i);
          g.stroke();
        }
        g.strokeStyle = 'rgba(140,180,255,0.35)';
        g.beginPath();
        g.arc(512, 512, 500, 0, Math.PI * 2);
        g.stroke();
      }),
    [],
  );
  return (
    <mesh position={[0, 0.002, 0]} rotation-x={-Math.PI / 2}>
      <circleGeometry args={[TOP_R - 0.06, 64]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

function Plate({ count }: { count: number }) {
  const tex = useMemo(
    () =>
      canvasTexture(640, 80, (g, font) => {
        g.fillStyle = '#2a2016';
        g.font = `700 34px ${font('mono')}`;
        g.textBaseline = 'middle';
        g.fillText(`WHERE YOUR JOBS ARE · ${count} IN YOUR FEED`, 18, 42);
      }),
    [count],
  );
  return (
    <group position={[0, 0.03, TOP_R - 0.12]} rotation-x={-Math.PI / 2 + 0.25}>
      <mesh>
        <planeGeometry args={[1.1, 0.12]} />
        <meshStandardMaterial color="#c79a4a" metalness={0.9} roughness={0.32} envMapIntensity={2} />
      </mesh>
      <mesh position={[0, 0, 0.001]}>
        <planeGeometry args={[1.06, 0.12]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

export function InsightsMap({ c, cities }: { c: Palette; cities: RoomData['cities'] }) {
  const placed = cities.filter((x) => CITY_AT[x.city]);
  const max = Math.max(1, ...placed.map((x) => x.jobs));
  const total = cities.reduce((a, x) => a + x.jobs, 0);
  return (
    <>
      {/* Walnut pedestal table. */}
      <mesh position={[0, TABLE_H - 0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[TOP_R + 0.05, TOP_R, 0.08, 96]} />
        <meshStandardMaterial color={c.night ? '#3b281c' : '#7a5236'} roughness={0.45} />
      </mesh>
      <mesh position={[0, TABLE_H / 2, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.16, TABLE_H - 0.08, 32]} />
        <meshStandardMaterial color={c.night ? '#3b281c' : '#7a5236'} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.55, 0.6, 0.06, 48]} />
        <meshStandardMaterial color={c.night ? '#2c1e15' : '#5e3f2a'} roughness={0.5} />
      </mesh>
      <mesh position={[0, TABLE_H - 0.075, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[TOP_R + 0.02, 0.012, 12, 96]} />
        <meshStandardMaterial color="#c79a4a" metalness={0.9} roughness={0.3} />
      </mesh>
      <group position={[0, TABLE_H, 0]}>
        {/* Dark glass inlay: the sea. */}
        <mesh position={[0, 0.001, 0]} rotation-x={-Math.PI / 2} receiveShadow>
          <circleGeometry args={[TOP_R - 0.05, 96]} />
          <meshPhysicalMaterial color={c.night ? '#0a1424' : '#1d3550'} roughness={0.08} metalness={0.1} clearcoat={1} clearcoatRoughness={0.05} envMapIntensity={1.4} />
        </mesh>
        <Grid />
        <group position={[0, 0.004, -0.05]}>
          <Land c={c} />
          {placed.map(({ city, jobs }, i) => (
            <Beam key={city} city={city} jobs={jobs} max={max} rank={i} c={c} />
          ))}
        </group>
        <Plate count={total} />
      </group>
    </>
  );
}
