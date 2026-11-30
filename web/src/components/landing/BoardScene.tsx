import { PerspectiveCamera, View } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { labelTexture, random, tokenColors, tokenCss, useNarrowFactor } from '../three/util';
import { LANES, type BoardCard } from './board';

/*
 * The pipeline as a physical board you can grab. Drag a card onto another lane and it snaps
 * into place there; drop one on Offer and the board celebrates. State lives in the parent
 * (BoardSection), which also renders the keyboard / 2D version of the same board.
 */

const LANE_W = 2.35;
const laneX = (i: number) => (i - (LANES.length - 1) / 2) * (LANE_W + 0.25);
const slotZ = (slot: number) => -0.9 + slot * 0.92;
const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

type Colors = ReturnType<typeof useColors>;
function useColors() {
  return useMemo(() => tokenColors({ lane: '--surface-sunken', card: '--surface', line: '--line-strong', action: '--action', attention: '--attention' }, 'morning'), []);
}

function Card({ card, slot, colors, onDrop }: { card: BoardCard; slot: number; colors: Colors; onDrop: (id: number, lane: number) => void }) {
  const ref = useRef<THREE.Group>(null);
  const [drag, setDrag] = useState(false);
  const [hover, setHover] = useState(false);
  const target = useMemo(() => new THREE.Vector3(), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  const texture = useMemo(
    () =>
      labelTexture(
        [
          { text: card.title, size: 30, weight: 700, color: tokenCss('--ink', 'morning'), font: 'display' },
          { text: card.company, size: 22, weight: 500, color: tokenCss('--ink-muted', 'morning') },
          { text: `Fit ${card.score}`, size: 22, weight: 700, color: tokenCss('--action-text', 'morning'), font: 'mono' },
        ],
        460,
        156,
        tokenCss('--surface', 'morning'),
      ),
    [card],
  );

  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (!drag) target.set(laneX(card.lane), hover ? 0.22 : 0.05, slotZ(slot));
    g.position.lerp(target, Math.min(1, dt * 12));
    g.rotation.z += ((drag ? (target.x - g.position.x) * -0.4 : 0) - g.rotation.z) * Math.min(1, dt * 10);
  });

  const down = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setDrag(true);
    document.body.style.cursor = 'grabbing';
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!drag || !e.ray.intersectPlane(floor, hit)) return;
    target.set(hit.x, 0.5, hit.z);
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    if (!drag) return;
    (e.target as Element).releasePointerCapture(e.pointerId);
    setDrag(false);
    document.body.style.cursor = hover ? 'grab' : '';
    let lane = 0;
    LANES.forEach((_, i) => Math.abs(target.x - laneX(i)) < Math.abs(target.x - laneX(lane)) && (lane = i));
    onDrop(card.id, lane);
  };

  return (
    <group
      ref={ref}
      position={[laneX(card.lane), 0.05, slotZ(slot)]}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerOver={() => {
        setHover(true);
        if (!drag) document.body.style.cursor = 'grab';
      }}
      onPointerOut={() => {
        setHover(false);
        if (!drag) document.body.style.cursor = '';
      }}
    >
      <mesh castShadow>
        <boxGeometry args={[2.15, 0.08, 0.74]} />
        <meshStandardMaterial color={card.lane === LANES.length - 1 ? colors.action : colors.card} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[2.08, 0.7]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Confetti({ burst, colors }: { burst: number; colors: Colors }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const N = 90;
  const parts = useMemo(() => Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler() })), []);
  const life = useRef(0);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);

  useEffect(() => {
    if (!burst || !mesh.current) return;
    const rnd = random(burst);
    const c = new THREE.Color();
    parts.forEach((pt, i) => {
      pt.p.set(laneX(LANES.length - 1), 0.4, 0);
      pt.v.set((rnd() - 0.5) * 6, 4 + rnd() * 5, (rnd() - 0.5) * 6);
      pt.r.set(rnd() * 6, rnd() * 6, rnd() * 6);
      mesh.current!.setColorAt(i, c.copy([colors.action, colors.attention, colors.card][i % 3]!));
    });
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    life.current = 2.4;
  }, [burst, colors, parts]);

  useFrame((_, dt) => {
    if (!mesh.current) return;
    mesh.current.visible = life.current > 0;
    if (life.current <= 0) return;
    life.current -= dt;
    parts.forEach((pt, i) => {
      pt.v.y -= 9.8 * dt;
      pt.p.addScaledVector(pt.v, dt);
      pt.r.x += dt * 6;
      pt.r.y += dt * 4;
      m.compose(pt.p, q.setFromEuler(pt.r), one);
      mesh.current!.setMatrixAt(i, m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, N]} visible={false}>
      <boxGeometry args={[0.1, 0.02, 0.16]} />
      <meshStandardMaterial />
    </instancedMesh>
  );
}

function Fit() {
  const far = useNarrowFactor(2.25);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.position.set(0, 5.6 * far, 3.9 * Math.sqrt(far));
    camera.lookAt(0, 0, -0.35);
  }, [camera, far]);
  return null;
}

export default function BoardScene({ cards, onMove, burst, className }: { cards: BoardCard[]; onMove: (id: number, lane: number) => void; burst: number; className?: string }) {
  const colors = useColors();
  const counts = LANES.map((_, i) => cards.filter((c) => c.lane === i).length).join(',');
  const labels = useMemo(
    () => counts.split(',').map((n, i) => labelTexture([{ text: `${LANES[i]!.toUpperCase()} · ${n}`, size: 26, weight: 700, color: tokenCss('--ink-muted', 'morning'), font: 'mono' }], 300, 44)),
    [counts],
  );
  return (
    <View className={className}>
      <PerspectiveCamera makeDefault position={[0, 5.6, 3.9]} fov={44} />
      <Fit />
      <ambientLight intensity={1.6} />
      <directionalLight position={[3, 8, 4]} intensity={1.8} />
      {LANES.map((l, i) => (
        <group key={l} position={[laneX(i), 0, 0]}>
          <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
            <planeGeometry args={[LANE_W, 3.7]} />
            <meshBasicMaterial color={i === LANES.length - 1 ? colors.action : colors.lane} transparent opacity={i === LANES.length - 1 ? 0.22 : 1} toneMapped={false} />
          </mesh>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0, -1.6]}>
            <planeGeometry args={[1.9, 0.28]} />
            <meshBasicMaterial map={labels[i]} transparent toneMapped={false} />
          </mesh>
        </group>
      ))}
      {cards.map((c) => (
        <Card key={c.id} card={c} slot={cards.filter((o) => o.lane === c.lane).indexOf(c)} colors={colors} onDrop={onMove} />
      ))}
      <Confetti burst={burst} colors={colors} />
    </View>
  );
}
