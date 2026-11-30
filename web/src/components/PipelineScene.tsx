import { PerspectiveCamera, View } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { Halo } from './three/Halo';
import { clamp01, ease, labelTexture, random, tokenColors, tokenCss, useNarrowFactor } from './three/util';

/*
 * The night shift, in five scroll chapters (progress 0..1 across the pinned section):
 *   0 Collect  postings pour in through five source portals and gather in a cloud
 *   1 Dedupe   duplicate postings snap onto their twin and vanish
 *   2 Filter   the visa/city gate: rejects hit it and fall away; the rest pass through
 *   3 Score    survivors line up as a ranked list and get their score dot
 *   4 Draft    a draft note slides out beside each one
 * Always drawn in the night palette: this part of the page happens before sunrise.
 */

export const SOURCES = ['Job alert emails', 'LinkedIn', 'Indeed', 'Bayt', 'Jooble'];
const COUNT = 40;
const KEEP = 6;
const ROW_GAP = 0.6;
const GATE_X = 0.4;

type Card = {
  source: number;
  cloud: THREE.Vector3;
  spin: THREE.Euler;
  kind: 'keep' | 'dupe' | 'reject';
  twin: number;
  rank: number;
  delay: number;
};

function portalPos(i: number, out = new THREE.Vector3()) {
  return out.set(-3.7, 1.9 - i * 0.95, -0.5);
}

