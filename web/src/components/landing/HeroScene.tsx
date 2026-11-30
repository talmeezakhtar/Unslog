import { PerspectiveCamera, useCursor, View } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Suspense, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import * as THREE from 'three';
import { Halo } from '../three/Halo';
import { useModel } from '../room/shared';
import { random, tokenColors } from '../three/util';
import { HERO_SAMPLES } from './heroSamples';
import { Skyline } from './Skyline';

/*
 * The hero: Dubai at 03:00. The skyline (Skyline.tsx), and tonight's job postings drifting down
 * out of the dark as sheets of paper, fluttering, and into your post box: the same red box that
 * stands on the Today desk in the app, where they're waiting at 08:00. Sheets lean toward the
 * cursor; click one and it stops so you can read it (the page shows the card, see Landing.tsx).
 */

const POSTINGS = 34;

export { Skyline } from './Skyline';

// Where the post box stands and where its slot is (scene units, inside Shift).
const BOX_AT = new THREE.Vector3(0, 0, 1.55);
const BOX_H = 1.55;
const SLOT = new THREE.Vector3(0, BOX_H * 0.78, 1.55 + 0.62);
// A sheet lines up just outside the slot, then slides in edge-first until it's wholly inside.
const APPROACH = new THREE.Vector3(SLOT.x, SLOT.y + 0.01, SLOT.z + 0.62);
const INSIDE = new THREE.Vector3(SLOT.x, SLOT.y, SLOT.z - 0.62);
// Into the slot the sheet lies flat, printed side up, long edge along the slot.
const SLOT_TURN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.04, 0, 0));
const INTO_SLOT = 0.68; // sheet scale that fits the 0.52-wide slot

/** One printed sheet per sample posting, side by side in an atlas (3 across, 2 down). */
function usePaperAtlas() {
  return useMemo(() => {
    const W = 512;
    const H = 344;
    const c = document.createElement('canvas');
    c.width = W * 3;
    c.height = H * 2;
    const g = c.getContext('2d')!;
    const font = (role: string) => getComputedStyle(document.documentElement).getPropertyValue(`--font-${role}`) || 'sans-serif';
    const rnd = random(77);
    HERO_SAMPLES.forEach(([title, city, score], i) => {
      const x0 = (i % 3) * W;
      const y0 = Math.floor(i / 3) * H;
      g.save();
      g.translate(x0, y0);
      // Off-white stock with a little fibre and a darker edge, like a real printout.
      g.fillStyle = '#f3eee4';
      g.fillRect(0, 0, W, H);
      for (let k = 0; k < 500; k++) {
        g.fillStyle = rnd() < 0.5 ? 'rgba(120,100,70,0.05)' : 'rgba(255,255,255,0.18)';
        g.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1);
      }
      const edge = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62);
      edge.addColorStop(0, 'rgba(0,0,0,0)');
      edge.addColorStop(1, 'rgba(90,70,40,0.18)');
      g.fillStyle = edge;
      g.fillRect(0, 0, W, H);
      // Header: the source line, like the top of a job-alert email.
      g.fillStyle = '#e8742c';
      g.beginPath();
      g.roundRect(28, 26, 26, 26, 6);
      g.fill();
      g.fillStyle = '#5a6075';
      g.font = `600 17px ${font('mono')}`;
      g.textBaseline = 'middle';
      g.fillText('NEW JOB ALERT · 03:00', 66, 40);
      g.fillStyle = 'rgba(31,38,56,0.15)';
      g.fillRect(28, 68, W - 56, 2);
      // Title, place, score.
      g.textBaseline = 'alphabetic';
      g.fillStyle = '#1f2638';
      g.font = `750 38px ${font('display')}`;
      let t: string = title;
      while (g.measureText(t).width > W - 150 && t.length > 4) t = t.slice(0, -2) + '…';
      g.fillText(t, 28, 122);
      g.fillStyle = '#4a5068';
      g.font = `500 24px ${font('body')}`;
      g.fillText(`${city} · full time`, 28, 158);
      g.fillStyle = score >= 80 ? '#e8742c' : '#efe2cc';
      g.beginPath();
      g.roundRect(W - 104, 90, 76, 56, 12);
      g.fill();
      g.fillStyle = '#1b1f2c';
      g.textAlign = 'center';
      g.font = `700 30px ${font('mono')}`;
      g.fillText(String(score), W - 66, 128);
      g.textAlign = 'left';
      // Body text, greeked.
      g.fillStyle = 'rgba(31,38,56,0.22)';
      for (let l = 0; l < 5; l++) g.fillRect(28, 196 + l * 26, (W - 56) * (l === 4 ? 0.55 : 0.82 + rnd() * 0.18), 9);
      g.restore();
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);
}

/** A sheet of paper that bends as it falls: a soft wave running across it and a gentle curl,
 *  with the front printed and the back plain. Lit like any other surface. */
function usePaperMaterial(atlas: THREE.Texture) {
  return useMemo(() => {
    const uTime = { value: 0 };
    const m = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPhase;\nattribute float aVariant;\nuniform float uTime;')
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          #ifdef USE_MAP
            float col = mod(aVariant, 3.0);
            float row = floor(aVariant / 3.0);
            vMapUv = vec2((col + uv.x) / 3.0, 1.0 - (row + 1.0 - uv.y) / 2.0);
          #endif`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `float ph = aPhase + uTime * 2.6;
          float curl = 0.9 * sin(aPhase * 1.7 + uTime * 0.8);
          float wave = sin(position.x * 9.0 + ph) * 0.03 + sin(position.y * 7.0 + ph * 0.6) * 0.012;
          float bend = wave + curl * position.x * position.x;
          float dx = cos(position.x * 9.0 + ph) * 0.27 + 2.0 * curl * position.x;
          float dy = cos(position.y * 7.0 + ph * 0.6) * 0.084;
          vec3 objectNormal = normalize(vec3(-dx, -dy, 1.0));`,
        )
        .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, position.y, position.z + bend);');
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 sampledDiffuseColor = gl_FrontFacing ? texture2D(map, vMapUv) : vec4(0.86, 0.82, 0.74, 1.0);
          diffuseColor *= sampledDiffuseColor;
        #endif`,
      );
    };
    return { material: m, uTime };
  }, [atlas]);
}

