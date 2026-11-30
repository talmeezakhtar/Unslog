import { ContactShadows, Environment, Lightformer, PerspectiveCamera, View } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import { LID_CLOSED, SCREEN_PX, useLaptop } from '../room/laptop';
import { canvasTexture, fit } from '../room/shared';
import { clamp01, ease } from '../three/util';

/*
 * The laptop on a desk at 08:00. progress 0..1 across the pinned section:
 *   0.00-0.45  the lid opens and the screen wakes
 *   0.35-1.00  the camera moves in until the screen fills the view
 */

const WIDTH = 1.6;

// Sample morning (sample titles, not live data), matching the hero's examples.
const ROWS: Array<[string, string, number]> = [
  ['Senior Backend Developer', 'Logistics group · Dubai', 88],
  ['Full Stack Engineer', 'Fintech startup · Dubai', 84],
  ['Data Engineer', 'Bank · Abu Dhabi', 81],
  ['iOS Developer', 'Telecom · Dubai', 77],
  ['Platform Engineer', 'Airline group · Dubai', 74],
];

function useMorningScreen() {
  return useMemo(() => {
    const [w, h] = SCREEN_PX;
    return canvasTexture(w, h, (g, font) => {
      g.fillStyle = '#faf7f2';
      g.fillRect(0, 0, w, h);
      // Top bar.
      g.fillStyle = '#e8742c';
      g.beginPath();
      g.roundRect(48, 34, 40, 40, 9);
      g.fill();
      g.fillStyle = '#1f2638';
      g.font = `700 30px ${font('display')}`;
      g.textBaseline = 'middle';
      g.fillText('Unslog', 104, 55);
      g.textAlign = 'right';
      g.font = `600 22px ${font('mono')}`;
      g.fillStyle = '#5a6075';
      g.fillText('08:00 · DUBAI', w - 48, 55);
      g.textAlign = 'left';
      g.fillStyle = '#e6dfd3';
      g.fillRect(0, 96, w, 2);
      // Heading.
      g.textBaseline = 'alphabetic';
      g.fillStyle = '#1f2638';
      g.font = `750 50px ${font('display')}`;
      g.fillText('Good morning. 5 jobs worth your time.', 48, 170);
      g.fillStyle = '#5a6075';
      g.font = `500 24px ${font('body')}`;
      g.fillText('Scored overnight against your profile · a draft ready for each', 48, 210);
      // Shortlist.
      ROWS.forEach(([title, where, score], i) => {
        const y = 240 + i * 104;
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.roundRect(48, y, w - 96, 88, 14);
        g.fill();
        g.strokeStyle = '#e6dfd3';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = score >= 80 ? '#e8742c' : '#f1e6d6';
        g.beginPath();
        g.roundRect(70, y + 20, 64, 48, 10);
        g.fill();
        g.fillStyle = score >= 80 ? '#1b1f2c' : '#5a3a1c';
        g.textAlign = 'center';
        g.font = `700 26px ${font('mono')}`;
        g.fillText(String(score), 102, y + 54);
        g.textAlign = 'left';
        g.fillStyle = '#1f2638';
        g.font = `700 28px ${font('display')}`;
        g.fillText(fit(g, title, 620), 156, y + 40);
        g.fillStyle = '#5a6075';
        g.font = `500 21px ${font('body')}`;
        g.fillText(where, 156, y + 70);
        // Actions.
        g.strokeStyle = '#e8742c';
        g.lineWidth = 2.5;
        g.beginPath();
        g.roundRect(w - 330, y + 24, 104, 40, 20);
        g.stroke();
        g.fillStyle = '#b4531a';
        g.textAlign = 'center';
        g.font = `700 20px ${font('body')}`;
        g.fillText('Save', w - 278, y + 51);
        g.fillStyle = '#2f9e62';
        g.beginPath();
        g.arc(w - 196, y + 44, 6, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#3d4459';
        g.textAlign = 'left';
        g.font = `600 20px ${font('body')}`;
        g.fillText('Draft ready', w - 182, y + 51);
      });
    });
  }, []);
}

const camFrom = new THREE.Vector3(1.1, 3.0, 5.6);
const camTo = new THREE.Vector3(0, 1.42, 1.78);
const lookFrom = new THREE.Vector3(0, 0.25, 0);
const lookTo = new THREE.Vector3(0, 0.6, -0.56);
const cam = new THREE.Vector3();
const look = new THREE.Vector3();

function Laptop({ progress }: { progress: RefObject<number> }) {
  const screen = useMorningScreen();
  const { model, pivot, glass, base } = useLaptop(WIDTH, screen);
  useFrame(({ camera, pointer }) => {
    const p = progress.current ?? 0;
    const open = ease(clamp01(p / 0.45));
    pivot.rotation.x = base + LID_CLOSED * (1 - open);
    // The screen wakes as the lid passes halfway.
    (glass.material as THREE.MeshBasicMaterial).color.setScalar(0.05 + 0.95 * clamp01((open - 0.45) / 0.4));
    const move = ease(clamp01((p - 0.35) / 0.65));
    cam.lerpVectors(camFrom, camTo, move);
    cam.x += pointer.x * 0.12 * (1 - move);
    cam.y += pointer.y * 0.06 * (1 - move);
    look.lerpVectors(lookFrom, lookTo, move);
    camera.position.copy(cam);
    camera.lookAt(look);
  });
  return <primitive object={model} />;
}

function Mug() {
  const geo = useMemo(() => {
    const pts = [
      [0, 0],
      [0.13, 0],
      [0.14, 0.02],
      [0.14, 0.26],
      [0.125, 0.26],
      [0.125, 0.03],
      [0, 0.03],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, 48);
  }, []);
  return (
    <group position={[1.08, 0, 0.42]}>
      <mesh geometry={geo}>
        <meshStandardMaterial color="#e8742c" roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0.15, 0.13, 0]} rotation-y={0}>
        <torusGeometry args={[0.06, 0.016, 12, 32, Math.PI]} />
        <meshStandardMaterial color="#e8742c" roughness={0.35} />
      </mesh>
      {/* Coffee. */}
      <mesh position={[0, 0.22, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.125, 32]} />
        <meshStandardMaterial color="#3a2414" roughness={0.2} />
      </mesh>
    </group>
  );
}

