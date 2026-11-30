import { PerspectiveCamera, View } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { glowTexture, labelTexture, tokenColors, tokenCss, useNarrowFactor } from '../three/util';
import { CITIES } from './cities';

/*
 * A table-top UAE: the country as a raised slab (a simplified outline, not survey-accurate)
 * with each emirate's city as a column sized by job count. Hover or tap a column to see it in
 * the panel beside the map; the map turns slowly and leans toward the pointer.
 */

// Simplified outline, [longitude, latitude], clockwise from Sila on the western coast.
export const OUTLINE: Array<[number, number]> = [
  [51.58, 24.26], [52.2, 24.05], [52.9, 24.18], [53.6, 24.08], [54.2, 24.28], [54.6, 24.62], [55.05, 25.0],
  [55.4, 25.35], [55.8, 25.66], [56.05, 26.05], [56.12, 25.66], [56.37, 25.6], [56.37, 25.2], [56.33, 24.92],
  [56.0, 24.82], [55.95, 24.55], [55.8, 24.2], [55.55, 23.95], [55.2, 23.1], [55.4, 22.72], [52.6, 22.94],
];
export const project = (lon: number, lat: number) => [(lon - 54.1) * 1.55, -(lat - 24.35) * 1.75] as const;

type Colors = ReturnType<typeof useColors>;
function useColors() {
  return useMemo(() => tokenColors({ land: '--surface', edge: '--line-strong', action: '--action', muted: '--series-1', sea: '--attention-soft', seaDeep: '--attention' }, 'morning'), []);
}

function Land({ colors }: { colors: Colors }) {
  const sea = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (sea.current) (sea.current.material as THREE.MeshBasicMaterial).opacity = 0.34 + Math.sin(clock.elapsedTime * 0.8) * 0.04;
  });
  const geo = useMemo(() => {
    const shape = new THREE.Shape(OUTLINE.map(([lon, lat]) => {
      const [x, z] = project(lon, lat);
      return new THREE.Vector2(x, -z);
    }));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  return (
    <>
      {/* The Gulf and the Gulf of Oman: a soft sea disc under the country. */}
      <mesh ref={sea} rotation-x={-Math.PI / 2} position-y={-0.02}>
        <planeGeometry args={[10, 7.4]} />
        {/* Faded at the edges so the sea never shows the view's square crop. */}
        <meshBasicMaterial color={colors.seaDeep} alphaMap={glowTexture()} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={geo} position-y={-0.06} scale={[1.02, 1, 1.02]}>
        <meshStandardMaterial color={colors.edge} roughness={1} />
      </mesh>
      <mesh geometry={geo}>
        <meshStandardMaterial color={colors.land} roughness={0.95} />
      </mesh>
    </>
  );
}

function Column({ index, active, colors, onHover }: { index: number; active: boolean; colors: Colors; onHover: (i: number) => void }) {
  const city = CITIES[index]!;
  const [x, z] = project(city.lon, city.lat);
  const height = 0.25 + (city.jobs / CITIES[0]!.jobs) * 1.9;
  const ref = useRef<THREE.Mesh>(null);
  const label = useMemo(() => labelTexture([{ text: city.name, size: 28, weight: 700, color: tokenCss('--ink', 'morning'), font: 'display' }], 300, 46), [city.name]);
  const tip = useMemo(
    () =>
      labelTexture(
        [
          { text: city.name, size: 26, weight: 700, color: tokenCss('--action-ink', 'morning'), font: 'display' },
          { text: `${city.jobs} jobs · ${city.skills[0]}`, size: 20, weight: 600, color: tokenCss('--action-ink', 'morning') },
        ],
        260,
        84,
        tokenCss('--action', 'morning'),
      ),
    [city],
  );
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const s = m.scale.y + ((active ? 1.08 : 1) - m.scale.y) * Math.min(1, dt * 10);
    m.scale.set(1, s, 1);
  });
  return (
    <group position={[x, 0.2, z]}>
      <mesh
        ref={ref}
        position-y={height / 2}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(index);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => (document.body.style.cursor = '')}
        onClick={(e) => {
          e.stopPropagation();
          onHover(index);
        }}
      >
        <cylinderGeometry args={[0.16, 0.16, height, 24]} />
        <meshStandardMaterial color={active ? colors.action : colors.muted} emissive={colors.action} emissiveIntensity={active ? 0.35 : 0} />
      </mesh>
      {active ? (
        <mesh position={[0, height + 0.55, 0]} renderOrder={2}>
          <planeGeometry args={[1.6, 0.52]} />
          <meshBasicMaterial map={tip} toneMapped={false} depthTest={false} />
        </mesh>
      ) : (
        <mesh position={[0, height + 0.32, 0]} renderOrder={1}>
          <planeGeometry args={[1.55, 0.24]} />
          <meshBasicMaterial map={label} transparent toneMapped={false} depthTest={false} />
        </mesh>
      )}
    </group>
  );
}

function Turntable({ children }: { children: ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock, pointer }) => {
    if (!g.current) return;
    g.current.rotation.y = Math.sin(clock.elapsedTime * 0.12) * 0.35 + pointer.x * 0.25;
    g.current.rotation.x = pointer.y * -0.08;
  });
  return <group ref={g}>{children}</group>;
}

function Fit() {
  const far = useNarrowFactor(1.25);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(0.4, 7.4 * far, 7.6 * far);
    camera.lookAt(0.4, 0.4, 0.2);
  }, [camera, far]);
  return null;
}

export default function MapScene({ active, onHover, className }: { active: number; onHover: (i: number) => void; className?: string }) {
  const colors = useColors();
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[0.4, 7.4, 7.6]} fov={38} />
      <Fit />
      <ambientLight intensity={1.5} />
      <directionalLight position={[-3, 8, 5]} intensity={1.9} />
      <Turntable>
        <Land colors={colors} />
        {CITIES.map((c, i) => (
          <Column key={c.name} index={i} active={i === active} colors={colors} onHover={onHover} />
        ))}
      </Turntable>
    </View>
  );
}