function Postings({ onPick, flap }: { onPick: (index: number, x: number, y: number) => void; flap: MutableRefObject<number> }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const atlas = usePaperAtlas();
  const { material, uTime } = usePaperMaterial(atlas);
  const [hover, setHover] = useState(false);
  useCursor(hover);
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.66, 0.44, 16, 10);
    const rnd = random(31);
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(Float32Array.from({ length: POSTINGS }, () => rnd() * 20), 1));
    g.setAttribute('aVariant', new THREE.InstancedBufferAttribute(Float32Array.from({ length: POSTINGS }, (_, i) => i % HERO_SAMPLES.length), 1));
    return g;
  }, []);
  const state = useMemo(() => {
    const rnd = random(13);
    return Array.from({ length: POSTINGS }, () => ({
      t: rnd(), // 0 = top of the sky, 1 = through the slot
      speed: 0.03 + rnd() * 0.025,
      x: (rnd() - 0.5) * 10,
      z: -1 + rnd() * 3,
      sway: 0.5 + rnd() * 0.6,
      tumble: rnd() * Math.PI * 2,
      pos: new THREE.Vector3(),
      held: 0,
    }));
  }, []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const s = useMemo(() => new THREE.Vector3(1, 1, 1), []);
  const pointer = useMemo(() => new THREE.Vector3(), []);
  const free = useMemo(() => new THREE.Vector3(), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), -1), []);

  useFrame(({ raycaster, pointer: p, camera, clock }, dt) => {
    if (!mesh.current) return;
    uTime.value = clock.elapsedTime;
    raycaster.setFromCamera(p, camera);
    const hasPointer = raycaster.ray.intersectPlane(plane, pointer) !== null;
    let opening = 0;
    state.forEach((c, i) => {
      if (c.held > 0) c.held -= dt;
      else c.t += c.speed * Math.min(dt, 0.05);
      if (c.t > 1) {
        c.t = 0;
        c.x = (Math.random() - 0.5) * 10;
      }
      // Falling-leaf motion: side to side in a pendulum, tilting into each swing, then the last
      // stretch funnels into the post box's slot and the sheet tips flat to slide in.
      const fall = c.t;
      // Falling-leaf motion: side to side in a pendulum, tilting into each swing.
      const swing = Math.sin(fall * 9 + i) * c.sway;
      free.set(c.x + swing, 8.6 - fall * 8, c.z);
      e.set(0.35 + Math.cos(fall * 9 + i) * 0.45, c.tumble + fall * 2.2, Math.cos(fall * 9 + i) * 0.55);
      q.setFromEuler(e);
      // Then it's caught by the post box: it drifts over, turns flat to line up with the slot,
      // and slides in edge-first through the opening the flap leaves.
      const approach = THREE.MathUtils.smoothstep(fall, 0.62, 0.9);
      const insert = THREE.MathUtils.smoothstep(fall, 0.9, 1);
      if (insert > 0) c.pos.lerpVectors(APPROACH, INSIDE, insert);
      else c.pos.lerpVectors(free, APPROACH, approach);
      if (approach > 0) q.slerp(SLOT_TURN, approach);
      if (hasPointer && c.held <= 0 && approach < 0.3) {
        const dx = pointer.x - c.pos.x;
        const dy = pointer.y - c.pos.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 6) {
          const pull = (1 - d2 / 6) * 0.6;
          c.pos.x += dx * pull;
          c.pos.y += dy * pull;
        }
      }
      // The flap swings open just before a sheet reaches it and falls shut once it's through.
      opening = Math.max(opening, THREE.MathUtils.smoothstep(fall, 0.84, 0.9) * (1 - THREE.MathUtils.smoothstep(fall, 0.975, 1)));
      // Held sheets come forward to be read; sheets bound for the slot shrink to fit it.
      s.setScalar(c.held > 0 ? 1.7 : THREE.MathUtils.lerp(1, INTO_SLOT, approach));
      m.compose(c.pos, q, s);
      mesh.current!.setMatrixAt(i, m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    flap.current = opening;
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
      args={[geometry, material, POSTINGS]}
      frustumCulled={false}
      onClick={pick}
      onPointerOver={() => setHover(true)}
      onPointerOut={() => setHover(false)}
    />
  );
}

/** Your post box: the same red box that stands on the Today desk in the app. Tonight's postings
 *  go in through its lit slot; a plate on the front says what's inside. */
function PostBox({ colors, flap }: { colors: ReturnType<typeof useColors>; flap: MutableRefObject<number> }) {
  const box = useModel('/models/mailbox.glb', { height: BOX_H });
  useMemo(() => {
    box.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.isMeshStandardMaterial) {
        m.metalness = 0.25;
        m.roughness = 0.45;
      }
    });
  }, [box]);
  const plate = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d')!;
    const font = (role: string) => getComputedStyle(document.documentElement).getPropertyValue(`--font-${role}`) || 'sans-serif';
    g.fillStyle = '#c79a4a';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#8a6526';
    g.lineWidth = 6;
    g.strokeRect(6, 6, 500, 116);
    g.fillStyle = '#2a2016';
    g.textAlign = 'center';
    g.font = `800 40px ${font('display')}`;
    g.fillText('YOUR INBOX', 256, 60);
    g.font = `700 24px ${font('mono')}`;
    g.fillText('READY AT 08:00', 256, 98);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const glow = useRef<THREE.MeshBasicMaterial>(null);
  const hinge = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const open = useRef(0);
  useFrame((_, dt) => {
    // Opens quickly, closes a touch slower, with a small bounce as it settles shut.
    const target = flap.current;
    open.current += (target - open.current) * Math.min(1, dt * (target > open.current ? 16 : 7));
    if (hinge.current) hinge.current.rotation.x = open.current * 1.15;
    if (glow.current) glow.current.color.setScalar(0.5 + open.current * 2.4);
    if (light.current) light.current.intensity = 1.5 + open.current * 6;
  });
  return (
    <group>
      <group position={BOX_AT}>
        <primitive object={box} />
      </group>
      {/* The slot: a dark opening lit from inside, behind a brass flap hinged along its top edge.
          A sheet pushes the flap in as it slides through. */}
      <mesh position={[SLOT.x, SLOT.y, SLOT.z - 0.004]}>
        <planeGeometry args={[0.6, 0.12]} />
        <meshStandardMaterial color="#3a0d0e" roughness={0.6} />
      </mesh>
      <mesh position={SLOT}>
        <planeGeometry args={[0.52, 0.07]} />
        <meshBasicMaterial ref={glow} color={colors.action} toneMapped={false} />
      </mesh>
      <group ref={hinge} position={[SLOT.x, SLOT.y + 0.05, SLOT.z + 0.012]}>
        <mesh position={[0, -0.05, 0]} castShadow>
          <boxGeometry args={[0.58, 0.1, 0.012]} />
          <meshStandardMaterial color="#c79a4a" metalness={0.85} roughness={0.3} />
        </mesh>
        <mesh rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.012, 0.012, 0.6, 12]} />
          <meshStandardMaterial color="#8a6526" metalness={0.9} roughness={0.3} />
        </mesh>
      </group>
      <mesh position={[SLOT.x, SLOT.y - 0.5, SLOT.z + 0.005]}>
        <planeGeometry args={[0.5, 0.125]} />
        <meshStandardMaterial map={plate} metalness={0.7} roughness={0.35} />
      </mesh>
      <pointLight ref={light} color={colors.action} intensity={1.5} distance={4} position={[SLOT.x, SLOT.y + 0.2, SLOT.z + 0.6]} />
      <Halo position={[SLOT.x, SLOT.y, SLOT.z + 0.05]} size={2.4} color={colors.action} opacity={0.5} />
      {/* The box stands on a pool of its own light. */}
      <Halo position={[BOX_AT.x, 0.05, BOX_AT.z + 0.3]} size={3.4} color={colors.action} opacity={0.22} />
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
  // How far the post box's flap should be open right now (the sheets set it, the box follows).
  const flap = useRef(0);
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[0, 2.2, 10]} fov={45} />
      <fog attach="fog" args={[colors.ground, 9, 22]} />
      <ambientLight intensity={0.45} />
      <directionalLight position={[-4, 6, 4]} intensity={0.7} color="#9fb3ff" />
      {/* Warm light from the city below, on the faces of the falling sheets. */}
      <directionalLight position={[2, -1, 6]} intensity={0.9} color="#ffcf9a" />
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
        <Postings onPick={onPick} flap={flap} />
        <Suspense fallback={null}>
          <PostBox colors={colors} flap={flap} />
        </Suspense>
      </Shift>
    </View>
  );
}
