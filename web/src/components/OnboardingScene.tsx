import { PerspectiveCamera, View } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { Skyline, Stars, useColors } from './landing/HeroScene';
import { Halo } from './three/Halo';

/*
 * Onboarding's backdrop: the same city, and the sun comes up as the profile fills in.
 * progress 0 = 03:00 (night sky, stars), 1 = 08:00 (warm morning sky, sun clear of the towers).
 */

const NIGHT = new THREE.Color('#0d1220');
const DAWN = new THREE.Color('#6b3a5c');
const SUNRISE = new THREE.Color('#f08a4b');
const MORNING = new THREE.Color('#f6d9b0');

function skyAt(p: number, out: THREE.Color) {
  if (p < 0.4) return out.copy(NIGHT).lerp(DAWN, p / 0.4);
  if (p < 0.75) return out.copy(DAWN).lerp(SUNRISE, (p - 0.4) / 0.35);
  return out.copy(SUNRISE).lerp(MORNING, (p - 0.75) / 0.25);
}

function Sky({ progress, ground }: { progress: RefObject<number>; ground: THREE.Color }) {
  const sky = useRef<THREE.Mesh>(null);
  const floor = useRef<THREE.Mesh>(null);
  const warm = useMemo(() => new THREE.Color('#3a2630'), []);
  const sun = useRef<THREE.Group>(null);
  const stars = useRef<THREE.Group>(null);
  const shown = useRef(0);
  const c = useMemo(() => new THREE.Color(), []);
  const width = useThree((s) => s.size.width);

  useFrame((_, dt) => {
    // Ease toward the target so each finished step feels like the sun lifting, not jumping.
    shown.current += ((progress.current ?? 0) - shown.current) * Math.min(1, dt * 2.5);
    const p = shown.current;
    if (sky.current) (sky.current.material as THREE.MeshBasicMaterial).color.copy(skyAt(p, c));
    if (sun.current) sun.current.position.y = -1.6 + p * 6.2;
    if (stars.current) stars.current.visible = p < 0.55;
    // The ground catches the dawn too, so the city doesn't sit on a black void at sunrise.
    if (floor.current) (floor.current.material as THREE.MeshStandardMaterial).color.copy(ground).lerp(warm, p);
  });

  return (
    <>
      <mesh ref={sky} position={[0, 4, -24]}>
        <planeGeometry args={[120, 60]} />
        <meshBasicMaterial toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={floor} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[60, 30]} />
        <meshStandardMaterial roughness={1} />
      </mesh>
      <group ref={stars}>
        <Stars />
      </group>
      <group ref={sun} position={[width > 900 ? 4.5 : 0, -1.6, -18]}>
        <mesh>
          <sphereGeometry args={[1.6, 48, 48]} />
          <meshBasicMaterial color="#ffd38a" toneMapped={false} fog={false} />
        </mesh>
        <Halo position={[0, 0, -0.2]} size={11} color="#ffb067" opacity={0.55} />
      </group>
    </>
  );
}

/** The skyline, shifted right on wide screens so the form on the left stays clear. (useThree only
 *  works inside the View, so this lives in its own component.) */
function Town({ colors }: { colors: ReturnType<typeof useColors> }) {
  const width = useThree((s) => s.size.width);
  return (
    <group position-x={width > 900 ? 3 : 0}>
      <Skyline colors={colors} />
    </group>
  );
}

export default function OnboardingScene({ progress, className }: { progress: RefObject<number>; className?: string }) {
  const colors = useColors();
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[0, 2.4, 11]} fov={45} onUpdate={(cam) => cam.lookAt(0, 2.6, 0)} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 5, 4]} intensity={0.7} color="#ffd9b0" />
      <Sky progress={progress} ground={colors.ground} />
      <Town colors={colors} />
    </View>
  );
}