export default function LaptopScene({ progress, className }: { progress: RefObject<number>; className?: string }) {
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={camFrom.toArray()} fov={32} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-3, 5, 2]} intensity={2.2} color="#fff1dc" />
      {/* Morning studio light: a bright window to one side, a soft ceiling, a warm bounce. */}
      <Environment resolution={256} frames={1} environmentIntensity={0.8}>
        <Lightformer form="rect" intensity={4} color="#fff1dc" position={[-5, 3, 1]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={1.5} color="#ffffff" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#ffb877" position={[4, 1, 3]} rotation-y={-Math.PI / 3} scale={[4, 2, 1]} />
      </Environment>
      {/* Oak desk top. */}
      {/* A round oak table, small enough to sit wholly inside the view at the start. */}
      <mesh position={[0, -0.045, -0.15]}>
        <cylinderGeometry args={[1.62, 1.58, 0.08, 96]} />
        <meshStandardMaterial color="#b98a5e" roughness={0.45} />
      </mesh>
      <mesh position={[0, -0.12, -0.15]}>
        <cylinderGeometry args={[1.5, 1.35, 0.07, 96]} />
        <meshStandardMaterial color="#8f6643" roughness={0.6} />
      </mesh>
      <Suspense fallback={null}>
        <Laptop progress={progress} />
      </Suspense>
      <Mug />
      <ContactShadows position={[0, 0.001, 0]} scale={3.6} blur={2.2} far={1.2} opacity={0.45} resolution={512} />
    </View>
  );
}