function useCards() {
  return useMemo<Card[]>(() => {
    const rnd = random(8);
    const cards: Card[] = Array.from({ length: COUNT }, (_, i) => ({
      source: i % SOURCES.length,
      cloud: new THREE.Vector3(-2 + (rnd() - 0.5) * 2.6, (rnd() - 0.5) * 3.6, (rnd() - 0.5) * 2),
      spin: new THREE.Euler((rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1.4, (rnd() - 0.5) * 1),
      kind: 'reject',
      twin: -1,
      rank: -1,
      delay: rnd() * 0.5,
    }));
    for (let r = 0; r < KEEP; r++) Object.assign(cards[r * 6]!, { kind: 'keep', rank: r });
    // Duplicates: the same job seen on two sites. Each merges into a twin that stays.
    for (let d = 0; d < 10; d++) {
      const i = d * 4 + 1;
      if (cards[i]!.kind === 'reject') Object.assign(cards[i]!, { kind: 'dupe', twin: (i + 2) % COUNT });
    }
    return cards;
  }, []);
}

function Portals({ colors }: { colors: SceneColors }) {
  const textures = useMemo(() => {
    const ink = tokenCss('--ink-muted', 'night');
    return SOURCES.map((s) => labelTexture([{ text: s, size: 20, weight: 600, color: ink }], 240, 40));
  }, []);
  return (
    <>
      {SOURCES.map((s, i) => (
        <group key={s} position={portalPos(i).toArray()}>
          <mesh rotation-y={Math.PI / 2}>
            <torusGeometry args={[0.32, 0.03, 12, 48]} />
            <meshBasicMaterial color={colors.action} toneMapped={false} />
          </mesh>
          <Halo position={[0, 0, 0]} size={1.3} color={colors.action} opacity={0.45} />
          <mesh position={[0.35, 0.44, 0]}>
            <planeGeometry args={[1.5, 0.25]} />
            <meshBasicMaterial map={textures[i]} transparent toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function Gate({ colors, progress }: { colors: SceneColors; progress: RefObject<number> }) {
  const group = useRef<THREE.Group>(null);
  const label = useMemo(
    () => labelTexture([{ text: 'Your rules: cities · visa · experience', size: 20, weight: 600, color: tokenCss('--ink-muted', 'night') }], 420, 40),
    [],
  );
  useFrame(() => {
    const p = (progress.current ?? 0) * 5;
    const show = ease(clamp01(p - 1.6)) * (1 - ease(clamp01(p - 3.3)));
    if (group.current) {
      group.current.scale.setScalar(Math.max(0.001, show));
      group.current.visible = show > 0.01;
    }
  });
  return (
    <group ref={group} position={[GATE_X, 0, 0]}>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, side * 2.1, 0]}>
          <boxGeometry args={[0.12, 0.12, 2.2]} />
          <meshStandardMaterial color={colors.attention} emissive={colors.attention} emissiveIntensity={0.6} />
        </mesh>
      ))}
      <mesh>
        <boxGeometry args={[0.04, 4.3, 2.2]} />
        <meshStandardMaterial color={colors.attention} transparent opacity={0.12} />
      </mesh>
      <mesh position={[0, 2.5, 0]}>
        <planeGeometry args={[2.8, 0.27]} />
        <meshBasicMaterial map={label} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

const TITLES = [
  'Senior Backend Developer', 'Product Designer', 'Data Engineer', 'Full Stack Engineer', 'DevOps Engineer', 'iOS Developer',
  'QA Automation Engineer', 'Frontend Developer', 'Platform Engineer', 'Node.js Engineer', 'Data Analyst', 'Cloud Architect',
];
const CITY = ['Dubai', 'Dubai', 'Abu Dhabi', 'Dubai', 'Sharjah', 'Dubai'];

/** Each posting is a little printed card: a sample title and where it came from. */
function usePostingTextures(cards: Card[]) {
  return useMemo(
    () =>
      cards.map((c, i) =>
        labelTexture(
          [
            // Shortlisted cards get distinct titles; the rest cycle through the list.
            { text: TITLES[c.kind === 'keep' ? (c.rank * 2 + 1) % TITLES.length : i % TITLES.length]!, size: 24, weight: 700, color: '#1f2638', font: 'display' },
            { text: `${CITY[i % CITY.length]} · ${SOURCES[c.source]}`, size: 18, weight: 500, color: '#6b7186' },
          ],
          340,
          88,
          '#f7f3ec',
        ),
      ),
    [cards],
  );
}

const noteTexture = () =>
  labelTexture(
    [
      { text: 'Cover note ✓', size: 26, weight: 700, color: '#1f2638', font: 'display' },
      { text: 'Outreach note ✓', size: 20, weight: 500, color: '#3a2a1c' },
    ],
    200,
    68,
    '#f6a464',
  );

function Postings({ progress, colors }: { progress: RefObject<number>; colors: SceneColors }) {
  const cards = useCards();
  const paper = usePostingTextures(cards);
  const note = useMemo(noteTexture, []);
  const meshes = useRef<THREE.Mesh[]>([]);
  const dots = useRef<THREE.Mesh[]>([]);
  const notes = useRef<THREE.Mesh[]>([]);
  const keepers = useMemo(() => cards.flatMap((c, i) => (c.kind === 'keep' ? [i] : [])), [cards]);
  const v = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), list: new THREE.Vector3() }), []);

  useFrame(({ clock }) => {
    const p = (progress.current ?? 0) * 5;
    const dedupe = ease(clamp01(p - 1));
    const filter = ease(clamp01(p - 2));
    const score = ease(clamp01(p - 3));
    const draft = ease(clamp01(p - 4));
    const t = clock.elapsedTime;

    meshes.current.forEach((mesh, i) => {
      const c = cards[i]!;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      const collect = ease(clamp01(p * 1.25 - c.delay));
      portalPos(c.source, v.a);
      v.b.lerpVectors(v.a, c.cloud, collect);
      v.b.y += Math.sin(t * 0.8 + i) * 0.04 * (1 - score);
      let scale = collect;
      let opacity = 1;
      mat.color.copy(colors.white);
      mat.emissiveIntensity = 0.04;

      if (c.kind === 'dupe') {
        v.b.lerp(cards[c.twin]!.cloud, dedupe);
        mat.color.lerp(colors.attention, Math.min(1, dedupe * 2));
        scale *= 1 - dedupe;
        opacity = 1 - dedupe;
      } else if (c.kind === 'reject') {
        v.a.set(GATE_X - 0.5, c.cloud.y * 0.8, c.cloud.z);
        v.b.lerp(v.a, filter);
        v.b.y -= filter * filter * 6;
        v.b.x -= filter * filter * 1.2;
        mat.color.lerp(colors.reject, filter);
        opacity = 1 - clamp01((filter - 0.6) / 0.4);
      } else {
        v.a.set(GATE_X + 1.6 + c.rank * 0.1, c.cloud.y * 0.7, 0);
        v.b.lerp(v.a, filter);
        v.list.set(2.2 - draft * 0.9, ((KEEP - 1) / 2 - c.rank) * ROW_GAP, 0);
        v.b.lerp(v.list, score);
        mat.color.lerp(colors.action, score * 0.35);
        mat.emissiveIntensity = 0.04 + score * 0.2;
      }
      mesh.position.copy(v.b);
      const settle = c.kind === 'keep' ? Math.max(filter, score) : 0;
      mesh.rotation.set(c.spin.x * (1 - collect * 0.5) * (1 - settle), c.spin.y * (1 - collect * 0.5) * (1 - settle), c.spin.z * (1 - settle));
      mesh.scale.setScalar(Math.max(0.001, scale));
      mat.opacity = opacity;
      mesh.visible = opacity > 0.01 && scale > 0.01;
    });

    dots.current.forEach((dot, r) => {
      const card = meshes.current[keepers[r]!]!;
      dot.position.set(card.position.x - 1.07, card.position.y, card.position.z + 0.04);
      dot.scale.setScalar(Math.max(0.001, score));
    });
    notes.current.forEach((note, r) => {
      note.position.set(2.75 + (1 - draft) * 1.3, ((KEEP - 1) / 2 - r) * ROW_GAP, -0.02);
      note.scale.set(Math.max(0.001, draft), 1, 1);
      (note.material as THREE.MeshStandardMaterial).opacity = draft;
      note.visible = draft > 0.01;
    });
  });

  return (
    <>
      {cards.map((_, i) => (
        <mesh key={i} ref={(m) => void (m && (meshes.current[i] = m))}>
          <boxGeometry args={[1.7, 0.44, 0.04]} />
          <meshStandardMaterial transparent roughness={0.6} map={paper[i]} emissive={colors.action} emissiveIntensity={0.04} />
        </mesh>
      ))}
      {Array.from({ length: KEEP }, (_, r) => (
        <mesh key={`dot-${r}`} rotation-x={Math.PI / 2} ref={(m) => void (m && (dots.current[r] = m))}>
          <cylinderGeometry args={[0.14, 0.14, 0.03, 32]} />
          <meshBasicMaterial color={colors.action} toneMapped={false} />
        </mesh>
      ))}
      {Array.from({ length: KEEP }, (_, r) => (
        <mesh key={`note-${r}`} ref={(m) => void (m && (notes.current[r] = m))}>
          <boxGeometry args={[1, 0.34, 0.02]} />
          <meshStandardMaterial transparent map={note} emissive={colors.action} emissiveIntensity={0.15} />
        </mesh>
      ))}
    </>
  );
}

type SceneColors = ReturnType<typeof useSceneColors>;
function useSceneColors() {
  return useMemo(() => ({ ...tokenColors({ reject: '--line-strong', action: '--action', attention: '--attention' }, 'night'), white: new THREE.Color('#ffffff') }), []);
}

function Rig() {
  // Tuned for the full-width stage (about 1.15:1); narrower views step back to keep it all in.
  const far = useNarrowFactor(1.15);
  useFrame(({ camera, pointer }) => {
    camera.position.z += (9.2 * far - camera.position.z) * 0.2;
    camera.position.x += (-0.4 + pointer.x * 0.7 - camera.position.x) * 0.05;
    camera.position.y += (pointer.y * 0.4 - camera.position.y) * 0.05;
    camera.lookAt(-0.4, 0, 0);
  });
  return null;
}

/** Draws into the shared canvas (three/stage.tsx) inside this element's box. */
export default function PipelineScene({ progress, className }: { progress: RefObject<number>; className?: string }) {
  const colors = useSceneColors();
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[-0.4, 0, 10.5]} fov={42} />
      <ambientLight intensity={1.2} />
      <directionalLight position={[3, 4, 6]} intensity={1.6} />
      <Rig />
      <Portals colors={colors} />
      <Gate colors={colors} progress={progress} />
      <Postings progress={progress} colors={colors} />
    </View>
  );
}
